use actix_web::{HttpResponse, Result, web};
use crate::state::AppState;
use crate::utils::response::ApiResponse;

pub async fn health_check(state: web::Data<AppState>) -> Result<HttpResponse> {
    let db_ok = crate::state::heartbeat(&state.db_pool).await;
    
    // Check odds_ticks table: count records in last 5 minutes
    let odds_ticks_status = sqlx::query_scalar::<_, i64>(
        r#"SELECT COUNT(*) FROM public.odds_ticks WHERE ts > NOW() - INTERVAL '5 minutes'"#
    )
    .fetch_one(&state.db_pool)
    .await
    .ok();
    
    let odds_ticks_ok = odds_ticks_status.map(|c| c > 0).unwrap_or(false);
    
    let body = serde_json::json!({
        "database": if db_ok { "ok" } else { "unavailable" },
        "odds_ticks": {
            "status": if odds_ticks_ok { "active" } else { "idle" },
            "recent_count": odds_ticks_status.unwrap_or(0)
        },
        "version": env!("CARGO_PKG_VERSION"),
    });
    Ok(HttpResponse::Ok().json(ApiResponse::success(body)))
}