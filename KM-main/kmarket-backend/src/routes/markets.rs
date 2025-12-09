use actix_web::{web, HttpResponse, Result};
use serde::Deserialize;
use sqlx::Row;
use crate::state::AppState;
use crate::repository::market_repo::{MarketRepository, CreateMarketRequest};
use crate::utils::response::ApiResponse;

#[derive(Deserialize)]
pub struct GetMarketsQuery { pub page: Option<i64>, pub page_size: Option<i64> }

pub async fn get_markets(state: web::Data<AppState>, query: web::Query<GetMarketsQuery>) -> Result<HttpResponse> {
    let page = query.page.unwrap_or(1);
    let page_size = query.page_size.unwrap_or(20).min(100);
    let offset = (page - 1) * page_size;

    let repo = MarketRepository::new(state.db_pool.clone());
    let markets = repo.get_active_markets(page_size, offset).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(markets)))
}

pub async fn get_market_detail(state: web::Data<AppState>, path: web::Path<i64>) -> Result<HttpResponse> {
    let market_id = path.into_inner();
    let repo = MarketRepository::new(state.db_pool.clone());
    let market = repo.find_by_market_id(market_id).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?
        .ok_or_else(|| actix_web::error::ErrorNotFound("Market not found"))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(market)))
}

pub async fn get_market_stats(state: web::Data<AppState>, path: web::Path<i64>) -> Result<HttpResponse> {
    let market_id = path.into_inner();
    let repo = MarketRepository::new(state.db_pool.clone());
    let stats = repo.get_market_stats(market_id).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(stats)))
}

#[derive(Deserialize)]
pub struct CreateMarketBody {
    pub market_id: i64,
    pub api_match_id: Option<i64>,
    pub title: String,
    pub description: Option<String>,
    pub option_a: String,
    pub option_b: String,
    pub start_time: chrono::DateTime<chrono::Utc>,
    pub end_time: chrono::DateTime<chrono::Utc>,
    pub status: Option<String>,
    pub home_name: Option<String>,
    pub away_name: Option<String>,
    pub home_code: Option<i32>,
    pub away_code: Option<i32>,
    pub league: Option<String>,
}

pub async fn create_market(state: web::Data<AppState>, body: web::Json<CreateMarketBody>) -> Result<HttpResponse> {
    let repo = MarketRepository::new(state.db_pool.clone());
    let status = match body.status.as_deref() {
        Some("pending") | None => crate::models::market::MarketStatus::Pending,
        Some("active") => crate::models::market::MarketStatus::Active,
        Some("settled") => crate::models::market::MarketStatus::Settled,
        Some("cancelled") => crate::models::market::MarketStatus::Cancelled,
        _ => crate::models::market::MarketStatus::Pending,
    };
    let created = repo.create(CreateMarketRequest {
        market_id: body.market_id,
        api_match_id: body.api_match_id,
        title: body.title.clone(),
        description: body.description.clone(),
        option_a: body.option_a.clone(),
        option_b: body.option_b.clone(),
        start_time: body.start_time,
        end_time: body.end_time,
        status,
        home_name: body.home_name.clone(),
        away_name: body.away_name.clone(),
        home_code: body.home_code,
        away_code: body.away_code,
        league: body.league.clone(),
    }).await.map_err(|e| actix_web::error::ErrorBadRequest(e))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(created)))
}

#[derive(Deserialize)]
pub struct UpdateMarketStatusBody {
    pub expected_version: i32,
    pub status: String,
    pub end_time: Option<chrono::DateTime<chrono::Utc>>,
    pub game_status_text: Option<String>,
    pub period: Option<i32>,
    pub clock_seconds: Option<i32>,
    pub home_tricode: Option<String>,
    pub away_tricode: Option<String>,
    pub is_neutral: Option<bool>,
    pub leaders: Option<serde_json::Value>,
    pub periods: Option<serde_json::Value>,
}

pub async fn update_market_status(state: web::Data<AppState>, path: web::Path<i64>, body: web::Json<UpdateMarketStatusBody>) -> Result<HttpResponse> {
    let id = path.into_inner();
    let new_status = match body.status.as_str() {
        "pending" => crate::models::market::MarketStatus::Pending,
        "active" => crate::models::market::MarketStatus::Active,
        "settled" => crate::models::market::MarketStatus::Settled,
        "cancelled" => crate::models::market::MarketStatus::Cancelled,
        _ => return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("INVALID_STATUS", "Unknown status"))),
    };
    let repo = MarketRepository::new(state.db_pool.clone());
    let updated = repo.update_status_with_version(
        id,
        body.expected_version,
        new_status,
        body.end_time,
        body.game_status_text.clone(),
        body.period,
        body.clock_seconds,
        body.home_tricode.clone(),
        body.away_tricode.clone(),
        body.is_neutral,
        body.leaders.clone(),
        body.periods.clone(),
    )
        .await
        .map_err(|e| actix_web::error::ErrorConflict(e))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(updated)))
}

pub async fn delete_market(state: web::Data<AppState>, path: web::Path<i64>) -> Result<HttpResponse> {
    let id = path.into_inner();
    let repo = MarketRepository::new(state.db_pool.clone());
    repo.delete_by_id(id).await
        .map_err(|e| actix_web::error::ErrorNotFound(e))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"deleted": true, "id": id}))))
}

#[derive(Deserialize)]
pub struct GetMarketRawQuery { pub market_id: i64, pub limit: Option<i64>, pub latest: Option<bool> }

pub async fn get_market_raw_by_market_id(state: web::Data<AppState>, query: web::Query<GetMarketRawQuery>) -> Result<HttpResponse> {
    let market_id = query.market_id;
    let latest = query.latest.unwrap_or(true);
    let mut limit = if latest { 1 } else { query.limit.unwrap_or(50) };
    if limit < 1 { limit = 1; }
    if limit > 200 { limit = 200; }

    let rows = sqlx::query(
        r#"SELECT row_to_json(m.*) AS obj FROM markets m WHERE market_id = $1 ORDER BY id DESC LIMIT $2"#
    )
        .bind(market_id)
        .bind(limit)
        .fetch_all(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let items: Vec<serde_json::Value> = rows.into_iter().map(|row| {
        row.try_get("obj").unwrap_or(serde_json::Value::Null)
    }).collect();
    Ok(HttpResponse::Ok().json(ApiResponse::success(items)))
}
