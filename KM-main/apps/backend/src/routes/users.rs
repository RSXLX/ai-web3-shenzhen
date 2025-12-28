use actix_web::{web, HttpResponse, Result};
use serde::Deserialize;
use crate::state::AppState;
use crate::repository::user_repo::{UserRepository, CreateUserRequest};
use crate::utils::response::ApiResponse;

#[derive(Deserialize)]
pub struct CreateUserBody {
    pub address: String,
    pub username: Option<String>,
    pub email: Option<String>,
}

pub async fn create_user(state: web::Data<AppState>, body: web::Json<CreateUserBody>) -> Result<HttpResponse> {
    let repo = UserRepository::new(state.db_pool.clone());
    let user = repo.create(CreateUserRequest { address: body.address.clone(), username: body.username.clone(), email: body.email.clone(), password_hash: None, salt: None, status: Some("active".into()), twitter_username: None, social_connections: None })
        .await
        .map_err(|e| actix_web::error::ErrorBadRequest(e))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(user)))
}

#[derive(Deserialize)]
pub struct UserPath { pub id: i64 }

pub async fn get_user(state: web::Data<AppState>, path: web::Path<UserPath>) -> Result<HttpResponse> {
    let id = path.id;
    tracing::info!("get_user: requesting id={}", id);
    let rec = sqlx::query_as::<_, crate::models::user::User>(
        r#"SELECT id, address, username, email, password_hash, salt, status, version, created_at, updated_at, twitter_username, social_connections FROM users WHERE id = $1"#
    )
    .bind(id)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    match rec { Some(u) => Ok(HttpResponse::Ok().json(ApiResponse::success(u))), None => Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("NOT_FOUND", "user not found"))) }
}

#[derive(Deserialize)]
pub struct UpdateUserEmailBody { pub expected_version: i32, pub email: String }

pub async fn update_user_email(state: web::Data<AppState>, path: web::Path<UserPath>, body: web::Json<UpdateUserEmailBody>) -> Result<HttpResponse> {
    let repo = UserRepository::new(state.db_pool.clone());
    let updated = repo.update_email_with_version(path.id, body.expected_version, &body.email)
        .await
        .map_err(|e| actix_web::error::ErrorConflict(e))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(updated)))
}

pub async fn delete_user(state: web::Data<AppState>, path: web::Path<UserPath>) -> Result<HttpResponse> {
    let repo = UserRepository::new(state.db_pool.clone());
    repo.delete_by_id(path.id).await
        .map_err(|e| actix_web::error::ErrorNotFound(e))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"deleted": true, "id": path.id}))))
}

#[derive(Deserialize)]
pub struct AddressPath { pub address: String }

#[derive(Deserialize)]
pub struct UpdateProfileBody { pub expected_version: i32, pub username: Option<String>, pub email: Option<String>, pub twitter_username: Option<String> }

pub async fn get_user_profile(state: web::Data<AppState>, path: web::Path<AddressPath>) -> Result<HttpResponse> {
    let repo = UserRepository::new(state.db_pool.clone());
    let rec = repo.find_by_address(&path.address)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    match rec {
        Some(u) => Ok(HttpResponse::Ok().json(ApiResponse::success(u))),
        None => Ok(HttpResponse::NotFound().json(ApiResponse::<()> ::error("NOT_FOUND", "user not found")))
    }
}

pub async fn update_user_profile(state: web::Data<AppState>, path: web::Path<AddressPath>, body: web::Json<UpdateProfileBody>) -> Result<HttpResponse> {
    let repo = UserRepository::new(state.db_pool.clone());
    let addr = path.address.clone();
    let expected = body.expected_version;
    // try update if exists and version matches, otherwise create when expected_version == 0 and not exists
    let existing = repo.find_by_address(&addr).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    if let Some(u) = existing {
        if u.version != expected { return Ok(HttpResponse::Conflict().json(ApiResponse::<()> ::error("VERSION_CONFLICT", "version mismatch"))); }
        let updated = repo.update_profile_with_version_by_address(&addr, expected, body.username.clone(), body.email.clone(), body.twitter_username.clone())
            .await
            .map_err(|e| actix_web::error::ErrorConflict(e))?;
        return Ok(HttpResponse::Ok().json(ApiResponse::success(updated)));
    } else {
        if expected != 0 {
            return Ok(HttpResponse::NotFound().json(ApiResponse::<()> ::error("NOT_FOUND", "user not found")));
        }
        let created = repo.create(CreateUserRequest { address: addr, username: body.username.clone(), email: body.email.clone(), password_hash: None, salt: None, status: Some("active".into()), twitter_username: body.twitter_username.clone(), social_connections: None })
            .await
            .map_err(|e| actix_web::error::ErrorBadRequest(e))?;
        return Ok(HttpResponse::Ok().json(ApiResponse::success(created)));
    }
}

pub async fn disconnect_twitter(state: web::Data<AppState>, path: web::Path<AddressPath>) -> Result<HttpResponse> {
    let repo = UserRepository::new(state.db_pool.clone());
    let addr = path.address.clone();
    
    // Update user profile with null twitter_username
    let existing = repo.find_by_address(&addr).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    if let Some(u) = existing {
        let updated = repo.update_profile_with_version_by_address(&addr, u.version, None, None, None)
            .await
            .map_err(|e| actix_web::error::ErrorConflict(e))?;
        return Ok(HttpResponse::Ok().json(ApiResponse::success(updated)));
    } else {
        return Ok(HttpResponse::NotFound().json(ApiResponse::<()> ::error("NOT_FOUND", "user not found")));
    }
}