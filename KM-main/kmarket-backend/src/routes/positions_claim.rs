use actix_web::{web, HttpResponse, Result};
use serde::Deserialize;
use crate::state::AppState;
use crate::utils::response::ApiResponse;
use sqlx::Row;

#[derive(Deserialize)]
pub struct ClaimBody { pub order_id: i64, pub wallet_address: String }

pub async fn claim_position(state: web::Data<AppState>, body: web::Json<ClaimBody>) -> Result<HttpResponse> {
    let req = body.into_inner();
    if req.order_id <= 0 || req.wallet_address.trim().is_empty() { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("INVALID_ARGS", "order_id/wallet_address required"))); }
    let evm_ok = crate::onchain::eth::parse_evm_address(&req.wallet_address).is_some();
    if !evm_ok { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("INVALID_EVM_ADDRESS", "wallet_address invalid"))); }
    let row = sqlx::query("SELECT id, status, close_price::DOUBLE PRECISION as close_price, COALESCE(is_claimed, FALSE) as is_claimed, payout_signature FROM orders WHERE id = $1")
        .bind(req.order_id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    if row.is_none() { return Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("POSITION_NOT_FOUND", "position not found"))); }
    let r = row.unwrap();
    let status: String = r.try_get("status").unwrap_or_else(|_| "".to_string());
    if status != "settled" { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("POSITION_NOT_SETTLED", "position not settled"))); }
    let is_claimed: bool = r.try_get("is_claimed").unwrap_or(false);
    let existing_sig: Option<String> = r.try_get("payout_signature").ok();
    if is_claimed || existing_sig.as_ref().map(|s| !s.is_empty()).unwrap_or(false) {
        return Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"order_id": req.order_id, "claimed": true, "txHash": existing_sig}))));
    }
    let close_price: f64 = r.try_get("close_price").unwrap_or(0.0);
    let rate: f64 = std::env::var("BSC_PAYOUT_RATE").ok().and_then(|v| v.parse::<f64>().ok()).unwrap_or(0.01);
    let cap: f64 = std::env::var("BSC_PAYOUT_CAP").ok().and_then(|v| v.parse::<f64>().ok()).unwrap_or(0.5);
    let mut token_amount = close_price * rate;
    if token_amount > cap { token_amount = cap; }
    if token_amount <= 0.0 { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("NO_PAYOUT", "no payout"))); }
    let rpc = std::env::var("BSC_RPC_URL").or_else(|_| std::env::var("NEXT_PUBLIC_BSC_RPC_URL")).unwrap_or_default();
    let chain_id: u64 = std::env::var("BSC_CHAIN_ID").or_else(|_| std::env::var("CHAIN_ID")).ok().and_then(|s| s.parse::<u64>().ok()).unwrap_or(97);
    let token_address = std::env::var("BSC_TOKEN_ADDRESS").unwrap_or_default();
    let pk = std::env::var("BSC_PAYOUT_PRIVATE_KEY").unwrap_or_default();
    if rpc.is_empty() || token_address.is_empty() || pk.is_empty() { return Ok(HttpResponse::InternalServerError().json(ApiResponse::<()>::error("MISSING_CONFIG", "rpc/token/pk required"))); }
    let cfg = crate::onchain::eth::Erc20PayoutConfig { rpc_url: rpc, chain_id, token_address: token_address.clone(), admin_private_key: pk };
    let svc = crate::onchain::eth::Erc20PayoutService::new(cfg).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let decimals = svc.decimals().await.map_err(|e| actix_web::error::ErrorBadGateway(e))?;
    let tx = svc.transfer(&req.wallet_address, token_amount, decimals).await.map_err(|e| actix_web::error::ErrorBadGateway(e))?;
    let tx_hash = format!("0x{:x}", tx.transaction_hash);
    let _ = sqlx::query(r#"INSERT INTO wallet_ledger (wallet_address, signature, direction, delta_lamports, delta_sol, reason, fixture_id, created_at, extra) VALUES ($1, $2, 'credit', 0, $3, 'payout', NULL, NOW(), $4::jsonb) ON CONFLICT (signature) DO NOTHING"#)
        .bind(&req.wallet_address)
        .bind(&tx_hash)
        .bind(token_amount)
        .bind(serde_json::json!({"order_id": req.order_id, "chain_id": chain_id, "token_address": token_address, "decimals": decimals}))
        .execute(&state.db_pool)
        .await;
    let _ = sqlx::query("UPDATE orders SET payout_signature = $1, is_claimed = TRUE WHERE id = $2")
        .bind(&tx_hash)
        .bind(req.order_id)
        .execute(&state.db_pool)
        .await;
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"order_id": req.order_id, "txHash": tx_hash, "amount": token_amount, "token": token_address}))))
}
