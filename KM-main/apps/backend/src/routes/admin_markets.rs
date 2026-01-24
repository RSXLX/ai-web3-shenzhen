#![allow(warnings)]
use actix_web::{web, HttpResponse, Result, HttpRequest};
use serde::Deserialize;
use sqlx::Row;

use crate::state::AppState;
use crate::utils::response::ApiResponse;
use bigdecimal::ToPrimitive;
use crate::onchain::eth::{EthConfig, EthSettlementService, SettlementResult, MarketStatus, parse_evm_address};
use ethers::types::U256;

#[derive(Deserialize)]
pub struct AdminMarketsQuery {
    pub page: Option<i64>,
    pub limit: Option<i64>,
    pub status: Option<String>,
    pub league: Option<String>,
    pub q: Option<String>,
}

pub async fn list_markets(req: HttpRequest, state: web::Data<AppState>, query: web::Query<AdminMarketsQuery>) -> Result<HttpResponse> {
    // auth guard
    let _actor = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let page = query.page.unwrap_or(1).max(1);
    let limit = query.limit.unwrap_or(20).clamp(1, 100);
    let offset = (page - 1) * limit;

    let mut count_sql = String::from("SELECT COUNT(*) AS total FROM markets");
    let mut idx = 1;
    let mut has_where = false;
    if let Some(status) = &query.status {
        if !has_where { count_sql.push_str(" WHERE "); has_where = true; } else { count_sql.push_str(" AND "); }
        count_sql.push_str(&format!("status = ${}", idx));
        idx += 1;
    }
    if let Some(league) = &query.league {
        if !has_where { count_sql.push_str(" WHERE "); has_where = true; } else { count_sql.push_str(" AND "); }
        count_sql.push_str(&format!("league = ${}", idx));
        idx += 1;
    }
    if let Some(_q) = &query.q {
        if !has_where { count_sql.push_str(" WHERE "); has_where = true; } else { count_sql.push_str(" AND "); }
        count_sql.push_str(&format!("(title ILIKE ${} OR option_a ILIKE ${} OR option_b ILIKE ${})", idx, idx + 1, idx + 2));
        idx += 3;
    }
    let mut qc = sqlx::query(&count_sql);
    if let Some(status) = &query.status { qc = qc.bind(status); }
    if let Some(league) = &query.league { qc = qc.bind(league); }
    if let Some(q) = &query.q { let pat = format!("%{}%", q); qc = qc.bind(pat.clone()).bind(pat.clone()).bind(pat); }
    let row = qc.fetch_one(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let total: i64 = row.try_get("total").unwrap_or(0);

    let mut data_sql = String::from(
        "SELECT id, market_id, title, description, option_a, option_b, home_name, away_name, league, start_time, end_time, status, winning_option, odds_home_bps, odds_away_bps, total_bets, total_volume, market_address FROM markets"
    );
    let mut idx2 = 1;
    let mut has_where2 = false;
    if let Some(status) = &query.status {
        if !has_where2 { data_sql.push_str(" WHERE "); has_where2 = true; } else { data_sql.push_str(" AND "); }
        data_sql.push_str(&format!("status = ${}", idx2));
        idx2 += 1;
    }
    if let Some(league) = &query.league {
        if !has_where2 { data_sql.push_str(" WHERE "); has_where2 = true; } else { data_sql.push_str(" AND "); }
        data_sql.push_str(&format!("league = ${}", idx2));
        idx2 += 1;
    }
    if let Some(_q) = &query.q {
        if !has_where2 { data_sql.push_str(" WHERE "); has_where2 = true; } else { data_sql.push_str(" AND "); }
        data_sql.push_str(&format!("(title ILIKE ${} OR option_a ILIKE ${} OR option_b ILIKE ${})", idx2, idx2 + 1, idx2 + 2));
        idx2 += 3;
    }
    data_sql.push_str(&format!(" ORDER BY start_time DESC LIMIT ${} OFFSET ${}", idx2, idx2 + 1));
    let mut qd = sqlx::query(&data_sql);
    if let Some(status) = &query.status { qd = qd.bind(status); }
    if let Some(league) = &query.league { qd = qd.bind(league); }
    if let Some(q) = &query.q { let pat = format!("%{}%", q); qd = qd.bind(pat.clone()).bind(pat.clone()).bind(pat); }
    qd = qd.bind(limit).bind(offset);
    let rows = qd.fetch_all(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let items: Vec<serde_json::Value> = rows.into_iter().map(|row| {
        serde_json::json!({
            "id": row.try_get::<i64, _>("id").unwrap_or_default(),
            "market_id": row.try_get::<i64, _>("market_id").unwrap_or_default(),
            "title": row.try_get::<String, _>("title").unwrap_or_default(),
            "description": row.try_get::<Option<String>, _>("description").ok().flatten(),
            "option_a": row.try_get::<String, _>("option_a").unwrap_or_default(),
            "option_b": row.try_get::<String, _>("option_b").unwrap_or_default(),
            "home_name": row.try_get::<String, _>("home_name").unwrap_or_default(),
            "away_name": row.try_get::<String, _>("away_name").unwrap_or_default(),
            "league": row.try_get::<Option<String>, _>("league").ok().flatten(),
            "start_time": row.try_get::<chrono::DateTime<chrono::Utc>, _>("start_time").ok(),
            "end_time": row.try_get::<chrono::DateTime<chrono::Utc>, _>("end_time").ok(),
            "status": row.try_get::<String, _>("status").unwrap_or_default(),
            "winning_option": row.try_get::<Option<i16>, _>("winning_option").ok().flatten(),
            "odds_home_bps": row.try_get::<Option<i32>, _>("odds_home_bps").ok().flatten(),
            "odds_away_bps": row.try_get::<Option<i32>, _>("odds_away_bps").ok().flatten(),
            "onchain_market_id": row.try_get::<i64, _>("market_id").ok().map(|v| v.to_string()),
            "market_address": row.try_get::<Option<String>, _>("market_address").ok().flatten(),
            "total_bets": row.try_get::<Option<i32>, _>("total_bets").ok().flatten(),
            "total_volume": row.try_get::<Option<bigdecimal::BigDecimal>, _>("total_volume").ok().flatten(),
        })
    }).collect();

    let body = serde_json::json!({
        "items": items,
        "pagination": { "page": page, "limit": limit, "total": total, "totalPages": ((total + limit - 1) / limit) }
    });
    Ok(HttpResponse::Ok().json(ApiResponse::success(body)))
}

#[derive(Deserialize)]
pub struct CreateAdminMarket {
    pub market_id: i64,
    pub title: String,
    pub description: Option<String>,
    pub option_a: String,
    pub option_b: String,
    pub start_time: chrono::DateTime<chrono::Utc>,
    pub end_time: chrono::DateTime<chrono::Utc>,
    pub status: String,
    pub odds_home_bps: Option<i32>,
    pub odds_away_bps: Option<i32>,
    pub home_code: Option<i32>,
    pub away_code: Option<i32>,
    pub home_name: Option<String>,
    pub away_name: Option<String>,
    pub api_match_id: Option<i64>,
}

pub async fn create_market(req: HttpRequest, state: web::Data<AppState>, payload: web::Json<CreateAdminMarket>) -> Result<HttpResponse> {
    let actor_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let p = payload.into_inner();
    if p.end_time <= p.start_time { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("invalid_time", "end_time must be after start_time"))); }
    if !["pending","active","settled","cancelled"].contains(&p.status.as_str()) {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("invalid_status", "status must be one of pending/active/settled/cancelled")));
    }

    // auto-complete from nba_teams when possible
    let mut home_code = p.home_code;
    let mut away_code = p.away_code;
    let mut home_name = p.home_name.clone();
    let mut away_name = p.away_name.clone();
    if home_code.is_none() || home_name.as_ref().map(|s| s.is_empty()).unwrap_or(true) {
        let abbr = home_name.as_ref().map(|s| s.trim().to_uppercase()).unwrap_or_default();
        let like = home_name.as_ref().map(|s| format!("%{}%", s.trim())).unwrap_or("%".to_string());
        if let Ok(row) = sqlx::query("SELECT team_id, full_name FROM nba_teams WHERE abbreviation = $1 OR full_name ILIKE $2 LIMIT 1")
            .bind(abbr)
            .bind(like)
            .fetch_optional(&state.db_pool).await {
            if let Some(r) = row {
                home_code = Some(r.try_get::<i32,_>("team_id").unwrap_or(0));
                home_name = Some(r.try_get::<String,_>("full_name").unwrap_or_else(|_| home_name.clone().unwrap_or_else(|| "Home".to_string())));
            }
        }
    }
    if away_code.is_none() || away_name.as_ref().map(|s| s.is_empty()).unwrap_or(true) {
        let abbr = away_name.as_ref().map(|s| s.trim().to_uppercase()).unwrap_or_default();
        let like = away_name.as_ref().map(|s| format!("%{}%", s.trim())).unwrap_or("%".to_string());
        if let Ok(row) = sqlx::query("SELECT team_id, full_name FROM nba_teams WHERE abbreviation = $1 OR full_name ILIKE $2 LIMIT 1")
            .bind(abbr)
            .bind(like)
            .fetch_optional(&state.db_pool).await {
            if let Some(r) = row {
                away_code = Some(r.try_get::<i32,_>("team_id").unwrap_or(0));
                away_name = Some(r.try_get::<String,_>("full_name").unwrap_or_else(|_| away_name.clone().unwrap_or_else(|| "Away".to_string())));
            }
        }
    }
    let rec = sqlx::query(
        r#"INSERT INTO markets (market_id, title, description, option_a, option_b, start_time, end_time, status, odds_home_bps, odds_away_bps, home_code, away_code, home_name, away_name, market_address, api_match_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
           RETURNING id"#
    )
        .bind(p.market_id)
        .bind(&p.title)
        .bind(&p.description)
        .bind(&p.option_a)
        .bind(&p.option_b)
        .bind(p.start_time)
        .bind(p.end_time)
        .bind(&p.status)
        .bind(p.odds_home_bps)
        .bind(p.odds_away_bps)
        .bind(home_code)
        .bind(away_code)
        .bind(home_name)
        .bind(away_name)
        .bind(format!("market_{}", p.market_id))
        .bind(p.api_match_id)
        .fetch_one(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let id: i64 = rec.try_get("id").unwrap_or_default();

    // Audit
    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4, $5)")
        .bind(actor_id)
        .bind("admin.market_create")
        .bind("markets")
        .bind(id)
        .bind(serde_json::json!({"market_id": p.market_id, "title": p.title}))
        .execute(&state.db_pool)
        .await;

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"id": id}))))
}

#[derive(Deserialize)]
pub struct UpdateAdminMarket {
    pub title: Option<String>,
    pub description: Option<String>,
    pub option_a: Option<String>,
    pub option_b: Option<String>,
    pub start_time: Option<chrono::DateTime<chrono::Utc>>,
    pub end_time: Option<chrono::DateTime<chrono::Utc>>,
    pub status: Option<String>,
    pub odds_home_bps: Option<i32>,
    pub odds_away_bps: Option<i32>,
    pub home_code: Option<i32>,
    pub away_code: Option<i32>,
    pub home_name: Option<String>,
    pub away_name: Option<String>,
}

pub async fn update_market(req: HttpRequest, state: web::Data<AppState>, path: web::Path<i64>, payload: web::Json<UpdateAdminMarket>) -> Result<HttpResponse> {
    let actor_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let id = path.into_inner();
    let p = payload.into_inner();
    let mut sets: Vec<String> = Vec::new();
    let mut binds: Vec<serde_json::Value> = Vec::new();

    macro_rules! push_set { ($field:expr, $val:expr) => {{ sets.push(format!("{} = ${}", $field, sets.len() + 1)); binds.push(serde_json::json!($val)); }} }

    if let Some(v) = p.title { push_set!("title", v); }
    if let Some(v) = p.description { push_set!("description", v); }
    if let Some(v) = p.option_a { push_set!("option_a", v); }
    if let Some(v) = p.option_b { push_set!("option_b", v); }
    if let Some(v) = p.start_time { push_set!("start_time", v); }
    if let Some(v) = p.end_time { push_set!("end_time", v); }
    if let Some(v) = p.status { push_set!("status", v); }
    if let Some(v) = p.odds_home_bps { push_set!("odds_home_bps", v); }
    if let Some(v) = p.odds_away_bps { push_set!("odds_away_bps", v); }
    let mut home_code = p.home_code;
    let mut away_code = p.away_code;
    let mut home_name = p.home_name.clone();
    let mut away_name = p.away_name.clone();
    if home_code.is_none() && home_name.is_some() {
        let abbr = home_name.as_ref().map(|s| s.trim().to_uppercase()).unwrap_or_default();
        let like = home_name.as_ref().map(|s| format!("%{}%", s.trim())).unwrap_or("%".to_string());
        if let Ok(row) = sqlx::query("SELECT team_id, full_name FROM nba_teams WHERE abbreviation = $1 OR full_name ILIKE $2 LIMIT 1")
            .bind(abbr)
            .bind(like)
            .fetch_optional(&state.db_pool).await {
            if let Some(r) = row {
                home_code = Some(r.try_get::<i32,_>("team_id").unwrap_or(0));
                home_name = Some(r.try_get::<String,_>("full_name").unwrap_or_else(|_| home_name.clone().unwrap_or_else(|| "Home".to_string())));
            }
        }
    }
    if away_code.is_none() && away_name.is_some() {
        let abbr = away_name.as_ref().map(|s| s.trim().to_uppercase()).unwrap_or_default();
        let like = away_name.as_ref().map(|s| format!("%{}%", s.trim())).unwrap_or("%".to_string());
        if let Ok(row) = sqlx::query("SELECT team_id, full_name FROM nba_teams WHERE abbreviation = $1 OR full_name ILIKE $2 LIMIT 1")
            .bind(abbr)
            .bind(like)
            .fetch_optional(&state.db_pool).await {
            if let Some(r) = row {
                away_code = Some(r.try_get::<i32,_>("team_id").unwrap_or(0));
                away_name = Some(r.try_get::<String,_>("full_name").unwrap_or_else(|_| away_name.clone().unwrap_or_else(|| "Away".to_string())));
            }
        }
    }
    if let Some(v) = home_code { push_set!("home_code", v); }
    if let Some(v) = away_code { push_set!("away_code", v); }
    if let Some(v) = home_name { push_set!("home_name", v); }
    if let Some(v) = away_name { push_set!("away_name", v); }

    if sets.is_empty() { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("no_fields", "no fields to update"))); }
    let mut sql = format!("UPDATE markets SET {} WHERE id = ${} RETURNING id", sets.join(", "), sets.len() + 1);
    let mut q = sqlx::query(&sql);
    for v in binds {
        q = match v {
            serde_json::Value::String(s) => q.bind(s),
            serde_json::Value::Number(n) => {
                if let Some(i) = n.as_i64() { q.bind(i) } else if let Some(f) = n.as_f64() { q.bind(f) } else { q.bind(n.to_string()) }
            },
            serde_json::Value::Bool(b) => q.bind(b),
            _ => {
                // Attempt common types
                if let Some(dt) = v.as_str() { q.bind(dt.to_string()) } else { q.bind(serde_json::to_string(&v).unwrap_or_default()) }
            }
        };
    }
    q = q.bind(id);
    let rec = q.fetch_one(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let rid: i64 = rec.try_get("id").unwrap_or(id);

    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id) VALUES ($1, $2, $3, $4)")
        .bind(actor_id)
        .bind("admin.market_update")
        .bind("markets")
        .bind(rid)
        .execute(&state.db_pool)
        .await;

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"id": rid}))))
}

pub async fn deactivate_market(req: HttpRequest, state: web::Data<AppState>, path: web::Path<i64>) -> Result<HttpResponse> {
    let actor_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let id = path.into_inner();
    let rec = sqlx::query("UPDATE markets SET status = 'cancelled' WHERE id = $1 RETURNING id")
        .bind(id)
        .fetch_one(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let rid: i64 = rec.try_get("id").unwrap_or(id);
    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id) VALUES ($1, $2, $3, $4)")
        .bind(actor_id)
        .bind("admin.market_deactivate")
        .bind("markets")
        .bind(rid)
        .execute(&state.db_pool)
        .await;
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"id": rid, "status": "cancelled"}))))
}

#[derive(Deserialize)]
pub struct SettleAdminMarket { pub winning_option: i16, pub resolved_at: Option<chrono::DateTime<chrono::Utc>> }

pub async fn settle_market(req: HttpRequest, state: web::Data<AppState>, path: web::Path<i64>, payload: web::Json<SettleAdminMarket>) -> Result<HttpResponse> {
    let actor_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let id = path.into_inner();
    let p = payload.into_inner();
    let resolved_at = p.resolved_at.unwrap_or_else(|| chrono::Utc::now());
    tracing::info!(target: "kmarket_backend", "[settle_market] start id={} actor_id={} winning_option={} resolved_at={}", id, actor_id, p.winning_option, resolved_at);
    let mut tx = state.db_pool.begin().await.map_err(|e| { tracing::error!(target: "kmarket_backend", "[结算市场] 开启事务失败: {:?}", e); actix_web::error::ErrorInternalServerError(e) })?;
    
    // 重入检查：验证市场是否已结算
    let market_check = sqlx::query("SELECT status FROM markets WHERE id = $1 FOR UPDATE")
        .bind(id)
        .fetch_optional(&mut *tx)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    if let Some(row) = market_check {
        let current_status: String = row.try_get("status").unwrap_or_default();
        if current_status == "settled" {
            tracing::warn!(target: "kmarket_backend", "[settle_market] Market {} already settled, skipping", id);
            tx.rollback().await.ok();
            return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error(
                "MARKET_ALREADY_SETTLED", "This market has already been settled"
            )));
        }
    } else {
        tx.rollback().await.ok();
        return Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error(
            "MARKET_NOT_FOUND", "Market not found"
        )));
    }
    
    // 保障措施：确保 live_odds 有值，如果为空则使用初始赔率
    tracing::info!(target: "kmarket_backend", "[settle_market] ensuring live_odds snapshot for market id={}", id);
    let _ = sqlx::query(
        r#"UPDATE markets 
           SET live_odds_home_bps = COALESCE(live_odds_home_bps, odds_home_bps),
               live_odds_away_bps = COALESCE(live_odds_away_bps, odds_away_bps),
               live_odds_updated_at = COALESCE(live_odds_updated_at, NOW())
           WHERE id = $1 
             AND (live_odds_home_bps IS NULL OR live_odds_home_bps = 0)"#
    )
    .bind(id)
    .execute(&mut *tx)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    tracing::info!(target: "kmarket_backend", "[settle_market] update market status id={}", id);
    let _ = sqlx::query("UPDATE markets SET status = 'settled', winning_option = $1, resolved_at = $2 WHERE id = $3")
        .bind(p.winning_option)
        .bind(resolved_at)
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    // 读取市场赔率（用于结算）
    tracing::info!(target: "kmarket_backend", "[settle_market] fetching market odds for settlement id={}", id);
    let market_odds = sqlx::query(
        "SELECT live_odds_home_bps, live_odds_away_bps, odds_home_bps, odds_away_bps FROM markets WHERE id = $1"
    )
    .bind(id)
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    let live_home_bps: i32 = market_odds.try_get("live_odds_home_bps").unwrap_or(0);
    let live_away_bps: i32 = market_odds.try_get("live_odds_away_bps").unwrap_or(0);
    let odds_home_bps: i32 = market_odds.try_get("odds_home_bps").unwrap_or(20000);
    let odds_away_bps: i32 = market_odds.try_get("odds_away_bps").unwrap_or(20000);
    
    tracing::info!(
        target: "kmarket_backend", 
        "[settle_market] market odds: live_home_bps={}, live_away_bps={}, fallback_home_bps={}, fallback_away_bps={}",
        live_home_bps, live_away_bps, odds_home_bps, odds_away_bps
    );

    // 注意: orders.market_id 存储的是 markets.id (DB ID)，不是 markets.market_id (业务ID)
    // 所以这里直接用 id 查询订单
    tracing::info!(target: "kmarket_backend", "[结算市场] 加载待结算订单 db_id={}", id);
    let ords = sqlx::query("SELECT id, user_id, amount, odds, option FROM orders WHERE market_id = $1 AND status = 'placed'")
        .bind(id)
        .fetch_all(&mut *tx)
        .await
        .map_err(|e| { tracing::error!(target: "kmarket_backend", "[结算市场] 读取订单失败: {:?}", e); actix_web::error::ErrorInternalServerError(e) })?;
    tracing::info!(target: "kmarket_backend", "[settle_market] fetched {} placed orders", ords.len());
    let mut settled_count: i64 = 0;
    let mut total_pnl: f64 = 0.0;
    for r in ords {
        let oid: i64 = r.try_get("id").unwrap_or_default();
        let uid: i64 = r.try_get("user_id").unwrap_or_default();
        let amount_dec: bigdecimal::BigDecimal = r.try_get("amount").unwrap_or_else(|_| bigdecimal::BigDecimal::from(0));
        let amount = amount_dec.to_f64().unwrap_or(0.0);
        let odds_dec: bigdecimal::BigDecimal = r.try_get("odds").unwrap_or_else(|_| bigdecimal::BigDecimal::from(1));
        let buy_odds = odds_dec.to_f64().unwrap_or(1.0);  // 用户买入时的赔率
        let option: i16 = r.try_get("option").unwrap_or(0);
        
        // 根据 option 获取结束赔率（live_odds 或回退到初始赔率）
        let (close_odds, odds_source) = match option {
            1 => {
                if live_home_bps > 0 {
                    (live_home_bps as f64 / 10000.0, "live")
                } else {
                    (odds_home_bps as f64 / 10000.0, "fallback_initial")
                }
            },
            2 => {
                if live_away_bps > 0 {
                    (live_away_bps as f64 / 10000.0, "live")
                } else {
                    (odds_away_bps as f64 / 10000.0, "fallback_initial")
                }
            },
            _ => (buy_odds, "default_buy_odds")  // 默认使用买入赔率
        };
        
        // winning_option: 0 = 主队赢, 1 = 客队赢
        // order.option: 1 = 主队, 2 = 客队
        let is_draw = !(p.winning_option == 0 || p.winning_option == 1);
        // 映射转换: winning_option=0 对应 option=1, winning_option=1 对应 option=2
        let is_win = !is_draw && ((p.winning_option == 0 && option == 1) || (p.winning_option == 1 && option == 2));
        
        // 新结算逻辑：基于赔率差价计算
        let (close_price, close_pnl) = if is_draw {
            // 平局：返还本金
            (amount, 0.0)
        } else if is_win {
            // 胜利：基于赔率差价计算收益
            let odds_diff = close_odds - buy_odds;
            let pnl = amount * odds_diff;
            (amount + pnl, pnl)
        } else {
            // 失败：全损
            (0.0, -amount)
        };
        
        tracing::info!(
            target: "settlement",
            "[settle_market] order id={} user_id={} option={} is_draw={} is_win={} buy_odds={:.4} close_odds={:.4} (source: {}) odds_diff={:.4} close_price={:.2} close_pnl={:.2}",
            oid, uid, option, is_draw, is_win, buy_odds, close_odds, odds_source, close_odds - buy_odds, close_price, close_pnl
        );
        let _ = sqlx::query("UPDATE orders SET status = 'settled', closed_at = $1, close_price = $2, close_pnl = $3 WHERE id = $4")
            .bind(resolved_at)
            .bind(close_price)
            .bind(close_pnl)
            .bind(oid)
            .execute(&mut *tx)
            .await
            .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        let _ = sqlx::query("UPDATE users SET total_pnl = COALESCE(total_pnl, 0) + $1 WHERE id = $2")
            .bind(close_pnl)
            .bind(uid)
            .execute(&mut *tx)
            .await
            .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        // 返还结算金额到用户余额（胜利返还 amount*odds，平局返还 amount，失败返还 0）
        // close_price 已经包含了正确的返还金额
        if close_price > 0.0 {
            let refund_wei = format!("{:.0}", close_price * 1e18);
            let _ = sqlx::query("UPDATE users SET kmark_balance = COALESCE(kmark_balance, 0) + $1::NUMERIC WHERE id = $2")
                .bind(&refund_wei)
                .bind(uid)
                .execute(&mut *tx)
                .await
                .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
            tracing::info!(target: "kmarket_backend", "[settle_market] Refunded {} KMARK to user {}", close_price, uid);
        }
        let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4, $5)")
            .bind(actor_id)
            .bind("admin.order_settle_batch")
            .bind("orders")
            .bind(oid)
            .bind(serde_json::json!({"close_price": close_price, "close_pnl": close_pnl, "winning_option": p.winning_option, "option": option }))
            .execute(&mut *tx)
            .await;
        settled_count += 1;
        total_pnl += close_pnl;
    }

    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4, $5)")
        .bind(actor_id)
        .bind("admin.market_settle")
        .bind("markets")
        .bind(id)
        .bind(serde_json::json!({"settled_count": settled_count, "total_pnl": total_pnl}))
        .execute(&mut *tx)
        .await;

    tracing::info!(target: "kmarket_backend", "[settle_market] commit tx settled_count={} total_pnl={}", settled_count, total_pnl);
    tx.commit().await.map_err(|e| { tracing::error!(target: "kmarket_backend", "[结算市场] 提交事务失败: {:?}", e); actix_web::error::ErrorInternalServerError(e) })?;

    let onchain_enabled = std::env::var("ONCHAIN_ETH_ENABLED").ok().map(|v| v == "true").unwrap_or(false);
    tracing::info!(target: "kmarket_backend", "[settle_market] onchain_enabled={}", onchain_enabled);
    if onchain_enabled {
        let row2 = sqlx::query("SELECT market_id, market_address FROM markets WHERE id = $1")
            .bind(id)
            .fetch_optional(&state.db_pool)
            .await
            .ok()
            .flatten();
        if let Some(r) = row2 {
            let mut mid: i64 = r.try_get("market_id").unwrap_or(0);
            let addr_opt: Option<String> = r.try_get::<Option<String>, _>("market_address").ok().flatten();
            if let Some(addr) = addr_opt {
                if let Some(_evm) = parse_evm_address(&addr) {
                    let cfg = match EthConfig::from_env_for(&addr) { Ok(c) => c, Err(e) => {
                        tracing::error!(target: "kmarket_backend", "[settle_market] onchain cfg error: {:?}", e);
                        return Ok(HttpResponse::InternalServerError().json(ApiResponse::<()>::error("onchain_config_error", &e.to_string())));
                    }};
                    let svc = match EthSettlementService::new(cfg.clone()).await { Ok(s) => s, Err(e) => {
                        tracing::error!(target: "kmarket_backend", "[settle_market] onchain service error: {:?}", e);
                        return Ok(HttpResponse::InternalServerError().json(ApiResponse::<()>::error("onchain_service_error", &e.to_string())));
                    }};
                    if mid <= 0 {
                        tracing::warn!(target: "kmarket_backend", "[settle_market] missing onchain market_id for local_id={} addr={}", id, addr);
                        let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1,$2,$3,$4,$5)")
                            .bind(actor_id)
                            .bind("admin.onchain_settle_missing_market_id")
                            .bind("markets")
                            .bind(id)
                            .bind(serde_json::json!({"addr": addr}))
                            .execute(&state.db_pool).await;
                        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("onchain_missing_market_id", "market_id not bound to contract")));
                    }
                    tracing::info!(target: "kmarket_backend", "[settle_market] onchain target market_id={} contract_address={}", mid, addr);
                    let mut validated = svc.validate_settlement(U256::from(mid as u64)).await.is_ok();
                    if !validated {
                        if let Ok(mi) = svc.get_market(U256::from(mid as u64)).await {
                            let now_secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs();
                            tracing::info!(target: "kmarket_backend", "[settle_market] onchain market info status={} end_time={} now={} mid={}", mi.status, mi.end_time, now_secs, mid);
                            if mi.status != 1 && mi.end_time.as_u64() <= now_secs {
                                if let Ok(_rc) = svc.update_market_status(U256::from(mid as u64), MarketStatus::Active, cfg.gas_limit, cfg.max_gas_price).await {
                                    validated = svc.validate_settlement(U256::from(mid as u64)).await.is_ok();
                                }
                            }
                        }
                        if let Ok(row_fix) = sqlx::query("SELECT payload_json FROM audit_logs WHERE resource = 'markets' AND resource_id = $1 AND action IN ($2,$3) ORDER BY id DESC LIMIT 1")
                            .bind(id)
                            .bind("admin.create_nba_market_and_bind_onchain")
                            .bind("admin.market_bind_onchain")
                            .fetch_optional(&state.db_pool)
                            .await
                        {
                            if let Some(rfix) = row_fix {
                                let pj: serde_json::Value = rfix.try_get("payload_json").unwrap_or(serde_json::json!({}));
                                if let Some(new_mid) = pj.get("onchain_market_id").and_then(|v| v.as_i64()) {
                                    let _ = sqlx::query("UPDATE markets SET market_id = $1 WHERE id = $2")
                                        .bind(new_mid)
                                        .bind(id)
                                        .execute(&state.db_pool)
                                        .await;
                                    if svc.validate_settlement(U256::from(new_mid as u64)).await.is_ok() {
                                        mid = new_mid;
                                        validated = true;
                                    }
                                }
                            }
                        }
                        if !validated {
                            tracing::warn!(target: "kmarket_backend", "[settle_market] skip pre-validation, attempting onchain settle mid={} addr={}", mid, addr);
                            let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1,$2,$3,$4,$5)")
                                .bind(actor_id)
                                .bind("admin.onchain_settle_skip_validation")
                                .bind("markets")
                                .bind(id)
                                .bind(serde_json::json!({"market_id": mid, "addr": addr}))
                                .execute(&state.db_pool).await;
                        }
                    }
                    let res_code = match p.winning_option { 0 => SettlementResult::OptionA, 1 => SettlementResult::OptionB, _ => SettlementResult::Draw };
                    match svc.settle(U256::from(mid as u64), res_code, cfg.gas_limit, cfg.max_gas_price).await {
                        Ok(rc) => {
                            tracing::info!(target: "kmarket_backend", "[settle_market] onchain settled tx={:?} block={:?} gas_used={:?}", rc.transaction_hash, rc.block_number, rc.gas_used);
                            let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1,$2,$3,$4,$5)")
                                .bind(actor_id)
                                .bind("admin.onchain_settle")
                                .bind("markets")
                                .bind(id)
                                .bind(serde_json::json!({"tx_hash": rc.transaction_hash, "block": rc.block_number, "gas_used": rc.gas_used}))
                                .execute(&state.db_pool).await;
                            return Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"id": id, "status": "settled", "settled_orders": settled_count, "total_pnl": total_pnl, "tx_hash": rc.transaction_hash, "block": rc.block_number, "gas_used": rc.gas_used}))))
                        }
                        Err(e) => {
                            tracing::error!(target: "kmarket_backend", "[settle_market] onchain settle error: {:?}", e);
                            let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1,$2,$3,$4,$5)")
                                .bind(actor_id)
                                .bind("admin.onchain_settle_failed")
                                .bind("markets")
                                .bind(id)
                                .bind(serde_json::json!({"error": e.to_string()}))
                                .execute(&state.db_pool).await;
                            return Ok(HttpResponse::InternalServerError().json(ApiResponse::<()>::error("onchain_failed", &e.to_string())));
                        }
                    }
                }
            }
        }
    }
    tracing::info!(target: "kmarket_backend", "[结算市场] 完成 id={} 订单数={} 总盈亏={}", id, settled_count, total_pnl);
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"id": id, "status": "settled", "settled_orders": settled_count, "total_pnl": total_pnl}))))
}

#[derive(Deserialize)]
pub struct SettleAndOrdersPayload { pub winning_option: Option<i16>, pub resolved_at: Option<chrono::DateTime<chrono::Utc>> }

pub async fn settle_market_and_orders(req: HttpRequest, state: web::Data<AppState>, path: web::Path<i64>, payload: web::Json<SettleAndOrdersPayload>) -> Result<HttpResponse> {
    let actor_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let id = path.into_inner();
    let p = payload.into_inner();
    let mut tx = state.db_pool.begin().await.map_err(|e| { tracing::error!(target: "kmarket_backend", "[结算+订单] 开启事务失败: {:?}", e); actix_web::error::ErrorInternalServerError(e) })?;
    
    // 重入检查：验证市场是否已结算
    let market_row = sqlx::query("SELECT status, winning_option FROM markets WHERE id = $1 FOR UPDATE")
        .bind(id)
        .fetch_optional(&mut *tx)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    let mut winning: Option<i16> = None;
    if let Some(row) = market_row {
        let current_status: String = row.try_get("status").unwrap_or_default();
        if current_status == "settled" {
            tracing::warn!(target: "kmarket_backend", "[结算+订单] Market {} already settled, skipping", id);
            tx.rollback().await.ok();
            return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error(
                "MARKET_ALREADY_SETTLED", "This market has already been settled"
            )));
        }
        winning = row.try_get::<Option<i16>, _>("winning_option").ok().flatten();
    } else {
        tx.rollback().await.ok();
        return Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error(
            "MARKET_NOT_FOUND", "Market not found"
        )));
    }
    
    if winning.is_none() { winning = p.winning_option; }
    let resolved_at = p.resolved_at.unwrap_or_else(|| chrono::Utc::now());
    
    // 保障措施：确保 live_odds 有值
    tracing::info!(target: "kmarket_backend", "[settle_market_and_orders] ensuring live_odds snapshot for market id={}", id);
    let _ = sqlx::query(
        r#"UPDATE markets 
           SET live_odds_home_bps = COALESCE(live_odds_home_bps, odds_home_bps),
               live_odds_away_bps = COALESCE(live_odds_away_bps, odds_away_bps),
               live_odds_updated_at = COALESCE(live_odds_updated_at, NOW())
           WHERE id = $1 
             AND (live_odds_home_bps IS NULL OR live_odds_home_bps = 0)"#
    )
    .bind(id)
    .execute(&mut *tx)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    let _ = sqlx::query("UPDATE markets SET status = 'settled', winning_option = $1, resolved_at = $2 WHERE id = $3")
        .bind(winning.unwrap_or(1))
        .bind(resolved_at)
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(|e| { tracing::error!(target: "kmarket_backend", "[结算+订单] 更新市场失败: {:?}", e); actix_web::error::ErrorInternalServerError(e) })?;
    
    // 读取市场赔率
    let market_odds = sqlx::query(
        "SELECT live_odds_home_bps, live_odds_away_bps, odds_home_bps, odds_away_bps FROM markets WHERE id = $1"
    )
    .bind(id)
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    let live_home_bps: i32 = market_odds.try_get("live_odds_home_bps").unwrap_or(0);
    let live_away_bps: i32 = market_odds.try_get("live_odds_away_bps").unwrap_or(0);
    let odds_home_bps: i32 = market_odds.try_get("odds_home_bps").unwrap_or(20000);
    let odds_away_bps: i32 = market_odds.try_get("odds_away_bps").unwrap_or(20000);;
    
    // 注意: orders.market_id 存储的是 markets.id (DB ID)，不是 markets.market_id (业务ID)
    // 所以这里直接用 id 查询订单
    tracing::info!(target: "kmarket_backend", "[结算+订单] 加载待结算订单 db_id={}", id);
    let ords = sqlx::query("SELECT id, user_id, amount, odds, option FROM orders WHERE market_id = $1 AND status = 'placed'")
        .bind(id)
        .fetch_all(&mut *tx)
        .await
        .map_err(|e| { tracing::error!(target: "kmarket_backend", "[结算+订单] 读取订单失败: {:?}", e); actix_web::error::ErrorInternalServerError(e) })?;
    let mut settled_count: i64 = 0;
    let mut total_pnl: f64 = 0.0;
    for r in ords {
        let oid: i64 = r.try_get("id").unwrap_or_default();
        let uid: i64 = r.try_get("user_id").unwrap_or_default();
        let amount_dec: bigdecimal::BigDecimal = r.try_get("amount").unwrap_or_else(|_| bigdecimal::BigDecimal::from(0));
        let amount = amount_dec.to_f64().unwrap_or(0.0);
        let odds_dec: bigdecimal::BigDecimal = r.try_get("odds").unwrap_or_else(|_| bigdecimal::BigDecimal::from(1));
        let buy_odds = odds_dec.to_f64().unwrap_or(1.0);
        let option: i16 = r.try_get("option").unwrap_or(0);
        
        // 根据 option 获取结束赔率
        let (close_odds, odds_source) = match option {
            1 => {
                if live_home_bps > 0 {
                    (live_home_bps as f64 / 10000.0, "live")
                } else {
                    (odds_home_bps as f64 / 10000.0, "fallback_initial")
                }
            },
            2 => {
                if live_away_bps > 0 {
                    (live_away_bps as f64 / 10000.0, "live")
                } else {
                    (odds_away_bps as f64 / 10000.0, "fallback_initial")
                }
            },
            _ => (buy_odds, "default_buy_odds")
        };
        
        // winning_option: 0 = 主队赢, 1 = 客队赢
        // order.option: 1 = 主队, 2 = 客队
        let is_draw = winning.map(|w| !(w == 0 || w == 1)).unwrap_or(false);
        // 映射转换: winning_option=0 对应 option=1, winning_option=1 对应 option=2
        let is_win = !is_draw && winning.map(|w| (w == 0 && option == 1) || (w == 1 && option == 2)).unwrap_or(false);
        
        // 新结算逻辑：基于赔率差价
        let (close_price, close_pnl) = if is_draw {
            (amount, 0.0)
        } else if is_win {
            let odds_diff = close_odds - buy_odds;
            let pnl = amount * odds_diff;
            (amount + pnl, pnl)
        } else {
            (0.0, -amount)
        };
        
        tracing::info!(
            target: "settlement",
            "[settle_market_and_orders] order id={} buy_odds={:.4} close_odds={:.4} (source: {}) close_pnl={:.2}",
            oid, buy_odds, close_odds, odds_source, close_pnl
        );
        let _ = sqlx::query("UPDATE orders SET status = 'settled', closed_at = $1, close_price = $2, close_pnl = $3 WHERE id = $4")
            .bind(resolved_at)
            .bind(close_price)
            .bind(close_pnl)
            .bind(oid)
            .execute(&mut *tx)
            .await
            .map_err(|e| { tracing::error!(target: "kmarket_backend", "[结算+订单] 更新订单失败 oid={} err={:?}", oid, e); actix_web::error::ErrorInternalServerError(e) })?;
        let _ = sqlx::query("UPDATE users SET total_pnl = COALESCE(total_pnl, 0) + $1 WHERE id = $2")
            .bind(close_pnl)
            .bind(uid)
            .execute(&mut *tx)
            .await
            .map_err(|e| { tracing::error!(target: "kmarket_backend", "[结算+订单] 更新用户盈亏失败 uid={} err={:?}", uid, e); actix_web::error::ErrorInternalServerError(e) })?;
        // 返还结算金额到用户余额
        if close_price > 0.0 {
            let refund_wei = format!("{:.0}", close_price * 1e18);
            let _ = sqlx::query("UPDATE users SET kmark_balance = COALESCE(kmark_balance, 0) + $1::NUMERIC WHERE id = $2")
                .bind(&refund_wei)
                .bind(uid)
                .execute(&mut *tx)
                .await
                .map_err(|e| { tracing::error!(target: "kmarket_backend", "[结算+订单] 返还余额失败 uid={} err={:?}", uid, e); actix_web::error::ErrorInternalServerError(e) })?;
            tracing::info!(target: "kmarket_backend", "[结算+订单] Refunded {} KMARK to user {}", close_price, uid);
        }
        let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4, $5)")
            .bind(actor_id)
            .bind("admin.order_settle_batch")
            .bind("orders")
            .bind(oid)
            .bind(serde_json::json!({"close_price": close_price, "close_pnl": close_pnl, "winning_option": winning, "option": option }))
            .execute(&mut *tx)
            .await;
        settled_count += 1;
        total_pnl += close_pnl;
    }
    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4, $5)")
        .bind(actor_id)
        .bind("admin.market_settle_and_orders")
        .bind("markets")
        .bind(id)
        .bind(serde_json::json!({"settled_count": settled_count, "total_pnl": total_pnl}))
        .execute(&mut *tx)
        .await;
    tracing::info!(target: "kmarket_backend", "[结算+订单] 提交事务 完成订单数={} 总盈亏={}", settled_count, total_pnl);
    tx.commit().await.map_err(|e| { tracing::error!(target: "kmarket_backend", "[结算+订单] 提交事务失败: {:?}", e); actix_web::error::ErrorInternalServerError(e) })?;
    let onchain_enabled = std::env::var("ONCHAIN_ETH_ENABLED").ok().map(|v| v == "true").unwrap_or(false);
    tracing::info!(target: "kmarket_backend", "[结算+订单] 链上结算开关 ONCHAIN_ETH_ENABLED={}", onchain_enabled);
    if onchain_enabled {
        let row2 = sqlx::query("SELECT market_id, market_address, winning_option FROM markets WHERE id = $1")
            .bind(id)
            .fetch_optional(&state.db_pool)
            .await
            .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        let Some(r) = row2 else { tracing::info!(target: "kmarket_backend", "[结算+订单] 无链上绑定信息，跳过链上结算"); return Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"id": id, "settled_orders": settled_count, "total_pnl": total_pnl})))) }; 
        let mid: i64 = r.try_get("market_id").unwrap_or(0);
        let addr_opt: Option<String> = r.try_get::<Option<String>, _>("market_address").ok().flatten();
        let win_opt: Option<i16> = r.try_get::<Option<i16>, _>("winning_option").ok().flatten();
        if let (Some(addr), Some(w)) = (addr_opt, win_opt) {
            if parse_evm_address(&addr).is_none() { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("invalid_address", "market_address not EVM"))); }
            let cfg = EthConfig::from_env_for(&addr).map_err(|e| { tracing::error!(target: "kmarket_backend", "[结算+订单] 加载链上配置失败: {:?}", e); actix_web::error::ErrorInternalServerError(e) })?;
            let svc = EthSettlementService::new(cfg.clone()).await.map_err(|e| { tracing::error!(target: "kmarket_backend", "[结算+订单] 初始化链上服务失败: {:?}", e); actix_web::error::ErrorInternalServerError(e) })?;
            match svc.validate_settlement(U256::from(mid as u64)).await {
                Ok(_) => {}
                Err(e) => {
                    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1,$2,$3,$4,$5)")
                        .bind(actor_id)
                        .bind("admin.onchain_settle_validation_failed")
                        .bind("markets")
                        .bind(id)
                        .bind(serde_json::json!({"error": e.to_string()}))
                        .execute(&state.db_pool).await;
                    tracing::error!(target: "kmarket_backend", "[结算+订单] 链上校验失败: {:?}", e);
                    return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("onchain_validation_failed", &e.to_string())))
                }
            }
            let res_code = match w { 0 => SettlementResult::OptionA, 1 => SettlementResult::OptionB, _ => SettlementResult::Draw };
            match svc.settle(U256::from(mid as u64), res_code, cfg.gas_limit, cfg.max_gas_price).await {
                Ok(rc) => {
                    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1,$2,$3,$4,$5)")
                        .bind(actor_id)
                        .bind("admin.onchain_settle")
                        .bind("markets")
                        .bind(id)
                        .bind(serde_json::json!({"tx_hash": rc.transaction_hash, "block": rc.block_number, "gas_used": rc.gas_used}))
                        .execute(&state.db_pool).await;
                    tracing::info!(target: "kmarket_backend", "[结算+订单] 链上结算成功 tx={:?} block={:?} gas_used={:?}", rc.transaction_hash, rc.block_number, rc.gas_used);
                    return Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"id": id, "settled_orders": settled_count, "total_pnl": total_pnl, "tx_hash": rc.transaction_hash, "block": rc.block_number, "gas_used": rc.gas_used}))))
                }
                Err(e) => {
                    tracing::error!(target: "kmarket_backend", "[结算+订单] 链上结算失败: {:?}", e);
                    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1,$2,$3,$4,$5)")
                        .bind(actor_id)
                        .bind("admin.onchain_settle_failed")
                        .bind("markets")
                        .bind(id)
                        .bind(serde_json::json!({"error": e.to_string()}))
                        .execute(&state.db_pool).await;
                    return Ok(HttpResponse::InternalServerError().json(ApiResponse::<()>::error("onchain_failed", &e.to_string())))
                }
            }
        }
    }
    tracing::info!(target: "kmarket_backend", "[结算+订单] 完成 id={} 订单数={} 总盈亏={}", id, settled_count, total_pnl);
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"id": id, "settled_orders": settled_count, "total_pnl": total_pnl}))))
}

pub async fn onchain_settle_retry(req: HttpRequest, state: web::Data<AppState>, path: web::Path<i64>) -> Result<HttpResponse> {
    let actor_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let id = path.into_inner();
    let onchain_enabled = std::env::var("ONCHAIN_ETH_ENABLED").ok().map(|v| v == "true").unwrap_or(false);
    if !onchain_enabled { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("onchain_disabled", "ONCHAIN_ETH_ENABLED=false"))); }
    let row = sqlx::query("SELECT market_id, market_address, winning_option FROM markets WHERE id = $1")
        .bind(id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let Some(r) = row else { return Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("market_not_found", ""))); };
    let mid: i64 = r.try_get("market_id").unwrap_or(0);
    let addr_opt: Option<String> = r.try_get::<Option<String>, _>("market_address").ok().flatten();
    let win_opt: Option<i16> = r.try_get::<Option<i16>, _>("winning_option").ok().flatten();
    if let (Some(addr), Some(w)) = (addr_opt, win_opt) {
        if parse_evm_address(&addr).is_none() { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("invalid_address", "market_address not EVM"))); }
        let cfg = EthConfig::from_env_for(&addr).map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        let svc = EthSettlementService::new(cfg.clone()).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        let res_code = match w { 0 => SettlementResult::OptionA, 1 => SettlementResult::OptionB, _ => SettlementResult::Draw };
        match svc.settle(U256::from(mid as u64), res_code, cfg.gas_limit, cfg.max_gas_price).await {
            Ok(rc) => {
                let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1,$2,$3,$4,$5)")
                    .bind(actor_id)
                    .bind("admin.onchain_settle")
                    .bind("markets")
                    .bind(id)
                    .bind(serde_json::json!({"tx_hash": rc.transaction_hash, "block": rc.block_number, "gas_used": rc.gas_used}))
                    .execute(&state.db_pool).await;
                Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"id": id, "tx": rc.transaction_hash}))))
            }
            Err(e) => {
                let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1,$2,$3,$4,$5)")
                    .bind(actor_id)
                    .bind("admin.onchain_settle_failed")
                    .bind("markets")
                    .bind(id)
                    .bind(serde_json::json!({"error": e.to_string()}))
                    .execute(&state.db_pool).await;
                Ok(HttpResponse::InternalServerError().json(ApiResponse::<()>::error("onchain_failed", &e.to_string())))
            }
        }
    } else {
        Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("missing_fields", "winning_option or market_address missing")))
    }
}

#[derive(Deserialize)]
pub struct OnchainCreatePayload { pub title: String, pub description: Option<String>, pub option_a: String, pub option_b: String, pub start_time_secs: i64, pub end_time_secs: i64, pub contract_address: Option<String> }

pub async fn onchain_create(req: HttpRequest, state: web::Data<AppState>, payload: web::Json<OnchainCreatePayload>) -> Result<HttpResponse> {
    let actor_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let onchain_enabled = std::env::var("ONCHAIN_ETH_ENABLED").ok().map(|v| v == "true").unwrap_or(false);
    if !onchain_enabled { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("onchain_disabled", "ONCHAIN_ETH_ENABLED=false"))); }
    let p = payload.into_inner();
    let addr = p.contract_address.unwrap_or_else(|| "".to_string());
    if addr.is_empty() { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("missing_address", "contract_address required"))); }
    if parse_evm_address(&addr).is_none() { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("invalid_address", "contract_address not EVM"))); }
    let cfg = EthConfig::from_env_for(&addr).map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let svc = EthSettlementService::new(cfg.clone()).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let _guard = state.onchain_lock.lock().await;
    let title = p.title;
    let desc = p.description.unwrap_or_default();
    let option_a = p.option_a;
    let option_b = p.option_b;
    let start = U256::from(p.start_time_secs as u64);
    let end = U256::from(p.end_time_secs as u64);
    match svc.create_market(title, desc, option_a, option_b, start, end, cfg.gas_limit, cfg.max_gas_price).await {
        Ok(rc) => {
            let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1,$2,$3,$4,$5)")
                .bind(actor_id)
                .bind("admin.onchain_create")
                .bind("markets")
                .bind(0i64)
                .bind(serde_json::json!({"tx_hash": rc.tx_hash, "block": rc.block_number, "gas_used": rc.gas_used}))
                .execute(&state.db_pool).await;
            Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"tx_hash": rc.tx_hash, "block": rc.block_number, "gas_used": rc.gas_used}))))
        }
        Err(e) => Ok(HttpResponse::InternalServerError().json(ApiResponse::<()>::error("onchain_failed", &e.to_string())))
    }
}

#[derive(Deserialize)]
pub struct OnchainUpdateStatusPayload { pub market_id: i64, pub new_status: i16, pub contract_address: Option<String> }

pub async fn onchain_update_status(req: HttpRequest, state: web::Data<AppState>, payload: web::Json<OnchainUpdateStatusPayload>) -> Result<HttpResponse> {
    let actor_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let onchain_enabled = std::env::var("ONCHAIN_ETH_ENABLED").ok().map(|v| v == "true").unwrap_or(false);
    if !onchain_enabled { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("onchain_disabled", "ONCHAIN_ETH_ENABLED=false"))); }
    let p = payload.into_inner();
    let addr = p.contract_address.unwrap_or_else(|| "".to_string());
    if addr.is_empty() { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("missing_address", "contract_address required"))); }
    if parse_evm_address(&addr).is_none() { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("invalid_address", "contract_address not EVM"))); }
    let cfg = EthConfig::from_env_for(&addr).map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let svc = EthSettlementService::new(cfg.clone()).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let _guard = state.onchain_lock.lock().await;
    let mid = U256::from(p.market_id as u64);
    let ms = match p.new_status {
        0 => MarketStatus::Pending,
        1 => MarketStatus::Active,
        2 => MarketStatus::Cancelled,
        3 => MarketStatus::Settled,
        _ => { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("invalid_status", "new_status must be 0..3"))); }
    };
    match svc.update_market_status(mid, ms, cfg.gas_limit, cfg.max_gas_price).await {
        Ok(rc) => {
            let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1,$2,$3,$4,$5)")
                .bind(actor_id)
                .bind("admin.onchain_update_status")
                .bind("markets")
                .bind(0i64)
                .bind(serde_json::json!({"tx_hash": rc.transaction_hash, "block": rc.block_number, "gas_used": rc.gas_used, "market_id": p.market_id, "new_status": p.new_status}))
                .execute(&state.db_pool).await;
            Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"tx_hash": rc.transaction_hash, "block": rc.block_number, "gas_used": rc.gas_used}))))
        }
        Err(e) => Ok(HttpResponse::InternalServerError().json(ApiResponse::<()>::error("onchain_failed", &e.to_string())))
    }
}

#[derive(Deserialize)]
pub struct OnchainWithdrawFeePayload { pub market_id: i64, pub contract_address: Option<String> }

pub async fn onchain_withdraw_fee(req: HttpRequest, state: web::Data<AppState>, payload: web::Json<OnchainWithdrawFeePayload>) -> Result<HttpResponse> {
    let actor_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let onchain_enabled = std::env::var("ONCHAIN_ETH_ENABLED").ok().map(|v| v == "true").unwrap_or(false);
    if !onchain_enabled { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("onchain_disabled", "ONCHAIN_ETH_ENABLED=false"))); }
    let p = payload.into_inner();
    let addr = p.contract_address.unwrap_or_else(|| "".to_string());
    if addr.is_empty() { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("missing_address", "contract_address required"))); }
    if parse_evm_address(&addr).is_none() { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("invalid_address", "contract_address not EVM"))); }
    let cfg = EthConfig::from_env_for(&addr).map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let svc = EthSettlementService::new(cfg.clone()).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let _guard = state.onchain_lock.lock().await;
    let mid = U256::from(p.market_id as u64);
    match svc.withdraw_platform_fee(mid, cfg.gas_limit, cfg.max_gas_price).await {
        Ok(rc) => {
            let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1,$2,$3,$4,$5)")
                .bind(actor_id)
                .bind("admin.onchain_withdraw_fee")
                .bind("markets")
                .bind(0i64)
                .bind(serde_json::json!({"tx_hash": rc.transaction_hash, "block": rc.block_number, "gas_used": rc.gas_used, "market_id": p.market_id}))
                .execute(&state.db_pool).await;
            Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"tx_hash": rc.transaction_hash, "block": rc.block_number, "gas_used": rc.gas_used}))))
        }
        Err(e) => Ok(HttpResponse::InternalServerError().json(ApiResponse::<()>::error("onchain_failed", &e.to_string())))
    }
}

#[derive(Deserialize)]
pub struct BindOnchainPayload { pub onchain_market_id: i64, pub contract_address: String, pub state: Option<i32> }

pub async fn bind_onchain(req: HttpRequest, state: web::Data<AppState>, path: web::Path<i64>, payload: web::Json<BindOnchainPayload>) -> Result<HttpResponse> {
    let actor_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let id = path.into_inner();
    let p = payload.into_inner();
    if p.onchain_market_id <= 0 { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("invalid_onchain_id", "onchain_market_id must be positive"))); }
    if p.contract_address.trim().is_empty() { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("invalid_address", "contract_address is required"))); }

    // 🔧 修复: 检查 onchain_market_id 是否已被其他记录占用
    let existing = sqlx::query("SELECT id FROM markets WHERE market_id = $1 AND id != $2")
        .bind(p.onchain_market_id)
        .bind(id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    if let Some(existing_rec) = existing {
        let existing_id: i64 = existing_rec.try_get("id").unwrap_or(0);
        tracing::warn!(target: "kmarket_backend",
            "⚠️ Attempted to bind market_id={} to local_id={}, but it's already bound to local_id={}",
            p.onchain_market_id, id, existing_id);
        return Ok(HttpResponse::Conflict().json(
            ApiResponse::<()>::error(
                "market_id_already_bound",
                &format!("market_id {} is already bound to another local market (id={})", p.onchain_market_id, existing_id)
            )
        ));
    }

    let rec = sqlx::query(
        r#"UPDATE markets SET market_id = $1, market_address = $2, state = COALESCE($3, state), close_time = COALESCE(close_time, end_time) WHERE id = $4 RETURNING id"#
    )
        .bind(p.onchain_market_id)
        .bind(p.contract_address.clone())
        .bind(p.state)
        .bind(id)
        .fetch_one(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let rid: i64 = rec.try_get("id").unwrap_or(id);

    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4, $5)")
        .bind(actor_id)
        .bind("admin.market_bind_onchain")
        .bind("markets")
        .bind(rid)
        .bind(serde_json::json!({"onchain_market_id": p.onchain_market_id, "contract_address": p.contract_address.clone(), "state": p.state}))
        .execute(&state.db_pool)
        .await;

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"id": rid, "market_id": p.onchain_market_id, "market_address": p.contract_address}))))
}

#[derive(Deserialize)]
pub struct BindingSuggestionsQuery { pub limit: Option<i64> }

pub async fn binding_suggestions(req: HttpRequest, state: web::Data<AppState>, query: web::Query<BindingSuggestionsQuery>) -> Result<HttpResponse> {
    let _actor = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let limit = query.limit.unwrap_or(20).clamp(1, 100);
    let rows = sqlx::query(
        r#"SELECT id, market_id, title, option_a, option_b, start_time, end_time FROM markets WHERE (market_address IS NULL OR market_address = '' OR market_address LIKE 'market_%') ORDER BY start_time DESC LIMIT $1"#
    )
        .bind(limit)
        .fetch_all(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let items: Vec<serde_json::Value> = rows.into_iter().map(|row| serde_json::json!({
        "id": row.try_get::<i64, _>("id").unwrap_or_default(),
        "market_id": row.try_get::<i64, _>("market_id").unwrap_or_default(),
        "title": row.try_get::<String, _>("title").unwrap_or_default(),
        "option_a": row.try_get::<String, _>("option_a").unwrap_or_default(),
        "option_b": row.try_get::<String, _>("option_b").unwrap_or_default(),
        "start_time": row.try_get::<chrono::DateTime<chrono::Utc>, _>("start_time").ok(),
        "end_time": row.try_get::<chrono::DateTime<chrono::Utc>, _>("end_time").ok()
    })).collect();
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"items": items, "count": items.len()}))))
}

#[cfg(test)]
mod tests {
    use super::{SettleAdminMarket, SettleAndOrdersPayload};
    #[test]
    fn settle_admin_market_winning_option_ok() {
        let p = serde_json::from_str::<SettleAdminMarket>(r#"{"winning_option":0}"#).unwrap();
        assert_eq!(p.winning_option, 0);
    }
    #[test]
    fn settle_admin_market_result_err() {
        let e = serde_json::from_str::<SettleAdminMarket>(r#"{"result":1}"#).err().unwrap();
        assert!(e.to_string().contains("missing field `winning_option`"));
    }
    #[test]
    fn settle_and_orders_optional_ok() {
        let p = serde_json::from_str::<SettleAndOrdersPayload>(r#"{}"#).unwrap();
        assert!(p.winning_option.is_none());
    }
    #[test]
    fn settle_and_orders_with_winning_option_ok() {
        let p = serde_json::from_str::<SettleAndOrdersPayload>(r#"{"winning_option":3}"#).unwrap();
        assert_eq!(p.winning_option, Some(3));
    }
    #[test]
    fn settle_and_orders_result_ignored() {
        let p = serde_json::from_str::<SettleAndOrdersPayload>(r#"{"result":1}"#).unwrap();
        assert!(p.winning_option.is_none());
    }
}

#[derive(Deserialize)]
pub struct CreateNbaManualBody {
    pub market_id: Option<i64>,
    pub title: String,
    pub description: Option<String>,
    pub option_a: String,
    pub option_b: String,
    pub start_time: chrono::DateTime<chrono::Utc>,
    pub end_time: Option<chrono::DateTime<chrono::Utc>>,
    pub status: Option<String>,
    pub league: Option<String>,
    pub home_name: Option<String>,
    pub away_name: Option<String>,
    pub home_code: Option<i32>,
    pub away_code: Option<i32>,
    pub home_tricode: Option<String>,
    pub away_tricode: Option<String>,
    pub is_neutral: Option<bool>,
    pub game_status_text: Option<String>,
    pub period: Option<i32>,
    pub clock_seconds: Option<i32>,
    pub leaders: Option<serde_json::Value>,
    pub periods: Option<serde_json::Value>,
    pub pre_odds_home: Option<f64>,
    pub pre_odds_away: Option<f64>,
    pub live_odds_home: Option<f64>,
    pub live_odds_away: Option<f64>,
    pub onchain: Option<bool>,
    pub note: Option<String>,
}

pub async fn create_nba_manual(req: HttpRequest, state: web::Data<AppState>, payload: web::Json<CreateNbaManualBody>) -> Result<HttpResponse> {
    let actor_id = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let p = payload.into_inner();
    if let Some(et) = p.end_time { if et <= p.start_time { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("invalid_time", "end_time must be after start_time"))); } }
    let status = p.status.unwrap_or_else(|| "pending".to_string());
    if !["pending","active","settled","cancelled"].contains(&status.as_str()) {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("invalid_status", "status must be one of pending/active/settled/cancelled")));
    }
    let league = p.league.unwrap_or_else(|| "NBA".to_string());

    // resolve team info from nba_teams if not provided
    let (mut home_code, mut away_code) = (p.home_code, p.away_code);
    let (mut home_name, mut away_name) = (p.home_name.clone(), p.away_name.clone());
    if home_code.is_none() || home_name.as_ref().map(|s| s.is_empty()).unwrap_or(true) {
        let abbr = home_name.as_ref().map(|s| s.trim().to_uppercase()).unwrap_or_default();
        let like = home_name.as_ref().map(|s| format!("%{}%", s.trim())).unwrap_or("%".to_string());
        if let Ok(row) = sqlx::query("SELECT team_id, full_name FROM nba_teams WHERE abbreviation = $1 OR full_name ILIKE $2 LIMIT 1")
            .bind(abbr)
            .bind(like)
            .fetch_optional(&state.db_pool).await {
            if let Some(r) = row { home_code = Some(r.try_get::<i32,_>("team_id").unwrap_or(0)); home_name = Some(r.try_get::<String,_>("full_name").unwrap_or_else(|_| home_name.clone().unwrap_or_else(|| "Home".to_string()))); }
        }
    }
    if away_code.is_none() || away_name.as_ref().map(|s| s.is_empty()).unwrap_or(true) {
        let abbr = away_name.as_ref().map(|s| s.trim().to_uppercase()).unwrap_or_default();
        let like = away_name.as_ref().map(|s| format!("%{}%", s.trim())).unwrap_or("%".to_string());
        if let Ok(row) = sqlx::query("SELECT team_id, full_name FROM nba_teams WHERE abbreviation = $1 OR full_name ILIKE $2 LIMIT 1")
            .bind(abbr)
            .bind(like)
            .fetch_optional(&state.db_pool).await {
            if let Some(r) = row { away_code = Some(r.try_get::<i32,_>("team_id").unwrap_or(0)); away_name = Some(r.try_get::<String,_>("full_name").unwrap_or_else(|_| away_name.clone().unwrap_or_else(|| "Away".to_string()))); }
        }
    }

    // generate market_id if missing
    let market_id = p.market_id.unwrap_or_else(|| chrono::Utc::now().timestamp() as i64);
    let end_time = p.end_time.unwrap_or_else(|| p.start_time + chrono::Duration::hours(3));

    // pre_odds → bps
    let odds_home_bps = p.pre_odds_home.map(|d| (d * 10000.0).round() as i32);
    let odds_away_bps = p.pre_odds_away.map(|d| (d * 10000.0).round() as i32);

    let rec = sqlx::query(
        r#"INSERT INTO markets (
            market_id, title, description, option_a, option_b, start_time, end_time, status,
            league, home_name, away_name, home_code, away_code, home_tricode, away_tricode, is_neutral,
            game_status_text, period, clock_seconds, leaders, periods,
            odds_home_bps, odds_away_bps, live_odds_home_dec, live_odds_away_dec, market_address
        ) VALUES (
            $1,$2,$3,$4,$5,$6,$7,$8,
            $9,$10,$11,$12,$13,$14,$15,COALESCE($16,false),
            $17,$18,$19,$20,$21,
            $22,$23,$24,$25,$26
        ) RETURNING id"#
    )
        .bind(market_id)
        .bind(&p.title)
        .bind(&p.description)
        .bind(&p.option_a)
        .bind(&p.option_b)
        .bind(p.start_time)
        .bind(end_time)
        .bind(&status)
        .bind(&league)
        .bind(&home_name)
        .bind(&away_name)
        .bind(home_code)
        .bind(away_code)
        .bind(&p.home_tricode)
        .bind(&p.away_tricode)
        .bind(p.is_neutral)
        .bind(&p.game_status_text)
        .bind(p.period)
        .bind(p.clock_seconds)
        .bind(&p.leaders)
        .bind(&p.periods)
        .bind(odds_home_bps)
        .bind(odds_away_bps)
        .bind(p.live_odds_home)
        .bind(p.live_odds_away)
        .bind(serde_json::json!({"note": p.note}).to_string())
        .fetch_one(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let internal_id: i64 = rec.try_get("id").unwrap_or_default();

    // Insert initial odds_ticks record if live_odds provided
    if let (Some(h), Some(a)) = (p.live_odds_home, p.live_odds_away) {
        let _ = sqlx::query(
            r#"INSERT INTO public.odds_ticks (match_id, ts, home_odds, away_odds, source, period, clock_seconds, meta)
                VALUES ($1, NOW(), $2, $3, 'admin_manual', $4, $5, $6)"#
        )
            .bind(market_id.to_string())
            .bind(h)
            .bind(a)
            .bind(p.period)
            .bind(p.clock_seconds)
            .bind(serde_json::json!({"note": p.note}))
            .execute(&state.db_pool)
            .await;
    }

    // Audit
    let _ = sqlx::query("INSERT INTO audit_logs (actor_id, action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4, $5)")
        .bind(actor_id)
        .bind("admin.market.create_manual")
        .bind("markets")
        .bind(internal_id)
        .bind(serde_json::json!({"market_id": market_id, "title": p.title, "league": league}))
        .execute(&state.db_pool)
        .await;

    let mut onchain_info: Option<serde_json::Value> = None;
    if p.onchain.unwrap_or(true) && std::env::var("ONCHAIN_ETH_ENABLED").unwrap_or_default() == "true" {
        // call public onchain create
        let base = std::env::var("SERVER_ADDR").unwrap_or_else(|_| "127.0.0.1:8080".to_string());
        let origin = format!("http://{}", if base.starts_with("0.0.0.0") { base.replacen("0.0.0.0", "127.0.0.1", 1) } else { base.clone() });
        let client = reqwest::Client::new();
        let start_sec = p.start_time.timestamp();
        let end_sec = end_time.timestamp();
        let body = serde_json::json!({
            "title": p.title,
            "description": p.description.clone().unwrap_or_default(),
            "option_a": p.option_a,
            "option_b": p.option_b,
            "start_time": start_sec,
            "end_time": end_sec
        });
        let resp = client.post(format!("{}/api/v1/onchain/public/markets/create", origin))
            .header("X-Service-Token", std::env::var("CONTRACT_ADDRESS").unwrap_or_default())
            .json(&body).send().await;
        if let Ok(r) = resp {
            if r.status().is_success() {
                if let Ok(json) = r.json::<serde_json::Value>().await {
                    let txh = json.get("data").and_then(|d| d.get("txHash")).and_then(|v| v.as_str()).unwrap_or("");
                    let _ = client.post(format!("{}/api/v1/onchain/public/markets/{}/bind", origin, internal_id))
                        .header("X-Service-Token", std::env::var("CONTRACT_ADDRESS").unwrap_or_default())
                        .json(&serde_json::json!({"contract_address": txh}))
                        .send().await;
                    onchain_info = Some(json);
                }
            }
        }
    }

    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "internal_id": internal_id,
        "market_id": market_id,
        "onchain": onchain_info,
    }))))
}

pub async fn get_market_detail(req: HttpRequest, state: web::Data<AppState>, path: web::Path<i64>) -> Result<HttpResponse> {
    let _actor = crate::utils::auth::admin_actor_id(&req, &state.db_pool).await?;
    let id = path.into_inner();

    let row_res = sqlx::query(
        "SELECT id, market_id, title, description, option_a, option_b, home_name, away_name, league, start_time, end_time, status, winning_option, odds_home_bps, odds_away_bps, total_bets, total_volume, market_address, home_score, away_score FROM markets WHERE id = $1"
    )
    .bind(id)
    .fetch_optional(&state.db_pool)
    .await;

    let row = match row_res {
        Ok(r) => r,
        Err(e) => {
            tracing::warn!("Failed to fetch market detail with scores, retrying without scores: {:?}", e);
            sqlx::query(
                "SELECT id, market_id, title, description, option_a, option_b, home_name, away_name, league, start_time, end_time, status, winning_option, odds_home_bps, odds_away_bps, total_bets, total_volume, market_address FROM markets WHERE id = $1"
            )
            .bind(id)
            .fetch_optional(&state.db_pool)
            .await
            .map_err(|e| actix_web::error::ErrorInternalServerError(e))?
        }
    };

    if let Some(row) = row {
        let market_id: i64 = row.try_get("market_id").unwrap_or_default();
        let league: Option<String> = row.try_get::<Option<String>, _>("league").ok().flatten();
        let item = serde_json::json!({
            "id": row.try_get::<i64, _>("id").unwrap_or_default(),
            "market_id": market_id,
            "title": row.try_get::<String, _>("title").unwrap_or_default(),
            "description": row.try_get::<Option<String>, _>("description").ok().flatten(),
            "option_a": row.try_get::<String, _>("option_a").unwrap_or_default(),
            "option_b": row.try_get::<String, _>("option_b").unwrap_or_default(),
            "home_name": row.try_get::<String, _>("home_name").unwrap_or_default(),
            "away_name": row.try_get::<String, _>("away_name").unwrap_or_default(),
            "league": league,
            "sport": league, // Map league to sport for frontend
            "start_time": row.try_get::<chrono::DateTime<chrono::Utc>, _>("start_time").ok(),
            "end_time": row.try_get::<chrono::DateTime<chrono::Utc>, _>("end_time").ok(),
            "status": row.try_get::<String, _>("status").unwrap_or_default(),
            "winning_option": row.try_get::<Option<i16>, _>("winning_option").ok().flatten(),
            "odds_home_bps": row.try_get::<Option<i32>, _>("odds_home_bps").ok().flatten(),
            "odds_away_bps": row.try_get::<Option<i32>, _>("odds_away_bps").ok().flatten(),
            "onchain_market_id": Some(market_id.to_string()),
            "market_address": row.try_get::<Option<String>, _>("market_address").ok().flatten(),
            "total_bets": row.try_get::<Option<i32>, _>("total_bets").ok().flatten(),
            "total_volume": row.try_get::<Option<bigdecimal::BigDecimal>, _>("total_volume").ok().flatten().map(|v| v.to_string()),
            "home_score": row.try_get::<Option<i32>, _>("home_score").ok().flatten().unwrap_or(0),
            "away_score": row.try_get::<Option<i32>, _>("away_score").ok().flatten().unwrap_or(0),
        });
        Ok(HttpResponse::Ok().json(ApiResponse::success(item)))
    } else {
        Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("not_found", "market not found")))
    }
}
