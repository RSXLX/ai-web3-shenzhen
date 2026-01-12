use actix_web::{web, HttpResponse, Result, HttpRequest};
use serde::Serialize;
use sqlx::Row;
use bigdecimal::ToPrimitive;

use crate::state::AppState;
use crate::utils::response::ApiResponse;

#[derive(Serialize)]
pub struct DashboardStats {
    pub total_users: i64,
    pub total_orders: i64,
    pub active_markets: i64,
    pub total_volume: f64,
    pub pending_orders: i64,
    pub pending_markets: i64,
}

#[derive(Serialize)]
pub struct PendingOrder {
    pub id: i64,
    pub user_id: i64,
    pub amount: f64,
    pub created_at: String,
}

#[derive(Serialize)]
pub struct PendingMarket {
    pub id: i64,
    pub home_team: String,
    pub away_team: String,
    pub game_time: String,
}

#[derive(Serialize)]
pub struct OrderTrend {
    pub date: String,
    pub count: i64,
    pub volume: f64,
}

#[derive(Serialize)]
pub struct MarketDistribution {
    pub sport: String,
    pub count: i64,
}

/// GET /admin/dashboard/stats - 获取仪表盘统计数据
pub async fn get_stats(
    _req: HttpRequest,
    state: web::Data<AppState>,
) -> Result<HttpResponse> {
    // 总用户数
    let total_users: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users")
        .fetch_one(&state.db_pool)
        .await
        .unwrap_or(0);

    // 总订单数
    let total_orders: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM orders")
        .fetch_one(&state.db_pool)
        .await
        .unwrap_or(0);

    // 活跃市场数 (status = 'active')
    let active_markets: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM markets WHERE status = 'active'"
    )
        .fetch_one(&state.db_pool)
        .await
        .unwrap_or(0);

    // 总交易量
    let total_volume_result: Option<bigdecimal::BigDecimal> = sqlx::query_scalar(
        "SELECT COALESCE(SUM(amount), 0) FROM orders WHERE status != 'cancelled'"
    )
        .fetch_one(&state.db_pool)
        .await
        .unwrap_or(None);
    
    let total_volume = total_volume_result
        .and_then(|v| v.to_f64())
        .unwrap_or(0.0);

    // 待处理订单数
    let pending_orders: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM orders WHERE status = 'pending'"
    )
        .fetch_one(&state.db_pool)
        .await
        .unwrap_or(0);

    // 待结算市场数 (已结束但未结算)
    let pending_markets: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM markets WHERE status = 'active' AND start_time < NOW()"
    )
        .fetch_one(&state.db_pool)
        .await
        .unwrap_or(0);

    let stats = DashboardStats {
        total_users,
        total_orders,
        active_markets,
        total_volume,
        pending_orders,
        pending_markets,
    };

    Ok(HttpResponse::Ok().json(ApiResponse::success(stats)))
}

/// GET /admin/dashboard/pending-orders - 获取待处理订单列表
pub async fn get_pending_orders(
    _req: HttpRequest,
    state: web::Data<AppState>,
) -> Result<HttpResponse> {
    let rows = sqlx::query(
        r#"
        SELECT id, user_id, amount, created_at
        FROM orders
        WHERE status = 'pending'
        ORDER BY created_at DESC
        LIMIT 10
        "#
    )
        .fetch_all(&state.db_pool)
        .await
        .unwrap_or_default();

    let items: Vec<PendingOrder> = rows.iter().map(|row| {
        let amount: bigdecimal::BigDecimal = row.get("amount");
        PendingOrder {
            id: row.get("id"),
            user_id: row.get("user_id"),
            amount: amount.to_f64().unwrap_or(0.0),
            created_at: row.get::<chrono::DateTime<chrono::Utc>, _>("created_at")
                .format("%Y-%m-%d %H:%M:%S")
                .to_string(),
        }
    }).collect();

    Ok(HttpResponse::Ok().json(ApiResponse::success(items)))
}

/// GET /admin/dashboard/pending-markets - 获取待结算市场列表
pub async fn get_pending_markets(
    _req: HttpRequest,
    state: web::Data<AppState>,
) -> Result<HttpResponse> {
    let rows = sqlx::query(
        r#"
        SELECT id, home_name, away_name, start_time
        FROM markets
        WHERE status = 'active' AND start_time < NOW()
        ORDER BY start_time DESC
        LIMIT 10
        "#
    )
        .fetch_all(&state.db_pool)
        .await
        .map_err(|e| {
            tracing::error!("Failed to fetch pending markets: {:?}", e);
            actix_web::error::ErrorInternalServerError(e)
        })?;

    let items: Vec<PendingMarket> = rows.iter().map(|row| {
        PendingMarket {
            id: row.try_get::<i64, _>("id").unwrap_or_default(),
            home_team: row.try_get::<String, _>("home_name").unwrap_or_else(|_| "Unknown".to_string()),
            away_team: row.try_get::<String, _>("away_name").unwrap_or_else(|_| "Unknown".to_string()),
            game_time: row.try_get::<chrono::DateTime<chrono::Utc>, _>("start_time")
                .map(|t| t.format("%Y-%m-%d %H:%M").to_string())
                .unwrap_or_default(),
        }
    }).collect();

    Ok(HttpResponse::Ok().json(ApiResponse::success(items)))
}

/// GET /admin/dashboard/order-trends?days=7 - 获取订单趋势
pub async fn get_order_trends(
    _req: HttpRequest,
    state: web::Data<AppState>,
    query: web::Query<OrderTrendsQuery>,
) -> Result<HttpResponse> {
    let days = query.days.unwrap_or(7).min(30).max(1);
    
    let rows = sqlx::query(
        r#"
        SELECT 
            DATE(created_at) as date,
            COUNT(*) as count,
            COALESCE(SUM(amount), 0) as volume
        FROM orders
        WHERE created_at >= NOW() - INTERVAL $1 DAY
        GROUP BY DATE(created_at)
        ORDER BY date ASC
        "#
    )
        .bind(days as i32)
        .fetch_all(&state.db_pool)
        .await
        .unwrap_or_default();

    let trends: Vec<OrderTrend> = rows.iter().map(|row| {
        let volume: bigdecimal::BigDecimal = row.get("volume");
        OrderTrend {
            date: row.get::<chrono::NaiveDate, _>("date").to_string(),
            count: row.get("count"),
            volume: volume.to_f64().unwrap_or(0.0),
        }
    }).collect();

    Ok(HttpResponse::Ok().json(ApiResponse::success(trends)))
}

#[derive(serde::Deserialize)]
pub struct OrderTrendsQuery {
    pub days: Option<i32>,
}

/// GET /admin/dashboard/market-distribution - 获取市场分布
pub async fn get_market_distribution(
    _req: HttpRequest,
    state: web::Data<AppState>,
) -> Result<HttpResponse> {
    let rows = sqlx::query(
        r#"
        SELECT 
            COALESCE(league, 'other') as league,
            COUNT(*) as count
        FROM markets
        GROUP BY league
        ORDER BY count DESC
        "#
    )
        .fetch_all(&state.db_pool)
        .await
        .unwrap_or_default();

    let distribution: Vec<MarketDistribution> = rows.iter().map(|row| {
        MarketDistribution {
            sport: row.get("league"),
            count: row.get("count"),
        }
    }).collect();

    Ok(HttpResponse::Ok().json(ApiResponse::success(distribution)))
}
