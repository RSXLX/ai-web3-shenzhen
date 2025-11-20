use actix_web::{web, HttpResponse, Result};
use serde::Deserialize;
use crate::state::AppState;
use crate::utils::response::ApiResponse;
use serde_json::json;

#[derive(Deserialize)]
pub struct WalletLedgerItem {
    pub wallet: String,
    pub signature: String,
    pub direction: String, // 'debit' | 'credit'
    pub delta_lamports: i64,
    pub delta_sol: f64,
    pub reason: Option<String>,
    pub fixture_id: Option<String>,
    pub timestamp: Option<String>,
    pub extra: Option<serde_json::Value>,
}

pub async fn store_wallet_ledger(state: web::Data<AppState>, body: web::Json<WalletLedgerItem>) -> Result<HttpResponse> {
    let item = body.into_inner();
    if item.wallet.trim().is_empty() || item.signature.trim().is_empty() {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("INVALID_ARGS", "wallet/signature required")));
    }

    let mut tx = state.db_pool.begin().await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let _ = sqlx::query(r#"
        INSERT INTO wallet_ledger (wallet_address, signature, direction, delta_lamports, delta_sol, reason, fixture_id, created_at, extra)
        VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8::timestamptz, NOW()), $9::jsonb)
        ON CONFLICT (signature) DO NOTHING
    "#)
        .bind(&item.wallet)
        .bind(&item.signature)
        .bind(&item.direction)
        .bind(item.delta_lamports)
        .bind(item.delta_sol)
        .bind(item.reason.as_ref())
        .bind(item.fixture_id.as_ref())
        .bind(item.timestamp.as_ref())
        .bind(item.extra.as_ref().unwrap_or(&serde_json::json!({})))
        .execute(&mut *tx)
        .await;

    // Fetch slot via Solana RPC and update orders.block_slot
    let mut slot: Option<i64> = None;
    let rpc_url = std::env::var("SOLANA_RPC_URL").ok().unwrap_or_else(|| "https://api.devnet.solana.com".to_string());
    let payload = json!({
        "jsonrpc": "2.0",
        "id": 1,
        "method": "getTransaction",
        "params": [item.signature, {"maxSupportedTransactionVersion": 0}]
    });
    if let Ok(client) = reqwest::Client::builder().build() {
        if let Ok(resp) = client.post(&rpc_url).json(&payload).send().await {
            if let Ok(value) = resp.json::<serde_json::Value>().await {
                slot = value.get("result").and_then(|r| r.get("slot")).and_then(|s| s.as_i64());
            }
        }
    }

    if let Some(s) = slot {
        let _ = sqlx::query(r#"UPDATE orders SET block_slot = $1, confirmation_status = 'confirmed' WHERE transaction_signature = $2"#)
            .bind(s)
            .bind(&item.signature)
            .execute(&mut *tx)
            .await;
    } else {
        let _ = sqlx::query(r#"UPDATE orders SET confirmation_status = 'confirmed' WHERE transaction_signature = $1"#)
            .bind(&item.signature)
            .execute(&mut *tx)
            .await;
    }

    if let Some(reason) = item.reason.as_ref() {
        if reason == "payout" || reason == "payout_token" {
            if let Some(extra) = item.extra.as_ref() {
                if let Some(order_id) = extra.get("order_id").and_then(|v| v.as_i64()) {
                    let _ = sqlx::query(r#"SELECT id FROM orders WHERE id = $1 FOR UPDATE"#)
                        .bind(order_id)
                        .execute(&mut *tx)
                        .await;
                    let _ = sqlx::query(r#"UPDATE orders SET payout_signature = COALESCE(payout_signature, $1), is_claimed = TRUE WHERE id = $2"#)
                        .bind(&item.signature)
                        .bind(order_id)
                        .execute(&mut *tx)
                        .await;
                    let action: String = if reason == "payout_token" { "claim.token_transfer".to_string() } else { "claim.payout".to_string() };
                    let _ = sqlx::query("INSERT INTO audit_logs (action, resource, resource_id, payload_json) VALUES ($1,$2,$3,$4)")
                        .bind(&action)
                        .bind("orders")
                        .bind(order_id)
                        .bind(serde_json::json!({"wallet_address": item.wallet, "signature": item.signature, "amount": item.delta_sol, "reason": reason }))
                        .execute(&mut *tx)
                        .await;
                }
            }
        }
    }

    tx.commit().await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({ "stored": true }))))
}
