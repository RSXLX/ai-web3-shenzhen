use actix_web::{web, HttpRequest, HttpResponse, Result};
use ethers::core::types::U256;

use crate::state::AppState;
use crate::utils::response::ApiResponse;
use crate::utils::env_config;
use crate::onchain::eth::{EthConfig, KmarkTokenService, parse_evm_address};

pub async fn kmark_balance(_state: web::Data<AppState>, _req: HttpRequest, path: web::Path<String>) -> Result<HttpResponse> {
    let addr_str = path.into_inner();
    tracing::info!(target: "kmarket_backend", "[kmark_balance] Request for wallet: {}", addr_str);

    let addr = parse_evm_address(&addr_str).ok_or_else(|| {
        tracing::warn!(target: "kmarket_backend", "[kmark_balance] Invalid wallet address: {}", addr_str);
        actix_web::error::ErrorBadRequest("bad_wallet_address")
    })?;

    let token_addr = env_config::require_token_address().map_err(|e| {
        tracing::error!(target: "kmarket_backend", "[kmark_balance] {}", e);
        actix_web::error::ErrorInternalServerError("missing token address")
    })?;
    tracing::info!(target: "kmarket_backend", "[kmark_balance] Using token address: {}", token_addr);

    let cfg = EthConfig::from_env_for(&token_addr).map_err(|e| {
        tracing::error!(target: "kmarket_backend", "[kmark_balance] EthConfig::from_env_for failed: {}", e);
        actix_web::error::ErrorInternalServerError(e)
    })?;
    let chain_id = cfg.chain_id;
    tracing::info!(target: "kmarket_backend", "[kmark_balance] EthConfig loaded, chain_id: {}", chain_id);

    let svc = KmarkTokenService::new(cfg).await.map_err(|e| {
        tracing::error!(target: "kmarket_backend", "[kmark_balance] KmarkTokenService::new failed: {}", e);
        actix_web::error::ErrorInternalServerError(e)
    })?;
    tracing::debug!(target: "kmarket_backend", "[kmark_balance] KmarkTokenService created");

    let raw = svc.balance_of(addr).await.map_err(|e| {
        tracing::error!(target: "kmarket_backend", "[kmark_balance] balance_of failed for {:?}: {}", addr, e);
        actix_web::error::ErrorInternalServerError(e)
    })?;
    tracing::info!(target: "kmarket_backend", "[kmark_balance] Raw balance: {} wei", raw);
    let decimals = svc.token_decimals().await.unwrap_or(18u8);

    // Convert to human-readable amount string
    let denom = U256::exp10(decimals as usize);
    let integer = raw / denom;
    let remainder = raw % denom;
    // Simple fixed-point to string (trim trailing zeros)
    let mut frac = remainder.to_string();
    // pad with leading zeros to length=decimals
    if frac.len() < decimals as usize {
        let mut s = String::new();
        for _ in 0..(decimals as usize - frac.len()) { s.push('0'); }
        s.push_str(&frac);
        frac = s;
    }
    // trim trailing zeros
    let frac_trimmed = frac.trim_end_matches('0');
    let amount = if frac_trimmed.is_empty() { integer.to_string() } else { format!("{}.{}", integer, frac_trimmed) };

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "rawWei": raw.to_string(),
        "amount": amount,
        "decimals": decimals,
        "tokenAddress": token_addr,
        "chainId": chain_id
    }))))
}

/// 查询用户对指定地址的 KMARK 授权额度
/// GET /wallets/{address}/allowance?spender={address}
#[derive(serde::Deserialize)]
pub struct AllowanceQuery {
    pub spender: String,
}

pub async fn kmark_allowance(
    _state: web::Data<AppState>,
    path: web::Path<String>,
    query: web::Query<AllowanceQuery>,
) -> Result<HttpResponse> {
    let owner_str = path.into_inner();
    let spender_str = &query.spender;
    
    tracing::info!(target: "kmarket_backend", "[kmark_allowance] owner={}, spender={}", owner_str, spender_str);

    let owner = parse_evm_address(&owner_str).ok_or_else(|| {
        actix_web::error::ErrorBadRequest("invalid owner address")
    })?;
    
    let spender = parse_evm_address(spender_str).ok_or_else(|| {
        actix_web::error::ErrorBadRequest("invalid spender address")
    })?;

    let token_addr = env_config::require_token_address().map_err(|e| {
        actix_web::error::ErrorInternalServerError(format!("missing token address: {}", e))
    })?;

    let cfg = EthConfig::from_env_for(&token_addr).map_err(|e| {
        actix_web::error::ErrorInternalServerError(e)
    })?;

    let svc = KmarkTokenService::new(cfg).await.map_err(|e| {
        actix_web::error::ErrorInternalServerError(e)
    })?;

    let allowance_wei = svc.allowance(owner, spender).await.map_err(|e| {
        tracing::error!(target: "kmarket_backend", "[kmark_allowance] failed: {}", e);
        actix_web::error::ErrorInternalServerError(e)
    })?;

    let decimals = svc.token_decimals().await.unwrap_or(18u8);
    let denom = U256::exp10(decimals as usize);
    let allowance_amount = allowance_wei / denom;

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "allowance": allowance_wei.to_string(),
        "allowance_kmark": allowance_amount.to_string(),
        "owner": owner_str,
        "spender": spender_str
    }))))
}