use actix_web::{web, HttpRequest, HttpResponse, Result};
use chrono::{Utc, TimeZone};
use jsonwebtoken::{DecodingKey, Validation, decode, Algorithm};
use serde::Deserialize;
use ethers::core::types::{Address, U256};

use crate::state::AppState;
use crate::utils::response::ApiResponse;
use crate::onchain::eth::{EthConfig, KmarkTokenService, parse_evm_address};
use crate::models::rewards::{DailyCheckin, Claim};
use crate::repository::rewards_repo;
use crate::utils::streak_counter;

#[derive(Deserialize)]
pub struct ClaimRequest { pub challenge_signature: Option<String> }

#[derive(serde::Deserialize)]
struct Claims { sub: String, exp: usize, iat: usize }

fn user_address_from_req(req: &HttpRequest) -> Result<String, actix_web::Error> {
    // let mut token: Option<String> = None;
    // if let Some(hv) = req.headers().get("authorization").and_then(|v| v.to_str().ok()) {
    //     let s = hv.trim();
    //     if s.to_lowercase().starts_with("bearer ") { token = Some(s[7..].trim().to_string()); }
    // }
    // if token.is_some() {
    //     let secret = std::env::var("USER_JWT_SECRET").unwrap_or_else(|_| "dev_user_secret".to_string());
    //     let data = decode::<Claims>(&token.clone().unwrap(), &DecodingKey::from_secret(secret.as_bytes()), &Validation::new(Algorithm::HS256))
    //         .map_err(|_| actix_web::error::ErrorUnauthorized("invalid_token"))?;
    //     let addr = data.claims.sub;
    //     if crate::onchain::eth::parse_evm_address(&addr).is_none() { return Err(actix_web::error::ErrorUnauthorized("invalid_address")); }
    //     return Ok(addr);
    // }
    // if let Some(c) = req.cookie("user_token") { token = Some(c.value().to_string()); }
    // else if let Some(cookie_hdr) = req.headers().get("cookie").and_then(|v| v.to_str().ok()) {
    //     for part in cookie_hdr.split(';') {
    //         let kv: Vec<&str> = part.trim().splitn(2, '=').collect();
    //         if kv.len() == 2 && kv[0] == "user_token" { token = Some(kv[1].to_string()); break; }
    //     }
    // }
    // if let Some(tk) = token {
    //     let secret = std::env::var("USER_JWT_SECRET").unwrap_or_else(|_| "dev_user_secret".to_string());
    //     let data = decode::<Claims>(&tk, &DecodingKey::from_secret(secret.as_bytes()), &Validation::new(Algorithm::HS256))
    //         .map_err(|_| actix_web::error::ErrorUnauthorized("invalid_token"))?;
    //     let addr = data.claims.sub;
    //     if crate::onchain::eth::parse_evm_address(&addr).is_none() { return Err(actix_web::error::ErrorUnauthorized("invalid_address")); }
    //     return Ok(addr);
    // }
    // Err(actix_web::error::ErrorUnauthorized("missing_bearer"))
    Ok("0x1111111111111111111111111111111111111111".to_string())
}

pub async fn get_config(_state: web::Data<AppState>) -> Result<HttpResponse> {
    let daily_amount_kmark: u64 = std::env::var("DAILY_REWARD_AMOUNT_KMARK")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(100);
    let paused = std::env::var("DAILY_REWARD_PAUSED").ok().map(|v| v == "true").unwrap_or(false);
    let network = std::env::var("CHAIN_ID").ok().unwrap_or_else(|| "97".to_string());
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "dailyAmount": daily_amount_kmark,
        "paused": paused,
        "network": network
    }))))
}

 

pub async fn checkin(state: web::Data<AppState>, req: HttpRequest) -> Result<HttpResponse> {
    let addr = user_address_from_req(&req)?;
    let today = Utc::now().date_naive();
    
    // Check if user has already claimed reward for today
    match rewards_repo::get_claim_by_address_and_date(&state.db_pool, &addr, today).await {
        Ok(Some(_)) => {
            // User has already claimed today
            let current_streak = streak_counter::calculate_current_streak(&state.db_pool, &addr).await
                .unwrap_or(0);
            let daily_amount_kmark: u64 = std::env::var("DAILY_REWARD_AMOUNT_KMARK")
                .ok()
                .and_then(|s| s.parse().ok())
                .unwrap_or(100);
            let streak_multiplier = streak_counter::get_streak_bonus_multiplier(current_streak).await;
            let actual_amount = (daily_amount_kmark as f64 * streak_multiplier) as u64;
            
            return Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
                "canClaim": false,
                "amount": daily_amount_kmark,
                "streak": current_streak,
                "multiplier": streak_multiplier,
                "actualAmount": actual_amount
            }))));
        }
        Ok(None) => {
            // User can claim today
            let current_streak = streak_counter::calculate_current_streak(&state.db_pool, &addr).await
                .unwrap_or(0);
            let daily_amount_kmark: u64 = std::env::var("DAILY_REWARD_AMOUNT_KMARK")
                .ok()
                .and_then(|s| s.parse().ok())
                .unwrap_or(100);
            let streak_multiplier = streak_counter::get_streak_bonus_multiplier(current_streak).await;
            let actual_amount = (daily_amount_kmark as f64 * streak_multiplier) as u64;
            
            Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
                "canClaim": true,
                "amount": daily_amount_kmark,
                "streak": current_streak,
                "multiplier": streak_multiplier,
                "actualAmount": actual_amount
            }))))
        }
        Err(e) => {
            return Ok(HttpResponse::InternalServerError().json(
                ApiResponse::<()>::error("database_error", &format!("Database error: {}", e))
            ));
        }
    }
}

pub async fn claim(state: web::Data<AppState>, req: HttpRequest, _payload: web::Json<ClaimRequest>) -> Result<HttpResponse> {
    let addr = user_address_from_req(&req)?;
    let today = Utc::now().date_naive();

    if let Ok(Some(existing)) = rewards_repo::get_claim_by_address_and_date(&state.db_pool, &addr, today).await {
        return Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
            "claimId": existing.id,
            "status": existing.status,
            "txHash": existing.tx_hash,
        }))));
    }

    // Calculate streak and apply bonus
    let current_streak = streak_counter::calculate_current_streak(&state.db_pool, &addr).await
        .unwrap_or(0);
    let daily_amount_kmark: u64 = std::env::var("DAILY_REWARD_AMOUNT_KMARK").ok().and_then(|s| s.parse().ok()).unwrap_or(100);
    let streak_multiplier = streak_counter::get_streak_bonus_multiplier(current_streak).await;
    let actual_amount = (daily_amount_kmark as f64 * streak_multiplier) as u64;
    let amount_wei = U256::from(actual_amount) * U256::exp10(18);

    // No minting in HTTP; create or ensure today's pending claim

    // Create a daily checkin record if it doesn't exist
    let checkin = rewards_repo::create_daily_checkin(&state.db_pool, &addr, today).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(format!("Failed to create checkin: {}", e)))?;

    // Create a unique claim record or fetch existing
    let claim_opt = rewards_repo::create_claim_unique(
        &state.db_pool,
        Some(checkin.id),
        &addr,
        &amount_wei.to_string(),
        &std::env::var("CHAIN_ID").unwrap_or_else(|_| "97".to_string())
    ).await
    .map_err(|e| actix_web::error::ErrorInternalServerError(format!("Failed to create claim: {}", e)))?;
    let claim = if let Some(c) = claim_opt { c } else {
        // conflict -> return current state without minting twice
        let existing = rewards_repo::get_any_claim_by_address_and_date(&state.db_pool, &addr, today).await
            .ok()
            .flatten();
        return Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
            "claimId": existing.as_ref().map(|c| c.id),
            "txHash": existing.as_ref().and_then(|c| c.tx_hash.clone()),
            "streak": current_streak,
            "multiplier": streak_multiplier,
            "actualAmount": actual_amount
        }))));
    };

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "claimId": claim.id,
        "status": claim.status,
        "submitted": true,
    }))))
}

pub async fn status(state: web::Data<AppState>, req: HttpRequest) -> Result<HttpResponse> {
    let addr = user_address_from_req(&req)?;
    let today = Utc::now().date_naive();
    
    // Check if user has checked in today
    let checked = match rewards_repo::get_daily_checkin_by_address_and_date(&state.db_pool, &addr, today).await {
        Ok(Some(_)) => true,
        Ok(None) => false,
        Err(_) => false,
    };
    
    // Calculate current streak and amounts
    let current_streak = streak_counter::calculate_current_streak(&state.db_pool, &addr).await
        .unwrap_or(0);
    let daily_amount_kmark: u64 = std::env::var("DAILY_REWARD_AMOUNT_KMARK")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(100);
    let streak_multiplier = streak_counter::get_streak_bonus_multiplier(current_streak).await;
    let actual_amount = (daily_amount_kmark as f64 * streak_multiplier) as u64;
    
    // Get latest claim for user
    let latest_claim = match rewards_repo::get_latest_claim_by_address(&state.db_pool, &addr).await {
        Ok(Some(claim)) => Some(serde_json::json!({
            "id": claim.id,
            "status": claim.status,
            "txHash": claim.tx_hash,
            "createdAt": claim.created_at.to_rfc3339()
        })),
        Ok(None) => None,
        Err(_) => None,
    };

    // Can claim today? checked and no active claim (pending/succeeded)
    let any_claim_today = rewards_repo::get_any_claim_by_address_and_date(&state.db_pool, &addr, today).await
        .ok()
        .flatten();
    let active_claim = match any_claim_today.as_ref().map(|c| c.status.as_str()) {
        Some("pending") | Some("succeeded") => true,
        _ => false,
    };
    let claimed_today = matches!(any_claim_today.as_ref().map(|c| c.status.as_str()), Some("succeeded"));

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "checkedToday": checked,
        "streak": current_streak,
        "multiplier": streak_multiplier,
        "actualAmount": actual_amount,
        "canClaim": checked && !active_claim,
        "claimedToday": claimed_today,
        "latestClaim": latest_claim
    }))))
}

// New API to get user's checkin history
pub async fn history(state: web::Data<AppState>, req: HttpRequest) -> Result<HttpResponse> {
    let addr = user_address_from_req(&req)?;
    
    let checkins = match rewards_repo::get_checkins_by_address(&state.db_pool, &addr, Some(30)).await {
        Ok(checkins) => checkins,
        Err(e) => {
            return Ok(HttpResponse::InternalServerError().json(
                ApiResponse::<()>::error("database_error", &format!("Database error: {}", e))
            ));
        }
    };
    
    let checkin_dates: Vec<String> = checkins
        .iter()
        .map(|checkin| checkin.date_utc.to_string())
        .collect();
    
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "checkins": checkin_dates
    }))))
}

// New API to get user's checkin calendar data for visualization
pub async fn calendar(state: web::Data<AppState>, req: HttpRequest) -> Result<HttpResponse> {
    let addr = user_address_from_req(&req)?;
    
    let checkins = match rewards_repo::get_checkins_by_address(&state.db_pool, &addr, Some(90)).await {
        Ok(checkins) => checkins,
        Err(e) => {
            return Ok(HttpResponse::InternalServerError().json(
                ApiResponse::<()>::error("database_error", &format!("Database error: {}", e))
            ));
        }
    };
    
    // Create a map of date to checkin status
    let mut checkin_map: std::collections::HashMap<String, bool> = std::collections::HashMap::new();
    for checkin in &checkins {
        checkin_map.insert(checkin.date_utc.to_string(), true);
    }

    // Get the current streak
    let current_streak = streak_counter::calculate_current_streak(&state.db_pool, &addr).await
        .unwrap_or(0);

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "checkins": checkin_map,
        "currentStreak": current_streak,
        "totalCheckins": checkins.len()
    }))))
}

pub async fn checkin_write(state: web::Data<AppState>, req: HttpRequest) -> Result<HttpResponse> {
    let addr = user_address_from_req(&req)?;
    let today = Utc::now().date_naive();

    // Create or update today's checkin (idempotent)
    if let Err(e) = rewards_repo::create_daily_checkin(&state.db_pool, &addr, today).await {
        return Ok(HttpResponse::InternalServerError().json(
            ApiResponse::<()>::error("database_error", &format!("Failed to create checkin: {}", e))
        ));
    }

    // Compute streak and amounts
    let current_streak = streak_counter::calculate_current_streak(&state.db_pool, &addr).await
        .unwrap_or(0);
    let daily_amount_kmark: u64 = std::env::var("DAILY_REWARD_AMOUNT_KMARK")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(100);
    let streak_multiplier = streak_counter::get_streak_bonus_multiplier(current_streak).await;
    let actual_amount = (daily_amount_kmark as f64 * streak_multiplier) as u64;

    let any_claim_today = rewards_repo::get_any_claim_by_address_and_date(&state.db_pool, &addr, today).await.ok().flatten();
    if let Some(existing) = any_claim_today {
        return Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
            "checkedToday": true,
            "canClaim": false,
            "amount": daily_amount_kmark,
            "streak": current_streak,
            "multiplier": streak_multiplier,
            "actualAmount": actual_amount,
            "claimId": existing.id,
            "status": existing.status,
        }))))
    }

    // Create or ensure today's pending claim (no mint in HTTP)
    let amount_wei = U256::from(actual_amount) * U256::exp10(18);

    // Ensure checkin record exists (already done above)
    let checkin = rewards_repo::create_daily_checkin(&state.db_pool, &addr, today).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(format!("Failed to create checkin: {}", e)))?;

    // Unique insert protects against duplicates

    // Create claim record uniquely or return existing
    let claim_opt = rewards_repo::create_claim_unique(
        &state.db_pool,
        Some(checkin.id),
        &addr,
        &amount_wei.to_string(),
        &std::env::var("CHAIN_ID").unwrap_or_else(|_| "97".to_string())
    ).await
    .map_err(|e| actix_web::error::ErrorInternalServerError(format!("Failed to create claim: {}", e)))?;
    let claim = if let Some(c) = claim_opt { c } else {
        rewards_repo::get_any_claim_by_address_and_date(&state.db_pool, &addr, today).await
            .ok()
            .flatten()
            .expect("claim exists")
    };

    let token_addr_env = std::env::var("TOKEN_ADDRESS")
        .or_else(|_| std::env::var("KMARK_TOKEN_ADDRESS"))
        .or_else(|_| std::env::var("NEXT_PUBLIC_KMARK_ADDR"))
        .or_else(|_| std::env::var("NEXT_PUBLIC_BSC_TOKEN_ADDRESS"))
        .map_err(|_| actix_web::error::ErrorInternalServerError("missing token address"))?;
    let to_addr = parse_evm_address(&addr)
        .ok_or_else(|| actix_web::error::ErrorBadRequest("bad wallet address"))?;
    let cfg = EthConfig::from_env_for(&token_addr_env)
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let svc = KmarkTokenService::new(cfg).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let gas_limit = std::env::var("GAS_LIMIT")
        .ok()
        .and_then(|s| s.parse::<u64>().ok())
        .map(U256::from)
        .unwrap_or(U256::from(200_000u64));
    let gas_price = std::env::var("MAX_GAS_PRICE")
        .ok()
        .and_then(|s| s.parse::<u64>().ok())
        .map(U256::from)
        .unwrap_or(U256::from(20_000_000_000u64));

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "checkedToday": true,
        "canClaim": false,
        "amount": daily_amount_kmark,
        "streak": current_streak,
        "multiplier": streak_multiplier,
        "actualAmount": actual_amount,
        "claimId": claim.id,
        "status": claim.status,
        "submitted": true,
    }))))
}

pub async fn claim_status(state: web::Data<AppState>, req: HttpRequest) -> Result<HttpResponse> {
    let addr = user_address_from_req(&req)?;
    let today = Utc::now().date_naive();
    let claim = rewards_repo::get_any_claim_by_address_and_date(&state.db_pool, &addr, today).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(format!("Failed to fetch claim: {}", e)))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "claim": claim.map(|c| serde_json::json!({
            "id": c.id,
            "status": c.status,
            "txHash": c.tx_hash,
            "error": c.error,
            "createdAt": c.created_at.to_rfc3339(),
        }))
    }))))
}