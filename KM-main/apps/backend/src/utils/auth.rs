use actix_web::{HttpRequest, error::ErrorUnauthorized};
use jsonwebtoken::{DecodingKey, EncodingKey, Header, Validation, decode, encode, Algorithm};
use chrono::{Utc, Duration};
use serde::Deserialize;
use sqlx::{PgPool, Row};

#[derive(Deserialize, serde::Serialize)]
struct Claims { sub: String, exp: usize, iat: usize }

/// Validate Authorization: Bearer <JWT>, return admin_users.id
pub async fn admin_actor_id(req: &HttpRequest, pool: &PgPool) -> Result<i64, actix_web::Error> {
    let auth = req.headers().get("authorization").and_then(|v| v.to_str().ok()).unwrap_or("");
    if !auth.to_lowercase().starts_with("bearer ") {
        return Err(ErrorUnauthorized("missing_bearer"));
    }
    let token = auth.trim()[7..].trim();
    let secret = std::env::var("ADMIN_JWT_SECRET").unwrap_or_else(|_| "dev_admin_secret".to_string());
    let data = decode::<Claims>(token, &DecodingKey::from_secret(secret.as_bytes()), &Validation::new(Algorithm::HS256))
        .map_err(|_| ErrorUnauthorized("invalid_token"))?;
    let email = data.claims.sub;
    // Dev bypass - 仅在 DEV_MODE=true 时启用（生产环境禁用）
    if std::env::var("DEV_MODE").map(|v| v == "true").unwrap_or(false) && email == "dev_admin" {
        tracing::warn!("Dev bypass used - this should not happen in production!");
        return Ok(1);
    }

    let row = sqlx::query("SELECT id FROM admin_users WHERE email = $1")
        .bind(email)
        .fetch_optional(pool)
        .await
        .map_err(|_| ErrorUnauthorized("auth_db_error"))?;
    if let Some(r) = row { Ok(r.try_get("id").unwrap_or(0)) } else { Err(ErrorUnauthorized("admin_not_found")) }
}

pub fn issue_user_jwt(address: &str, ttl_hours: i64) -> Result<String, actix_web::Error> {
    let now = Utc::now();
    let exp = now + Duration::hours(ttl_hours.max(1));
    let claims = Claims { sub: address.trim().to_string(), iat: now.timestamp() as usize, exp: exp.timestamp() as usize };
    let secret = std::env::var("USER_JWT_SECRET").unwrap_or_else(|_| "dev_user_secret".to_string());
    let token = encode(&Header::default(), &claims, &EncodingKey::from_secret(secret.as_bytes()))
        .map_err(|_| actix_web::error::ErrorInternalServerError("jwt_encode_failed"))?;
    Ok(token)
}