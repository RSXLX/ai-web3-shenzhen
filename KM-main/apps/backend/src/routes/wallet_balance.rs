use actix_web::{web, HttpResponse, Result};
use serde::{Deserialize, Serialize};
use crate::state::AppState;
use crate::utils::response::ApiResponse;
use serde_json::json;
use sqlx::Row;
use std::time::Duration;

#[derive(Deserialize, Serialize)]
pub struct MintBalanceItem {
    pub mint: String,
    pub amount: String,
    pub decimals: i32,
}

#[derive(Deserialize)]
pub struct WalletBalancesPayload {
    pub wallet: String,
    pub balances: Vec<MintBalanceItem>,
}

pub async fn store_wallet_balances(
    state: web::Data<AppState>,
    body: web::Json<WalletBalancesPayload>,
) -> Result<HttpResponse> {
    let payload = body.into_inner();
    if payload.wallet.trim().is_empty() {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()> ::error("INVALID_ARGS", "wallet required")));
    }

    // Upsert each mint balance
    for b in payload.balances.iter() {
        let _ = sqlx::query(
            r#"
            INSERT INTO wallet_balances (wallet_address, mint, amount_base, decimals, updated_at)
            VALUES ($1, $2, $3, $4, NOW())
            ON CONFLICT (wallet_address, mint)
            DO UPDATE SET amount_base = EXCLUDED.amount_base,
                          decimals = EXCLUDED.decimals,
                          updated_at = NOW()
            "#,
        )
        .bind(&payload.wallet)
        .bind(&b.mint)
        .bind(&b.amount)
        .bind(b.decimals)
        .execute(&state.db_pool)
        .await;
    }

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({ "stored": true, "count": payload.balances.len() }))))
}

const TOKEN_PROGRAM_ID: &str = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";

#[derive(Deserialize)]
pub struct PullBalancesPayload {
    pub wallet: String,
    pub mints: Option<Vec<String>>, // optional filter list
}

/// Pull balances from Solana RPC and upsert into DB (server-side fetch)
pub async fn pull_wallet_balances(
    state: web::Data<AppState>,
    body: web::Json<PullBalancesPayload>,
) -> Result<HttpResponse> {
    let input = body.into_inner();
    if input.wallet.trim().is_empty() {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()> ::error("INVALID_ARGS", "wallet required")));
    }

    let rpc_url = std::env::var("SOLANA_RPC_URL").ok().unwrap_or_else(|| "https://api.devnet.solana.com".to_string());
    let payload = json!({
        "jsonrpc": "2.0",
        "id": 1,
        "method": "getParsedTokenAccountsByOwner",
        "params": [
            input.wallet,
            { "programId": TOKEN_PROGRAM_ID },
            { "commitment": "confirmed" }
        ]
    });

    let mut balances: Vec<MintBalanceItem> = Vec::new();
    if let Ok(client) = reqwest::Client::builder().timeout(Duration::from_secs(8)).build() {
        let resp = client.post(&rpc_url).json(&payload).send().await
            .map_err(|e| actix_web::error::ErrorBadGateway(e))?;
        let value = resp.json::<serde_json::Value>().await
            .map_err(|e| actix_web::error::ErrorBadGateway(e))?;
        if let Some(arr) = value.get("result").and_then(|r| r.get("value")).and_then(|v| v.as_array()) {
            let filter: std::collections::HashSet<String> = input.mints.unwrap_or_default().into_iter().collect();
            for item in arr { 
                let info = item.get("account").and_then(|a| a.get("data")).and_then(|d| d.get("parsed")).and_then(|p| p.get("info"));
                let mint = info.and_then(|i| i.get("mint")).and_then(|m| m.as_str()).map(|s| s.to_string());
                let token_amount = info.and_then(|i| i.get("tokenAmount"));
                let amount = token_amount.and_then(|t| t.get("amount")).and_then(|a| a.as_str()).map(|s| s.to_string());
                let decimals = token_amount.and_then(|t| t.get("decimals")).and_then(|d| d.as_i64()).unwrap_or(0) as i32;
                if let (Some(mint), Some(amount)) = (mint, amount) {
                    if !filter.is_empty() && !filter.contains(&mint) { continue; }
                    balances.push(MintBalanceItem { mint, amount, decimals });
                }
            }
        }
    }

    // Upsert into DB
    for b in balances.iter() {
        let _ = sqlx::query(
            r#"
            INSERT INTO wallet_balances (wallet_address, mint, amount_base, decimals, updated_at)
            VALUES ($1, $2, $3, $4, NOW())
            ON CONFLICT (wallet_address, mint)
            DO UPDATE SET amount_base = EXCLUDED.amount_base,
                          decimals = EXCLUDED.decimals,
                          updated_at = NOW()
            "#,
        )
        .bind(&input.wallet)
        .bind(&b.mint)
        .bind(&b.amount)
        .bind(b.decimals)
        .execute(&state.db_pool)
        .await;
    }

    let balances_value: Vec<serde_json::Value> = balances
        .iter()
        .map(|b| json!({ "mint": b.mint, "amount": b.amount, "decimals": b.decimals }))
        .collect();
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({ "stored": true, "count": balances.len(), "wallet": input.wallet, "balances": balances_value }))))
}

#[derive(Deserialize)]
pub struct AddrPath { pub address: String }

#[derive(Deserialize)]
pub struct ListQuery { pub mint: Option<String>, pub limit: Option<i64>, pub offset: Option<i64> }

pub async fn get_wallet_balances(
    state: web::Data<AppState>,
    path: web::Path<AddrPath>,
    query: web::Query<ListQuery>,
) -> Result<HttpResponse> {
    let address = path.address.clone();
    if address.trim().is_empty() {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()> ::error("INVALID_ARGS", "address required")));
    }
    let limit = query.limit.unwrap_or(100).clamp(1, 1000);
    let offset = query.offset.unwrap_or(0).max(0);

    let mut sql = String::from(
        "SELECT wallet_address, mint, amount_base, decimals, updated_at FROM wallet_balances WHERE wallet_address = $1"
    );
    let mut idx = 2;
    if query.mint.is_some() {
        sql.push_str(&format!(" AND mint = ${}", idx));
        idx += 1;
    }
    sql.push_str(&format!(" ORDER BY updated_at DESC LIMIT ${} OFFSET ${}", idx, idx + 1));
    let mut q = sqlx::query(&sql).bind(&address);
    if let Some(m) = &query.mint { q = q.bind(m); }
    q = q.bind(limit).bind(offset);
    let rows = q
        .fetch_all(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let balances_value: Vec<serde_json::Value> = rows
        .into_iter()
        .map(|r| json!({
            "wallet_address": r.try_get::<String, _>("wallet_address").unwrap_or_default(),
            "mint": r.try_get::<String, _>("mint").unwrap_or_default(),
            "amount_base": r.try_get::<String, _>("amount_base").unwrap_or_default(),
            "decimals": r.try_get::<i32, _>("decimals").unwrap_or_default(),
            "updated_at": r.try_get::<chrono::DateTime<chrono::Utc>, _>("updated_at").ok(),
        }))
        .collect();
    Ok(HttpResponse::Ok().json(ApiResponse::success(json!({ "wallet": address, "count": balances_value.len(), "balances": balances_value }))))
}

#[derive(Deserialize)]
pub struct EvmPullPayload { pub wallet: String, pub mints: Option<Vec<String>> }

fn hex_to_dec_string(h: &str) -> String {
    let s = h.strip_prefix("0x").unwrap_or(h);
    let bytes = hex::decode(s).unwrap_or_default();
    let mut acc = num_bigint::BigUint::from(0u32);
    for b in bytes { acc = (acc << 8) + num_bigint::BigUint::from(b as u32); }
    acc.to_str_radix(10)
}

pub async fn pull_wallet_balances_evm(
    state: web::Data<AppState>,
    body: web::Json<EvmPullPayload>,
) -> Result<HttpResponse> {
    let input = body.into_inner();
    if input.wallet.trim().is_empty() { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()> ::error("INVALID_ARGS", "wallet required"))); }
    let rpc_url = std::env::var("EVM_RPC_URL").ok().unwrap_or_else(|| "https://cloudflare-eth.com".to_string());
    let client = reqwest::Client::builder().timeout(Duration::from_secs(8)).build().map_err(|e| actix_web::error::ErrorBadGateway(e))?;
    let mut balances: Vec<MintBalanceItem> = Vec::new();
    let payload_eth = json!({"jsonrpc":"2.0","id":1,"method":"eth_getBalance","params":[input.wallet,"latest"]});
    let resp_eth = client.post(&rpc_url).json(&payload_eth).send().await.map_err(|e| actix_web::error::ErrorBadGateway(e))?;
    let v_eth = resp_eth.json::<serde_json::Value>().await.map_err(|e| actix_web::error::ErrorBadGateway(e))?;
    if let Some(r) = v_eth.get("result").and_then(|x| x.as_str()) { balances.push(MintBalanceItem { mint: "ETH".into(), amount: hex_to_dec_string(r), decimals: 18 }); }
    if let Some(mints) = input.mints.clone() {
        for m in mints {
            let addr_no0x = input.wallet.trim_start_matches("0x");
            let data_bal = format!("0x70a08231{:0>64}", addr_no0x);
            let payload_bal = json!({"jsonrpc":"2.0","id":1,"method":"eth_call","params":[{"to":m,"data":data_bal},"latest"]});
            let resp_bal = client.post(&rpc_url).json(&payload_bal).send().await.map_err(|e| actix_web::error::ErrorBadGateway(e))?;
            let v_bal = resp_bal.json::<serde_json::Value>().await.map_err(|e| actix_web::error::ErrorBadGateway(e))?;
            let amount_hex = v_bal.get("result").and_then(|x| x.as_str()).unwrap_or("0x0");
            let amount_dec = hex_to_dec_string(amount_hex);
            let payload_dec = json!({"jsonrpc":"2.0","id":1,"method":"eth_call","params":[{"to":m,"data":"0x313ce567"},"latest"]});
            let resp_dec = client.post(&rpc_url).json(&payload_dec).send().await.map_err(|e| actix_web::error::ErrorBadGateway(e))?;
            let v_dec = resp_dec.json::<serde_json::Value>().await.map_err(|e| actix_web::error::ErrorBadGateway(e))?;
            let mut decimals_i = 18i32;
            if let Some(res_hex) = v_dec.get("result").and_then(|x| x.as_str()) { if let Ok(bytes) = hex::decode(res_hex.trim_start_matches("0x")) { if let Some(last) = bytes.last() { decimals_i = *last as i32; } } }
            balances.push(MintBalanceItem { mint: m.clone(), amount: amount_dec, decimals: decimals_i });
        }
    }
    for b in balances.iter() {
        let _ = sqlx::query(r#"INSERT INTO wallet_balances (wallet_address, mint, amount_base, decimals, updated_at) VALUES ($1,$2,$3,$4,NOW()) ON CONFLICT (wallet_address, mint) DO UPDATE SET amount_base=EXCLUDED.amount_base, decimals=EXCLUDED.decimals, updated_at=NOW()"#)
            .bind(&input.wallet)
            .bind(&b.mint)
            .bind(&b.amount)
            .bind(b.decimals)
            .execute(&state.db_pool)
            .await;
    }
    let balances_value: Vec<serde_json::Value> = balances.iter().map(|b| json!({"mint":b.mint,"amount":b.amount,"decimals":b.decimals})).collect();
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"stored": true, "count": balances.len(), "wallet": input.wallet, "balances": balances_value }))))
}