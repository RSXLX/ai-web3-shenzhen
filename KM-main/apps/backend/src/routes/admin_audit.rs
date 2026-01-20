use actix_web::{web, HttpResponse, Result, HttpRequest};
use serde::Deserialize;
use sqlx::Row;

use crate::state::AppState;
use crate::utils::response::ApiResponse;

#[derive(Deserialize)]
pub struct AuditQuery {
    pub page: Option<i64>,
    pub limit: Option<i64>,
    pub actor: Option<i64>,
    pub resource: Option<String>,
    pub date_begin: Option<chrono::DateTime<chrono::Utc>>, 
    pub date_end: Option<chrono::DateTime<chrono::Utc>>, 
}

pub async fn list_audit(req: HttpRequest, state: web::Data<AppState>, query: web::Query<AuditQuery>) -> Result<HttpResponse> {
    let _actor = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let page = query.page.unwrap_or(1).max(1);
    let limit = query.limit.unwrap_or(20).clamp(1, 100);
    let offset = (page - 1) * limit;

    let mut count_sql = String::from("SELECT COUNT(*) AS total FROM audit_logs");
    let mut idx = 1;
    let mut has_where = false;
    if let Some(actor) = query.actor { if !has_where { count_sql.push_str(" WHERE "); has_where = true; } else { count_sql.push_str(" AND "); } count_sql.push_str(&format!("actor_id = ${}", idx)); idx += 1; }
    if let Some(resource) = &query.resource { if !has_where { count_sql.push_str(" WHERE "); has_where = true; } else { count_sql.push_str(" AND "); } count_sql.push_str(&format!("resource = ${}", idx)); idx += 1; }
    if query.date_begin.is_some() { if !has_where { count_sql.push_str(" WHERE "); has_where = true; } else { count_sql.push_str(" AND "); } count_sql.push_str(&format!("created_at >= ${}", idx)); idx += 1; }
    if query.date_end.is_some() { if !has_where { count_sql.push_str(" WHERE "); has_where = true; } else { count_sql.push_str(" AND "); } count_sql.push_str(&format!("created_at <= ${}", idx)); idx += 1; }
    let mut qc = sqlx::query(&count_sql);
    if let Some(actor) = query.actor { qc = qc.bind(actor); }
    if let Some(resource) = &query.resource { qc = qc.bind(resource); }
    if let Some(db) = &query.date_begin { qc = qc.bind(db); }
    if let Some(de) = &query.date_end { qc = qc.bind(de); }
    let row = qc.fetch_one(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let total: i64 = row.try_get("total").unwrap_or(0);

    let mut data_sql = String::from("SELECT id, actor_id, action, resource, resource_id, payload_json, created_at FROM audit_logs");
    let mut idx2 = 1;
    let mut has_where2 = false;
    if let Some(actor) = query.actor { if !has_where2 { data_sql.push_str(" WHERE "); has_where2 = true; } else { data_sql.push_str(" AND "); } data_sql.push_str(&format!("actor_id = ${}", idx2)); idx2 += 1; }
    if let Some(resource) = &query.resource { if !has_where2 { data_sql.push_str(" WHERE "); has_where2 = true; } else { data_sql.push_str(" AND "); } data_sql.push_str(&format!("resource = ${}", idx2)); idx2 += 1; }
    if query.date_begin.is_some() { if !has_where2 { data_sql.push_str(" WHERE "); has_where2 = true; } else { data_sql.push_str(" AND "); } data_sql.push_str(&format!("created_at >= ${}", idx2)); idx2 += 1; }
    if query.date_end.is_some() { if !has_where2 { data_sql.push_str(" WHERE "); has_where2 = true; } else { data_sql.push_str(" AND "); } data_sql.push_str(&format!("created_at <= ${}", idx2)); idx2 += 1; }
    data_sql.push_str(&format!(" ORDER BY created_at DESC LIMIT ${} OFFSET ${}", idx2, idx2 + 1));
    let mut qd = sqlx::query(&data_sql);
    if let Some(actor) = query.actor { qd = qd.bind(actor); }
    if let Some(resource) = &query.resource { qd = qd.bind(resource); }
    if let Some(db) = &query.date_begin { qd = qd.bind(db); }
    if let Some(de) = &query.date_end { qd = qd.bind(de); }
    qd = qd.bind(limit).bind(offset);
    let rows = qd.fetch_all(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let items: Vec<serde_json::Value> = rows.into_iter().map(|row| {
        serde_json::json!({
            "id": row.try_get::<i64, _>("id").unwrap_or_default(),
            "actor_id": row.try_get::<i64, _>("actor_id").unwrap_or_default(),
            "action": row.try_get::<String, _>("action").unwrap_or_default(),
            "resource": row.try_get::<String, _>("resource").unwrap_or_default(),
            "resource_id": row.try_get::<Option<i64>, _>("resource_id").ok().flatten(),
            "payload": row.try_get::<Option<serde_json::Value>, _>("payload_json").ok().flatten(),
            "created_at": row.try_get::<chrono::DateTime<chrono::Utc>, _>("created_at").ok(),
        })
    }).collect();

    let body = serde_json::json!({ "items": items, "pagination": { "page": page, "limit": limit, "total": total, "totalPages": ((total + limit - 1) / limit) } });
    Ok(HttpResponse::Ok().json(ApiResponse::success(body)))
}