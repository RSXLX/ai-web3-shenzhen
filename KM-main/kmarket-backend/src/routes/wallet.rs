use actix_web::{web, HttpRequest, HttpResponse, Result};
use ethers::core::types::{Address, U256};

use crate::state::AppState;
use crate::utils::response::ApiResponse;
use crate::onchain::eth::{EthConfig, KmarkTokenService, parse_evm_address};

pub async fn kmark_balance(_state: web::Data<AppState>, _req: HttpRequest, path: web::Path<String>) -> Result<HttpResponse> {
    let addr_str = path.into_inner();
    let addr = parse_evm_address(&addr_str).ok_or_else(|| actix_web::error::ErrorBadRequest("bad_wallet_address"))?;

    let token_addr = std::env::var("KMARK_TOKEN_ADDRESS")
        .or_else(|_| std::env::var("NEXT_PUBLIC_BSC_TOKEN_ADDRESS"))
        .map_err(|_| actix_web::error::ErrorInternalServerError("missing token address"))?;

    let cfg = EthConfig::from_env_for(&token_addr).map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let chain_id = cfg.chain_id;
    let svc = KmarkTokenService::new(cfg).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let raw = svc.balance_of(addr).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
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