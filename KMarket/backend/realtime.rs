// KMarket 后端 - 实时赔率推送 (精简版)
// 完整代码见 apps/backend/src/routes/sports_live.rs

use actix_web::{web, HttpResponse, HttpRequest};
use tokio_stream::StreamExt;

// ============ SSE 事件格式化 ============

fn sse_format(event: &str, data: &str) -> String {
    format!("event: {}\ndata: {}\n\n", event, data)
}

// ============ 核心接口：实时赔率推送 ============

/// SSE 端点 - 客户端订阅实时赔率
/// GET /api/v1/sports/live/stream?fixture_id=12345
pub async fn stream(
    state: web::Data<AppState>,
    query: web::Query<HashMap<String, String>>,
    req: HttpRequest,
) -> HttpResponse {
    let fixture_id = query.get("fixture_id").cloned().unwrap_or_default();
    
    // 创建 SSE 流
    let stream = async_stream::stream! {
        let mut rx = state.sse_broadcast.subscribe();
        
        // 发送初始连接确认
        yield Ok::<_, actix_web::Error>(
            web::Bytes::from(sse_format("connected", &format!(r#"{{"fixture_id":"{}"}}"#, fixture_id)))
        );
        
        // 监听广播通道
        while let Ok(msg) = rx.recv().await {
            // 过滤：只推送订阅的比赛
            if msg.fixture_id == fixture_id {
                let payload = serde_json::json!({
                    "fixture_id": msg.fixture_id,
                    "home_odds": msg.home_odds,
                    "away_odds": msg.away_odds,
                    "timestamp": msg.timestamp,
                    "source": msg.source
                });
                
                yield Ok(web::Bytes::from(sse_format("odds_update", &payload.to_string())));
            }
        }
    };
    
    HttpResponse::Ok()
        .content_type("text/event-stream")
        .insert_header(("Cache-Control", "no-cache"))
        .insert_header(("Connection", "keep-alive"))
        .streaming(stream)
}

// ============ 核心接口：接收赔率更新 ============

#[derive(Deserialize)]
pub struct LiveOddsBody {
    pub fixture_id: String,
    pub home_odds: f64,
    pub away_odds: f64,
    pub source: String,  // "therundown" | "rapidapi" | "manual"
}

/// 接收数据服务推送的赔率，广播给所有订阅者
/// POST /api/v1/sports/live/odds
pub async fn post_live_odds(
    state: web::Data<AppState>,
    body: web::Json<LiveOddsBody>,
) -> HttpResponse {
    
    // 1. 持久化到 odds_ticks 表 (用于历史图表)
    write_odds_tick(
        &state,
        &body.fixture_id,
        body.home_odds,
        body.away_odds,
        &body.source,
    ).await;
    
    // 2. 广播给所有 SSE 订阅者
    let msg = OddsUpdateMessage {
        fixture_id: body.fixture_id.clone(),
        home_odds: body.home_odds,
        away_odds: body.away_odds,
        timestamp: chrono::Utc::now().timestamp_millis(),
        source: body.source.clone(),
    };
    
    state.sse_broadcast.send(msg).ok();
    
    // 3. 触发限价单撮合 (赔率变化时检查是否满足用户限价条件)
    match_limit_orders_for_market(&state, &body.fixture_id, body.home_odds, body.away_odds).await;
    
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "subscribers": state.sse_broadcast.receiver_count()
    }))
}

// ============ 限价单撮合逻辑 ============

async fn match_limit_orders_for_market(
    state: &AppState,
    fixture_id: &str,
    home_odds: f64,
    away_odds: f64,
) {
    // 查询该市场所有 pending 限价单
    let pending_orders = sqlx::query_as::<_, LimitOrder>(
        r#"SELECT * FROM orders 
           WHERE fixture_id = $1 
           AND order_type = 'limit' 
           AND status = 'pending_limit'"#
    )
    .bind(fixture_id)
    .fetch_all(&state.db_pool)
    .await
    .unwrap_or_default();
    
    for order in pending_orders {
        let current_odds = if order.option == 1 { home_odds } else { away_odds };
        
        // 检查是否满足限价条件
        if current_odds >= order.limit_odds {
            // 触发成交
            tracing::info!("Limit order {} matched at odds {:.2}", order.id, current_odds);
            execute_limit_order(&state, order, current_odds).await;
        }
    }
}
