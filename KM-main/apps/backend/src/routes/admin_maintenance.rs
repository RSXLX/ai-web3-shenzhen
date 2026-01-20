use actix_web::{post, web, HttpResponse};
use actix_web::get;
use serde::Deserialize;
use crate::state::AppState;
use crate::utils::auth::admin_actor_id;
use sqlx::Row;

#[derive(Deserialize)]
pub struct DedupeBody { pub market_id: i64 }

pub async fn dedupe_markets(state: web::Data<AppState>, body: web::Json<DedupeBody>, req: actix_web::HttpRequest) -> HttpResponse {
    if admin_actor_id(&req, &state.db_pool).await.is_err() { return HttpResponse::Unauthorized().json(serde_json::json!({"error":"missing_bearer"})); }
    let mid = body.market_id;
    let rows = sqlx::query("SELECT id FROM markets WHERE market_id = $1 ORDER BY id DESC")
        .bind(mid)
        .fetch_all(&state.db_pool)
        .await
        .unwrap_or_default();
    if rows.is_empty() { return HttpResponse::Ok().json(serde_json::json!({"kept": null, "deleted": []})); }
    let keep_id: i64 = rows[0].try_get::<i64, _>("id").unwrap_or(0);
    let mut deleted: Vec<i64> = vec![];
    for r in rows.iter().skip(1) {
        let id: i64 = r.try_get::<i64, _>("id").unwrap_or(0);
        let _ = sqlx::query("DELETE FROM markets WHERE id = $1").bind(id).execute(&state.db_pool).await;
        deleted.push(id);
    }
    HttpResponse::Ok().json(serde_json::json!({"kept": keep_id, "deleted": deleted}))
}

#[get("/admin/markets/inspect")]
pub async fn inspect_markets(state: web::Data<AppState>, req: actix_web::HttpRequest, query: web::Query<std::collections::HashMap<String, String>>) -> HttpResponse {
    if admin_actor_id(&req, &state.db_pool).await.is_err() { return HttpResponse::Unauthorized().json(serde_json::json!({"error":"missing_bearer"})); }
    let mid = query.get("market_id").and_then(|s| s.parse::<i64>().ok()).unwrap_or(0);
    let rows = sqlx::query("SELECT id, market_id, status, updated_at, live_odds_updated_at, home_score, away_score, odds_home_bps, odds_away_bps, live_odds_home_bps, live_odds_away_bps FROM markets WHERE market_id = $1 ORDER BY id DESC")
        .bind(mid)
        .fetch_all(&state.db_pool)
        .await
        .unwrap_or_default();
    let mut out = Vec::new();
    for r in rows {
        out.push(serde_json::json!({
            "id": r.try_get::<i64, _>("id").unwrap_or(0),
            "market_id": r.try_get::<i64, _>("market_id").unwrap_or(0),
            "status": r.try_get::<String, _>("status").unwrap_or_default(),
            "updated_at": r.try_get::<chrono::DateTime<chrono::Utc>, _>("updated_at").ok(),
            "live_odds_updated_at": r.try_get::<chrono::DateTime<chrono::Utc>, _>("live_odds_updated_at").ok(),
            "home_score": r.try_get::<i64, _>("home_score").unwrap_or(0),
            "away_score": r.try_get::<i64, _>("away_score").unwrap_or(0),
            "odds_home_bps": r.try_get::<i64, _>("odds_home_bps").unwrap_or(0),
            "odds_away_bps": r.try_get::<i64, _>("odds_away_bps").unwrap_or(0),
            "live_odds_home_bps": r.try_get::<i64, _>("live_odds_home_bps").unwrap_or(0),
            "live_odds_away_bps": r.try_get::<i64, _>("live_odds_away_bps").unwrap_or(0)
        }));
    }
    HttpResponse::Ok().json(serde_json::json!({"items": out}))
}