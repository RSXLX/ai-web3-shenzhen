use actix_web::{web, HttpResponse, Result};
use serde::Deserialize;
use crate::state::AppState;
use crate::repository::user_repo::{UserRepository, CreateUserRequest};
use crate::utils::response::ApiResponse;
use actix_multipart::Multipart;
use futures_util::TryStreamExt;
use std::io::Write;
use std::path::Path;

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

// ============================================
// 本地KMARK余额API
// ============================================

use crate::repository::user_repo::{get_kmark_balance, reset_kmark_balance, DEFAULT_KMARK_BALANCE};

/// 获取用户KMARK余额
/// GET /users/{address}/balance
pub async fn get_user_balance(state: web::Data<AppState>, path: web::Path<AddressPath>) -> Result<HttpResponse> {
    let balance = get_kmark_balance(&state.db_pool, &path.address).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(format!("Failed to get balance: {}", e)))?;
    
    // 转换为可读格式 (按 1e18 缩放)
    let balance_num: f64 = balance.parse::<f64>().unwrap_or(0.0);
    let balance_kmark = balance_num / 1e18;
    
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "address": path.address,
        "balance": balance,
        "balance_kmark": balance_kmark,
        "currency": "KMARK"
    }))))
}

#[derive(Deserialize)]
pub struct ResetBalanceBody {
    pub amount: Option<String>,  // Wei单位，不填则使用默认值
}

/// 重置用户KMARK余额（管理员/测试用）
/// POST /users/{address}/balance/reset
pub async fn reset_user_balance(
    state: web::Data<AppState>, 
    path: web::Path<AddressPath>,
    body: web::Json<ResetBalanceBody>
) -> Result<HttpResponse> {
    // 先确保用户存在
    let repo = UserRepository::new(state.db_pool.clone());
    let _ = repo.get_or_create_by_address(&path.address).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(format!("Failed to get/create user: {}", e)))?;
    
    let new_balance = reset_kmark_balance(
        &state.db_pool, 
        &path.address, 
        body.amount.as_deref()
    ).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(format!("Failed to reset balance: {}", e)))?;
    
    let balance_num: f64 = new_balance.parse::<f64>().unwrap_or(0.0);
    let balance_kmark = balance_num / 1e18;
    
    tracing::info!("Reset balance for {}: {} KMARK", path.address, balance_kmark);
    
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "address": path.address,
        "balance": new_balance,
        "balance_kmark": balance_kmark,
        "currency": "KMARK",
        "message": "Balance reset successfully"
    }))))
}

/// 上传用户头像
/// POST /users/{address}/avatar
pub async fn upload_avatar(
    state: web::Data<AppState>, 
    path: web::Path<AddressPath>,
    mut payload: Multipart,
) -> Result<HttpResponse> {
    let address = path.address.clone();
    let repo = UserRepository::new(state.db_pool.clone());
    
    // 1. 验证用户存在
    match repo.find_by_address(&address).await {
        Ok(Some(_)) => {},
        Ok(None) => return Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("USER_NOT_FOUND", "User not found"))),
        Err(e) => return Err(actix_web::error::ErrorInternalServerError(e)),
    };
    
    // 2. 处理文件上传
    let mut file_url = String::new();
    
    while let Ok(Some(mut field)) = payload.try_next().await {
        let content_disposition = field.content_disposition();
        let filename = content_disposition.get_filename().map(|f| f.to_string());
        
        if let Some(filename) = filename {
            let extension = Path::new(&filename)
                .extension()
                .and_then(std::ffi::OsStr::to_str)
                .unwrap_or("jpg");
            
            // Generate unique filename: address_timestamp.ext
            let new_filename = format!("{}_{}.{}", address, chrono::Utc::now().timestamp(), extension);
            let filepath = format!("./public/uploads/avatars/{}", new_filename);
            
            // Create directory if not exists
            if let Some(parent) = Path::new(&filepath).parent() {
                std::fs::create_dir_all(parent)?;
            }
            
            let mut f = web::block(move || std::fs::File::create(filepath)).await??;
            
            while let Ok(Some(chunk)) = field.try_next().await {
                f = web::block(move || f.write_all(&chunk).map(|_| f)).await??;
            }
            
            file_url = format!("/uploads/avatars/{}", new_filename);
            break; // Only process first file
        }
    }
    
    if file_url.is_empty() {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("INVALID_FILE", "No file uploaded")));
    }
    
    // 3. 更新数据库
    let updated_user = repo.update_avatar(&address, &file_url)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        
    Ok(HttpResponse::Ok().json(ApiResponse::success(updated_user)))
}