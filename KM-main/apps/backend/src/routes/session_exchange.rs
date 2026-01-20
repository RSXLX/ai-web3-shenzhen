use actix_web::{web, HttpResponse, Result};
use jsonwebtoken::{encode, EncodingKey, Header};
use chrono::{Utc, Duration};

#[derive(serde::Deserialize)]
pub struct ExchangeReq { pub address: String, pub chain_id: Option<String> }

#[derive(serde::Serialize)]
struct Claims { sub: String, exp: usize, iat: usize }

pub async fn exchange(payload: web::Json<ExchangeReq>) -> Result<HttpResponse> {
    let addr = payload.address.trim().to_string();
    if addr.len() != 42 || !addr.starts_with("0x") {
        return Ok(HttpResponse::BadRequest().json(crate::utils::response::ApiResponse::<()>::error("bad_address", "bad address")))
    }
    let now = Utc::now();
    let exp = now + Duration::minutes(45);
    let claims = Claims { sub: addr, iat: now.timestamp() as usize, exp: exp.timestamp() as usize };
    let secret = std::env::var("SESSION_EXCHANGE_SECRET").unwrap_or_else(|_| std::env::var("USER_JWT_SECRET").unwrap_or_else(|_| "dev_user_secret".to_string()));
    let token = encode(&Header::default(), &claims, &EncodingKey::from_secret(secret.as_bytes())).map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    Ok(HttpResponse::Ok().json(crate::utils::response::ApiResponse::success(serde_json::json!({"token": token}))))
}