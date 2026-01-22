use actix_web::{web, HttpRequest, HttpResponse, Result, cookie::{Cookie, SameSite}};
use serde::Deserialize;
use chrono::{Utc, Duration};
use sqlx::Row;
use ethers::types::Signature;
use ethers::utils::hash_message;
use uuid::Uuid;

use crate::state::AppState;
use crate::utils::response::ApiResponse;
use crate::repository::user_repo::UserRepository;
use crate::utils::auth::issue_user_jwt;

#[derive(Deserialize)]
pub struct WalletLoginRequest {
    pub address: String,
    pub signature: String,
    pub message: String,
    pub chain_id: u64,
}

#[derive(serde::Serialize)]
struct Claims { sub: String, exp: usize, iat: usize }

pub async fn wallet_login(state: web::Data<AppState>, payload: web::Json<WalletLoginRequest>) -> Result<HttpResponse> {
    let address = payload.address.trim().to_string();
    let signature_hex = payload.signature.trim();
    let message = payload.message.trim();
    let chain_id = payload.chain_id;

    if !(chain_id == 56 || chain_id == 97) {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("unsupported_chain", "unsupported chain")));
    }

    if address.len() != 42 || !address.starts_with("0x") {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("bad_address", "bad address")));
    }

    let sig_bytes = match hex::decode(signature_hex.trim_start_matches("0x")) { Ok(v) => v, Err(_) => { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("bad_signature", "bad signature"))); } };
    let sig = match Signature::try_from(sig_bytes.as_slice()) { Ok(s) => s, Err(_) => { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("bad_signature", "bad signature"))); } };
    let hash = hash_message(message);
    let recovered = match sig.recover(hash) { Ok(addr) => format!("0x{:x}", addr), Err(_) => { return Ok(HttpResponse::Unauthorized().json(ApiResponse::<()>::error("verify_failed", "signature verify failed"))); } };
    if !eq_ignore_case(&recovered, &address) {
        return Ok(HttpResponse::Unauthorized().json(ApiResponse::<()>::error("mismatch_address", "signature address mismatch")));
    }

    let user_repo = UserRepository::new(state.db_pool.clone());
    let _ = user_repo.get_or_create_by_address(&address).await;

    let token = issue_user_jwt(&address, 24)?;

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"token": token}))))
}

fn eq_ignore_case(a: &str, b: &str) -> bool { a.to_ascii_lowercase() == b.to_ascii_lowercase() }

#[derive(Deserialize)]
pub struct SiweNonceQuery { pub address: String, pub chain_id: u64 }

#[derive(serde::Serialize)]
pub struct SiweNonceResponse { pub challenge_id: i64, pub nonce: String, pub message: String, pub expires_at: String }

pub async fn siwe_nonce(state: web::Data<AppState>, query: web::Query<SiweNonceQuery>) -> Result<HttpResponse> {
    let address = query.address.trim().to_string();
    let chain_id = query.chain_id;
    if !is_allowed_chain(chain_id) {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("unsupported_chain", "unsupported chain")));
    }
    if address.len() != 42 || !address.starts_with("0x") {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("bad_address", "bad address")));
    }
    let domain = std::env::var("SIWE_DOMAIN").unwrap_or_else(|_| "kmarket.local".to_string());
    let uri = std::env::var("SIWE_URI").unwrap_or_else(|_| "https://kmarket.local".to_string());
    let ttl_min: i64 = std::env::var("SIWE_CHALLENGE_TTL_MIN").ok().and_then(|s| s.parse::<i64>().ok()).unwrap_or(10);
    let nonce = Uuid::new_v4().to_string();
    let now = Utc::now();
    let exp = now + Duration::minutes(ttl_min.max(1));
    let message = format!(
        "{} wants you to sign in with your Ethereum account:\n{}\n\nURI: {}\nVersion: 1\nChain ID: {}\nNonce: {}\nIssued At: {}\nExpiration Time: {}",
        domain,
        address,
        uri,
        chain_id,
        nonce,
        now.to_rfc3339(),
        exp.to_rfc3339()
    );
    let row = sqlx::query(
        "INSERT INTO login_challenges (address, chain_id, nonce, message, expires_at) VALUES ($1,$2,$3,$4,$5) RETURNING id"
    )
    .bind(address.to_ascii_lowercase())
    .bind(chain_id as i64)
    .bind(&nonce)
    .bind(&message)
    .bind(exp)
    .fetch_one(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let cid: i64 = row.try_get("id").unwrap_or(0);
    Ok(HttpResponse::Ok().json(ApiResponse::success(SiweNonceResponse { challenge_id: cid, nonce, message, expires_at: exp.to_rfc3339() })))
}

#[derive(Deserialize)]
pub struct SiweVerifyRequest { pub challenge_id: i64, pub address: String, pub signature: String }

#[derive(serde::Serialize)]
pub struct SiweVerifyResponse { pub token: String }

pub async fn siwe_verify(http_req: HttpRequest, state: web::Data<AppState>, payload: web::Json<SiweVerifyRequest>) -> Result<HttpResponse> {
    let req = payload.into_inner();
    let address = req.address.trim().to_string();
    if address.len() != 42 || !address.starts_with("0x") {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("bad_address", "bad address")));
    }
    let row_opt = sqlx::query("SELECT id, address, chain_id, nonce, message, expires_at, consumed_at FROM login_challenges WHERE id = $1")
        .bind(req.challenge_id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    if row_opt.is_none() { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("challenge_not_found", "challenge not found"))); }
    let row = row_opt.unwrap();
    let ch_addr: String = row.try_get("address").unwrap_or_default();
    let ch_msg: String = row.try_get("message").unwrap_or_default();
    let ch_exp: chrono::DateTime<Utc> = row.try_get("expires_at").unwrap_or(Utc::now());
    let ch_consumed: Option<chrono::DateTime<Utc>> = row.try_get("consumed_at").ok();
    if ch_consumed.is_some() { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("challenge_consumed", "challenge consumed"))); }
    if Utc::now() > ch_exp { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("challenge_expired", "challenge expired"))); }
    if !eq_ignore_case(&address, &ch_addr) { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("mismatch_address", "challenge address mismatch"))); }
    let sig_bytes = match hex::decode(req.signature.trim_start_matches("0x")) { Ok(v) => v, Err(_) => { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("bad_signature", "bad signature"))); } };
    let sig = match Signature::try_from(sig_bytes.as_slice()) { Ok(s) => s, Err(_) => { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("bad_signature", "bad signature"))); } };
    let hash = hash_message(&ch_msg);
    let recovered = match sig.recover(hash) { Ok(addr) => format!("0x{:x}", addr), Err(_) => { return Ok(HttpResponse::Unauthorized().json(ApiResponse::<()>::error("verify_failed", "signature verify failed"))); } };
    if !eq_ignore_case(&recovered, &address) {
        return Ok(HttpResponse::Unauthorized().json(ApiResponse::<()>::error("mismatch_address", "signature address mismatch")));
    }
    let _ = sqlx::query("UPDATE login_challenges SET consumed_at = NOW() WHERE id = $1 AND consumed_at IS NULL")
        .bind(req.challenge_id)
        .execute(&state.db_pool)
        .await;
    let user_repo = UserRepository::new(state.db_pool.clone());
    let _user = user_repo.get_or_create_by_address(&address).await;
    let token = issue_user_jwt(&address, 24)?;

    // 构建 Cookie - 根据请求判断是否需要 Secure 标记
    let is_secure = http_req
        .headers()
        .get("x-forwarded-proto")
        .and_then(|v| v.to_str().ok())
        .map(|v| v == "https")
        .unwrap_or(false)
        || http_req
            .headers()
            .get("host")
            .and_then(|v| v.to_str().ok())
            .map(|h| h.contains("kmarket.xyz") || h.contains("kmarket.io"))
            .unwrap_or(false);

    // 获取 Cookie 域名配置
    let cookie_domain = http_req
        .headers()
        .get("host")
        .and_then(|v| v.to_str().ok())
        .and_then(|host| {
            if host.ends_with(".kmarket.xyz") || host == "kmarket.xyz" {
                Some(".kmarket.xyz".to_string())
            } else if host.ends_with(".kmarket.io") || host == "kmarket.io" {
                Some(".kmarket.io".to_string())
            } else {
                None // localhost 不设置 domain
            }
        });

    // 构建 Cookie
    let same_site = if cookie_domain.is_some() { SameSite::None } else { SameSite::Lax };
    let mut cookie = Cookie::build("user_token", token.clone())
        .path("/")
        .max_age(actix_web::cookie::time::Duration::hours(24))
        .same_site(same_site)
        .http_only(true)
        .secure(is_secure)
        .finish();

    // 设置域名（如果有）
    if let Some(domain) = cookie_domain {
        cookie.set_domain(domain);
    }

    Ok(HttpResponse::Ok()
        .cookie(cookie)
        .json(ApiResponse::success(SiweVerifyResponse { token })))
}

fn is_allowed_chain(c: u64) -> bool {
    if let Ok(v) = std::env::var("USER_ALLOWED_CHAIN_IDS") {
        let set: std::collections::HashSet<u64> = v.split(',').filter_map(|s| s.trim().parse::<u64>().ok()).collect();
        return set.is_empty() || set.contains(&c);
    }
    c == 56 || c == 97
}

pub async fn logout(_state: web::Data<AppState>) -> Result<HttpResponse> {
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"message": "logged_out"}))))
}
