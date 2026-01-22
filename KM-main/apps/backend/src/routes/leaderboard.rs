use actix_web::{web, HttpResponse, Result};
use serde::{Deserialize, Serialize};
use sqlx::Row;
use crate::state::AppState;
use crate::utils::response::ApiResponse;
use actix_web::HttpRequest;

#[derive(Deserialize)]
pub struct ListQuery { pub page: Option<i64>, pub limit: Option<i64> }

#[derive(Serialize)]
pub struct LeaderboardItem {
    pub rank: i64,
    pub address: String,
    pub username: Option<String>,
    pub dollar_score: String,
    pub ref_score: String,
    pub pts_score: String,
    pub multiplier: f64,
    pub total: String,
}

#[derive(Serialize)]
pub struct LeaderboardList {
    pub items: Vec<LeaderboardItem>,
    pub page: i64,
    pub limit: i64,
    pub total_users: i64,
}

pub async fn list(state: web::Data<AppState>, query: web::Query<ListQuery>) -> Result<HttpResponse> {
    let page = query.page.unwrap_or(1).max(1);
    let limit = query.limit.unwrap_or(50).clamp(1, 200);
    let offset = (page - 1) * limit;

    let pool = &state.db_pool;

    let total_users_row = sqlx::query("SELECT COUNT(*) AS c FROM users")
        .fetch_one(pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let total_users: i64 = total_users_row.try_get("c").unwrap_or(0);

    let sql = r#"
        WITH agg AS (
            SELECT
                u.id,
                u.address,
                u.username,
                COALESCE(u.total_pnl, 0)::NUMERIC AS dollar_score,
                0::NUMERIC AS ref_score,
                COALESCE(cnt.cnt, 0)::NUMERIC AS pts_score,
                1.0::DOUBLE PRECISION AS multiplier
            FROM users u
            LEFT JOIN (
                SELECT user_id, COUNT(*) AS cnt FROM orders GROUP BY user_id
            ) cnt ON cnt.user_id = u.id
        ), tot AS (
            SELECT *, (dollar_score + ref_score + pts_score) * multiplier AS total FROM agg
        ), ranked AS (
            SELECT ROW_NUMBER() OVER (ORDER BY total DESC) AS rank, address, username, dollar_score, ref_score, pts_score, multiplier, total
            FROM tot
        )
        SELECT rank,
               address,
               username,
               dollar_score::TEXT AS dollar_score,
               ref_score::TEXT AS ref_score,
               pts_score::TEXT AS pts_score,
               multiplier::DOUBLE PRECISION AS multiplier,
               total::TEXT AS total
        FROM ranked
        ORDER BY rank
        LIMIT $1 OFFSET $2
    "#;

    let rows = sqlx::query(sql)
        .bind(limit)
        .bind(offset)
        .fetch_all(pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let items: Vec<LeaderboardItem> = rows.into_iter().map(|r| LeaderboardItem {
        rank: r.try_get("rank").unwrap_or(0),
        address: r.try_get("address").unwrap_or_else(|_| "".into()),
        username: r.try_get::<Option<String>, _>("username").ok().flatten(),
        dollar_score: r.try_get("dollar_score").unwrap_or_else(|_| "0".into()),
        ref_score: r.try_get("ref_score").unwrap_or_else(|_| "0".into()),
        pts_score: r.try_get("pts_score").unwrap_or_else(|_| "0".into()),
        multiplier: r.try_get("multiplier").unwrap_or(1.0),
        total: r.try_get("total").unwrap_or_else(|_| "0".into()),
    }).collect();

    Ok(HttpResponse::Ok().json(ApiResponse::success(LeaderboardList { items, page, limit, total_users })))
}

#[derive(Deserialize)]
pub struct AddrPath { pub address: String }

#[derive(Serialize)]
pub struct LeaderboardRow {
    pub rank: i64,
    pub address: String,
    pub username: Option<String>,
    pub dollar_score: String,
    pub ref_score: String,
    pub pts_score: String,
    pub multiplier: f64,
    pub total: String,
}

pub async fn get_one(state: web::Data<AppState>, path: web::Path<AddrPath>) -> Result<HttpResponse> {
    let addr = path.address.clone();
    let pool = &state.db_pool;

    let sql = r#"
        WITH agg AS (
            SELECT
                u.id,
                u.address,
                u.username,
                COALESCE(u.total_pnl, 0)::NUMERIC AS dollar_score,
                0::NUMERIC AS ref_score,
                COALESCE(cnt.cnt, 0)::NUMERIC AS pts_score,
                1.0::DOUBLE PRECISION AS multiplier
            FROM users u
            LEFT JOIN (
                SELECT user_id, COUNT(*) AS cnt FROM orders GROUP BY user_id
            ) cnt ON cnt.user_id = u.id
        ), tot AS (
            SELECT *, (dollar_score + ref_score + pts_score) * multiplier AS total FROM agg
        ), ranked AS (
            SELECT ROW_NUMBER() OVER (ORDER BY total DESC) AS rank, address, username, dollar_score, ref_score, pts_score, multiplier, total
            FROM tot
        )
        SELECT rank,
               address,
               username,
               dollar_score::TEXT AS dollar_score,
               ref_score::TEXT AS ref_score,
               pts_score::TEXT AS pts_score,
               multiplier::DOUBLE PRECISION AS multiplier,
               total::TEXT AS total
        FROM ranked
        WHERE address = $1
        LIMIT 1
    "#;

    let row = sqlx::query(sql)
        .bind(&addr)
        .fetch_optional(pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    if let Some(r) = row {
        let item = LeaderboardRow {
            rank: r.try_get("rank").unwrap_or(0),
            address: r.try_get("address").unwrap_or_else(|_| "".into()),
            username: r.try_get::<Option<String>, _>("username").ok().flatten(),
            dollar_score: r.try_get("dollar_score").unwrap_or_else(|_| "0".into()),
            ref_score: r.try_get("ref_score").unwrap_or_else(|_| "0".into()),
            pts_score: r.try_get("pts_score").unwrap_or_else(|_| "0".into()),
            multiplier: r.try_get("multiplier").unwrap_or(1.0),
            total: r.try_get("total").unwrap_or_else(|_| "0".into()),
        };
        Ok(HttpResponse::Ok().json(ApiResponse::success(item)))
    } else {
        Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("NOT_FOUND", "leaderboard row not found")))
    }
}

pub async fn alias_list(req: HttpRequest) -> Result<HttpResponse> {
    let qs = req.query_string();
    let loc = if qs.is_empty() { "/api/v1/leaderboard".to_string() } else { format!("/api/v1/leaderboard?{}", qs) };
    Ok(HttpResponse::TemporaryRedirect().append_header(("Location", loc)).finish())
}

pub async fn alias_one(path: web::Path<AddrPath>, _req: HttpRequest) -> Result<HttpResponse> {
    let addr = path.address.clone();
    let loc = format!("/api/v1/leaderboard/{}", addr);
    Ok(HttpResponse::TemporaryRedirect().append_header(("Location", loc)).finish())
}