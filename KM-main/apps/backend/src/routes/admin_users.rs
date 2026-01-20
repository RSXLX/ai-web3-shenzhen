use actix_web::{web, HttpResponse, Result, HttpRequest};
use serde::Deserialize;
use sqlx::Row;

use crate::state::AppState;
use crate::utils::response::ApiResponse;

#[derive(Deserialize)]
pub struct AdminUsersQuery {
    pub page: Option<i64>,
    pub limit: Option<i64>,
    pub q: Option<String>,
    pub status: Option<String>,
    pub blacklisted: Option<bool>,
    pub whitelisted: Option<bool>,
}

pub async fn list_users(req: HttpRequest, state: web::Data<AppState>, query: web::Query<AdminUsersQuery>) -> Result<HttpResponse> {
    let _actor = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let page = query.page.unwrap_or(1).max(1);
    let limit = query.limit.unwrap_or(20).clamp(1, 100);
    let offset = (page - 1) * limit;

    let mut count_sql = String::from("SELECT COUNT(*) AS total FROM users u");
    let mut idx = 1;
    let mut has_where = false;
    if let Some(_status) = &query.status {
        if !has_where { count_sql.push_str(" WHERE "); has_where = true; } else { count_sql.push_str(" AND "); }
        count_sql.push_str(&format!("u.status = ${}", idx)); idx += 1;
    }
    if let Some(_blacklisted) = query.blacklisted {
        if !has_where { count_sql.push_str(" WHERE "); has_where = true; } else { count_sql.push_str(" AND "); }
        count_sql.push_str(&format!("u.blacklisted = ${}", idx)); idx += 1;
    }
    if let Some(_whitelisted) = query.whitelisted {
        if !has_where { count_sql.push_str(" WHERE "); has_where = true; } else { count_sql.push_str(" AND "); }
        count_sql.push_str(&format!("u.whitelisted = ${}", idx)); idx += 1;
    }
    if let Some(_q) = &query.q {
        if !has_where { count_sql.push_str(" WHERE "); has_where = true; } else { count_sql.push_str(" AND "); }
        count_sql.push_str(&format!("(u.address ILIKE ${} OR u.username ILIKE ${} OR u.email ILIKE ${})", idx, idx + 1, idx + 2)); idx += 3;
    }
    let mut qc = sqlx::query(&count_sql);
    if let Some(status) = &query.status { qc = qc.bind(status); }
    if let Some(blacklisted) = query.blacklisted { qc = qc.bind(blacklisted); }
    if let Some(whitelisted) = query.whitelisted { qc = qc.bind(whitelisted); }
    if let Some(q) = &query.q { let pat = format!("%{}%", q); qc = qc.bind(pat.clone()).bind(pat.clone()).bind(pat); }
    let row = qc.fetch_one(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let total: i64 = row.try_get("total").unwrap_or(0);

    let mut data_sql = String::from(
        "SELECT u.id, u.address, u.username, u.email, u.status, u.total_pnl, u.balance, u.blacklisted, u.whitelisted, u.created_at, u.updated_at FROM users u"
    );
    let mut idx2 = 1;
    let mut has_where2 = false;
    if let Some(status) = &query.status {
        if !has_where2 { data_sql.push_str(" WHERE "); has_where2 = true; } else { data_sql.push_str(" AND "); }
        data_sql.push_str(&format!("u.status = ${}", idx2)); idx2 += 1;
    }
    if let Some(blacklisted) = query.blacklisted {
        if !has_where2 { data_sql.push_str(" WHERE "); has_where2 = true; } else { data_sql.push_str(" AND "); }
        data_sql.push_str(&format!("u.blacklisted = ${}", idx2)); idx2 += 1;
    }
    if let Some(whitelisted) = query.whitelisted {
        if !has_where2 { data_sql.push_str(" WHERE "); has_where2 = true; } else { data_sql.push_str(" AND "); }
        data_sql.push_str(&format!("u.whitelisted = ${}", idx2)); idx2 += 1;
    }
    if let Some(_q) = &query.q {
        if !has_where2 { data_sql.push_str(" WHERE "); has_where2 = true; } else { data_sql.push_str(" AND "); }
        data_sql.push_str(&format!("(u.address ILIKE ${} OR u.username ILIKE ${} OR u.email ILIKE ${})", idx2, idx2 + 1, idx2 + 2)); idx2 += 3;
    }
    data_sql.push_str(&format!(" ORDER BY u.created_at DESC LIMIT ${} OFFSET ${}", idx2, idx2 + 1));
    let mut qd = sqlx::query(&data_sql);
    if let Some(status) = &query.status { qd = qd.bind(status); }
    if let Some(blacklisted) = query.blacklisted { qd = qd.bind(blacklisted); }
    if let Some(whitelisted) = query.whitelisted { qd = qd.bind(whitelisted); }
    if let Some(q) = &query.q { let pat = format!("%{}%", q); qd = qd.bind(pat.clone()).bind(pat.clone()).bind(pat); }
    qd = qd.bind(limit).bind(offset);
    let rows = qd.fetch_all(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let items: Vec<serde_json::Value> = rows.into_iter().map(|row| {
        serde_json::json!({
            "id": row.try_get::<i64, _>("id").unwrap_or_default(),
            "address": row.try_get::<String, _>("address").unwrap_or_default(),
            "username": row.try_get::<Option<String>, _>("username").ok().flatten(),
            "email": row.try_get::<Option<String>, _>("email").ok().flatten(),
            "status": row.try_get::<String, _>("status").unwrap_or_default(),
            "total_pnl": row.try_get::<Option<bigdecimal::BigDecimal>, _>("total_pnl").ok().flatten().map(|d| d.to_string()),
            "balance": row.try_get::<Option<bigdecimal::BigDecimal>, _>("balance").ok().flatten().map(|d| d.to_string()),
            "blacklisted": row.try_get::<bool, _>("blacklisted").unwrap_or(false),
            "whitelisted": row.try_get::<bool, _>("whitelisted").unwrap_or(false),
            "created_at": row.try_get::<chrono::DateTime<chrono::Utc>, _>("created_at").ok(),
            "updated_at": row.try_get::<chrono::DateTime<chrono::Utc>, _>("updated_at").ok(),
        })
    }).collect();

    let body = serde_json::json!({ "items": items, "pagination": { "page": page, "limit": limit, "total": total, "totalPages": ((total + limit - 1) / limit) } });
    Ok(HttpResponse::Ok().json(ApiResponse::success(body)))
}

pub async fn get_user_detail(req: HttpRequest, state: web::Data<AppState>, path: web::Path<i64>) -> Result<HttpResponse> {
    let _actor = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let id = path.into_inner();
    let row = sqlx::query("SELECT id, address, username, email, status, total_pnl, balance, blacklisted, whitelisted, created_at, updated_at FROM users WHERE id = $1")
        .bind(id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    if let Some(row) = row {
        let item = serde_json::json!({
            "id": row.try_get::<i64, _>("id").unwrap_or_default(),
            "address": row.try_get::<String, _>("address").unwrap_or_default(),
            "username": row.try_get::<Option<String>, _>("username").ok().flatten(),
            "email": row.try_get::<Option<String>, _>("email").ok().flatten(),
            "status": row.try_get::<String, _>("status").unwrap_or_default(),
            "total_pnl": row.try_get::<Option<bigdecimal::BigDecimal>, _>("total_pnl").ok().flatten().map(|d| d.to_string()),
            "balance": row.try_get::<Option<bigdecimal::BigDecimal>, _>("balance").ok().flatten().map(|d| d.to_string()),
            "blacklisted": row.try_get::<bool, _>("blacklisted").unwrap_or(false),
            "whitelisted": row.try_get::<bool, _>("whitelisted").unwrap_or(false),
            "created_at": row.try_get::<chrono::DateTime<chrono::Utc>, _>("created_at").ok(),
            "updated_at": row.try_get::<chrono::DateTime<chrono::Utc>, _>("updated_at").ok(),
        });
        return Ok(HttpResponse::Ok().json(ApiResponse::success(item)));
    }
    Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("not_found", "user not found")))
}

#[derive(Deserialize)]
pub struct UpdateUserStatusRequest { pub status: String }

pub async fn update_user_status(req: HttpRequest, state: web::Data<AppState>, path: web::Path<i64>, payload: web::Json<UpdateUserStatusRequest>) -> Result<HttpResponse> {
    let actor_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let id = path.into_inner();
    let status = payload.status.trim();
    let allowed = ["active", "disabled", "suspended"];
    if !allowed.contains(&status) { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("invalid_status", "status invalid"))); }
    let rec = sqlx::query("UPDATE users SET status = $1 WHERE id = $2 RETURNING id")
        .bind(status)
        .bind(id)
        .fetch_one(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let rid: i64 = rec.try_get("id").unwrap_or(id);
    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4, $5)")
        .bind(actor_id).bind("admin.user_status").bind("users").bind(rid)
        .bind(serde_json::json!({"status": status}))
        .execute(&state.db_pool).await;
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"id": rid, "status": status}))))
}

#[derive(Deserialize)]
pub struct FlagRequest { pub value: Option<bool> }

pub async fn set_blacklist(req: HttpRequest, state: web::Data<AppState>, path: web::Path<i64>, payload: web::Json<FlagRequest>) -> Result<HttpResponse> {
    let actor_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let id = path.into_inner();
    let val = payload.value.unwrap_or(true);
    let rec = sqlx::query("UPDATE users SET blacklisted = $1 WHERE id = $2 RETURNING id")
        .bind(val)
        .bind(id)
        .fetch_one(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let rid: i64 = rec.try_get("id").unwrap_or(id);
    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4, $5)")
        .bind(actor_id).bind("admin.user_blacklist").bind("users").bind(rid)
        .bind(serde_json::json!({"blacklisted": val}))
        .execute(&state.db_pool).await;
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"id": rid, "blacklisted": val}))))
}

pub async fn set_whitelist(req: HttpRequest, state: web::Data<AppState>, path: web::Path<i64>, payload: web::Json<FlagRequest>) -> Result<HttpResponse> {
    let actor_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let id = path.into_inner();
    let val = payload.value.unwrap_or(true);
    let rec = sqlx::query("UPDATE users SET whitelisted = $1 WHERE id = $2 RETURNING id")
        .bind(val)
        .bind(id)
        .fetch_one(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let rid: i64 = rec.try_get("id").unwrap_or(id);
    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4, $5)")
        .bind(actor_id).bind("admin.user_whitelist").bind("users").bind(rid)
        .bind(serde_json::json!({"whitelisted": val}))
        .execute(&state.db_pool).await;
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"id": rid, "whitelisted": val}))))
}

pub async fn get_user_stats(req: HttpRequest, state: web::Data<AppState>, path: web::Path<i64>) -> Result<HttpResponse> {
    let _actor = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let id = path.into_inner();
    let row = sqlx::query(
        "SELECT u.total_pnl, u.balance, (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS order_count FROM users u WHERE u.id = $1"
    )
    .bind(id)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    if let Some(row) = row {
        let body = serde_json::json!({
            "total_pnl": row.try_get::<Option<bigdecimal::BigDecimal>, _>("total_pnl").ok().flatten().map(|d| d.to_string()),
            "balance": row.try_get::<Option<bigdecimal::BigDecimal>, _>("balance").ok().flatten().map(|d| d.to_string()),
            "order_count": row.try_get::<i64, _>("order_count").unwrap_or(0)
        });
        return Ok(HttpResponse::Ok().json(ApiResponse::success(body)));
    }
    Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("not_found", "user not found")))
}

// ============================================
// 批量操作 API
// ============================================

#[derive(Deserialize)]
pub struct BatchUpdateStatusRequest {
    pub user_ids: Vec<i64>,
    pub status: String,
}

/// 批量更新用户状态
/// PUT /admin/users/batch/status
pub async fn batch_update_status(
    req: HttpRequest,
    state: web::Data<AppState>,
    payload: web::Json<BatchUpdateStatusRequest>,
) -> Result<HttpResponse> {
    let actor_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    
    // 验证状态值
    let status = payload.status.trim();
    let allowed = ["active", "disabled", "suspended"];
    if !allowed.contains(&status) {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            "invalid_status",
            "status must be one of: active, disabled, suspended",
        )));
    }
    
    // 限制批量操作数量
    if payload.user_ids.is_empty() {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            "empty_ids",
            "user_ids cannot be empty",
        )));
    }
    if payload.user_ids.len() > 100 {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            "too_many_ids",
            "cannot update more than 100 users at once",
        )));
    }
    
    // 执行批量更新
    let result = sqlx::query(
        "UPDATE users SET status = $1, updated_at = NOW() WHERE id = ANY($2) RETURNING id"
    )
    .bind(status)
    .bind(&payload.user_ids)
    .fetch_all(&state.db_pool)
    .await;
    
    match result {
        Ok(rows) => {
            let updated_count = rows.len();
            let updated_ids: Vec<i64> = rows.iter()
                .filter_map(|r| r.try_get::<i64, _>("id").ok())
                .collect();
            
            // 记录审计日志
            let _ = sqlx::query(
                "INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4, $5)"
            )
            .bind(actor_id)
            .bind("admin.batch_user_status")
            .bind("users")
            .bind(0i64)
            .bind(serde_json::json!({
                "status": status,
                "user_ids": updated_ids,
                "count": updated_count
            }))
            .execute(&state.db_pool)
            .await;
            
            Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
                "total": payload.user_ids.len(),
                "updated": updated_count,
                "failed": payload.user_ids.len() - updated_count,
                "errors": []
            }))))
        }
        Err(e) => {
            Ok(HttpResponse::InternalServerError().json(ApiResponse::<()>::error(
                "update_failed",
                &format!("Failed to update users: {}", e),
            )))
        }
    }
}

// ============================================
// 用户订单历史 API
// ============================================

#[derive(Deserialize)]
pub struct UserOrdersQuery {
    pub page: Option<i64>,
    pub limit: Option<i64>,
    pub status: Option<String>,
}

/// 获取用户订单历史
/// GET /admin/users/{id}/orders
pub async fn get_user_orders(
    req: HttpRequest,
    state: web::Data<AppState>,
    path: web::Path<i64>,
    query: web::Query<UserOrdersQuery>,
) -> Result<HttpResponse> {
    let _actor = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let user_id = path.into_inner();
    let page = query.page.unwrap_or(1).max(1);
    let limit = query.limit.unwrap_or(20).clamp(1, 100);
    let offset = (page - 1) * limit;
    
    // 验证用户存在
    let user_exists = sqlx::query("SELECT id FROM users WHERE id = $1")
        .bind(user_id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    if user_exists.is_none() {
        return Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error(
            "not_found",
            "user not found",
        )));
    }
    
    // 构建查询
    let mut count_sql = String::from("SELECT COUNT(*) AS total FROM orders WHERE user_id = $1");
    let mut data_sql = String::from(
        "SELECT o.id, o.order_id, o.market_id, o.amount, o.odds, o.option, o.status, \
         o.close_pnl, o.created_at, o.updated_at, o.order_type, o.leverage, \
         m.title AS market_title \
         FROM orders o \
         LEFT JOIN markets m ON m.id = o.market_id \
         WHERE o.user_id = $1"
    );
    
    let mut bind_idx = 2;
    if let Some(status) = &query.status {
        count_sql.push_str(&format!(" AND status = ${}", bind_idx));
        data_sql.push_str(&format!(" AND o.status = ${}", bind_idx));
        bind_idx += 1;
        let _ = status; // suppress warning, will be used below
    }
    
    data_sql.push_str(&format!(" ORDER BY o.created_at DESC LIMIT ${} OFFSET ${}", bind_idx, bind_idx + 1));
    
    // 获取总数
    let mut count_query = sqlx::query(&count_sql).bind(user_id);
    if let Some(status) = &query.status {
        count_query = count_query.bind(status);
    }
    let count_row = count_query
        .fetch_one(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let total: i64 = count_row.try_get("total").unwrap_or(0);
    
    // 获取订单数据
    let mut data_query = sqlx::query(&data_sql).bind(user_id);
    if let Some(status) = &query.status {
        data_query = data_query.bind(status);
    }
    data_query = data_query.bind(limit).bind(offset);
    
    let rows = data_query
        .fetch_all(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    let items: Vec<serde_json::Value> = rows.into_iter().map(|row| {
        serde_json::json!({
            "id": row.try_get::<i64, _>("id").unwrap_or_default(),
            "order_id": row.try_get::<i64, _>("order_id").unwrap_or_default(),
            "market_id": row.try_get::<i64, _>("market_id").unwrap_or_default(),
            "market_title": row.try_get::<Option<String>, _>("market_title").ok().flatten(),
            "amount": row.try_get::<bigdecimal::BigDecimal, _>("amount").ok().map(|d| d.to_string()),
            "odds": row.try_get::<bigdecimal::BigDecimal, _>("odds").ok().map(|d| d.to_string()),
            "option": row.try_get::<i16, _>("option").unwrap_or_default(),
            "status": row.try_get::<String, _>("status").unwrap_or_default(),
            "order_type": row.try_get::<Option<String>, _>("order_type").ok().flatten(),
            "leverage": row.try_get::<Option<i16>, _>("leverage").ok().flatten(),
            "close_pnl": row.try_get::<Option<bigdecimal::BigDecimal>, _>("close_pnl").ok().flatten().map(|d| d.to_string()),
            "created_at": row.try_get::<chrono::DateTime<chrono::Utc>, _>("created_at").ok(),
            "updated_at": row.try_get::<chrono::DateTime<chrono::Utc>, _>("updated_at").ok(),
        })
    }).collect();
    
    let body = serde_json::json!({
        "items": items,
        "pagination": {
            "page": page,
            "limit": limit,
            "total": total,
            "totalPages": ((total + limit - 1) / limit)
        }
    });
    
    Ok(HttpResponse::Ok().json(ApiResponse::success(body)))
}

// ============================================
// 导出用户 CSV API
// ============================================

/// 导出用户数据为 CSV
/// GET /admin/users/export
pub async fn export_users_csv(
    req: HttpRequest,
    state: web::Data<AppState>,
    query: web::Query<AdminUsersQuery>,
) -> Result<HttpResponse> {
    let _actor = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    
    // 构建查询 (复用 list_users 的逻辑，但不分页)
    let mut data_sql = String::from(
        "SELECT u.id, u.address, u.username, u.email, u.status, u.balance, u.blacklisted, u.whitelisted, u.created_at, \
         (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS order_count \
         FROM users u"
    );
    
    let mut idx = 1;
    let mut has_where = false;
    if let Some(_status) = &query.status {
        if !has_where { data_sql.push_str(" WHERE "); has_where = true; } else { data_sql.push_str(" AND "); }
        data_sql.push_str(&format!("u.status = ${}", idx)); idx += 1;
    }
    if let Some(_q) = &query.q {
        if !has_where { data_sql.push_str(" WHERE "); has_where = true; } else { data_sql.push_str(" AND "); }
        data_sql.push_str(&format!("(u.address ILIKE ${} OR u.username ILIKE ${} OR u.email ILIKE ${})", idx, idx + 1, idx + 2));
    }
    data_sql.push_str(" ORDER BY u.created_at DESC LIMIT 10000"); // 限制最大导出数量
    
    let mut qd = sqlx::query(&data_sql);
    if let Some(status) = &query.status { qd = qd.bind(status); }
    if let Some(q) = &query.q { let pat = format!("%{}%", q); qd = qd.bind(pat.clone()).bind(pat.clone()).bind(pat); }
    
    let rows = qd.fetch_all(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    // 生成 CSV
    let mut csv_content = String::from("id,address,username,email,status,balance,blacklisted,whitelisted,created_at,order_count\n");
    
    for row in rows {
        let id: i64 = row.try_get("id").unwrap_or_default();
        let address: String = row.try_get("address").unwrap_or_default();
        let username: Option<String> = row.try_get("username").ok().flatten();
        let email: Option<String> = row.try_get("email").ok().flatten();
        let status: String = row.try_get("status").unwrap_or_default();
        let balance: Option<bigdecimal::BigDecimal> = row.try_get("balance").ok().flatten();
        let blacklisted: bool = row.try_get("blacklisted").unwrap_or(false);
        let whitelisted: bool = row.try_get("whitelisted").unwrap_or(false);
        let created_at: Option<chrono::DateTime<chrono::Utc>> = row.try_get("created_at").ok();
        let order_count: i64 = row.try_get("order_count").unwrap_or(0);
        
        csv_content.push_str(&format!(
            "{},{},{},{},{},{},{},{},{},{}\n",
            id,
            address,
            username.unwrap_or_default(),
            email.unwrap_or_default(),
            status,
            balance.map(|d| d.to_string()).unwrap_or_default(),
            blacklisted,
            whitelisted,
            created_at.map(|d| d.to_rfc3339()).unwrap_or_default(),
            order_count
        ));
    }
    
    Ok(HttpResponse::Ok()
        .content_type("text/csv; charset=utf-8")
        .insert_header(("Content-Disposition", "attachment; filename=\"users.csv\""))
        .body(csv_content))
}