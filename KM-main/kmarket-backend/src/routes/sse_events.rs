use actix_web::{web, HttpResponse, HttpRequest};
use crate::state::AppState;
use serde::Deserialize;
use tokio_stream::StreamExt;

/// SSE 格式化
fn sse_format(event: &str, data: &str) -> String {
    format!("event: {}\ndata: {}\n\n", event, data)
}

/// 频道类型
/// - user:{address} - 用户所有通知
/// - order:{id} - 单个订单状态
/// - market:{id} - 市场赔率变动（已有）
fn make_channel_key(channel_type: &str, id: &str) -> String {
    format!("{}:{}", channel_type, id)
}

/// 推送消息到指定频道
pub async fn push_event(state: &AppState, channel_key: &str, event_type: &str, data: serde_json::Value) {
    let payload = serde_json::json!({
        "type": event_type,
        "data": data,
        "ts": chrono::Utc::now().timestamp_millis()
    });
    
    let mut map = state.live_channels.write().await;
    let tx = map.entry(channel_key.to_string())
        .or_insert_with(|| tokio::sync::broadcast::channel::<String>(1024).0.clone());
    
    let msg = sse_format("message", &payload.to_string());
    tracing::info!(target: "sse_events", "push channel={} type={}", channel_key, event_type);
    let _ = tx.send(msg);
}

/// 推送给用户（按钱包地址）
pub async fn push_to_user(state: &AppState, address: &str, event_type: &str, data: serde_json::Value) {
    let channel_key = make_channel_key("user", &address.to_lowercase());
    push_event(state, &channel_key, event_type, data).await;
}

/// 推送给订单订阅者
pub async fn push_to_order(state: &AppState, order_id: i64, event_type: &str, data: serde_json::Value) {
    let channel_key = make_channel_key("order", &order_id.to_string());
    push_event(state, &channel_key, event_type, data).await;
}

#[derive(Deserialize)]
pub struct StreamQuery {
    pub channel: Option<String>,
    pub user: Option<String>,
    pub order: Option<String>,
}

/// SSE 订阅端点
/// GET /api/v1/events/stream?channel=user:0x1234
/// 或 GET /api/v1/events/stream?user=0x1234
/// 或 GET /api/v1/events/stream?order=123
pub async fn events_stream(
    state: web::Data<AppState>,
    query: web::Query<StreamQuery>,
    req: HttpRequest,
) -> HttpResponse {
    // 解析频道
    let channel_key = if let Some(ch) = &query.channel {
        ch.clone()
    } else if let Some(user) = &query.user {
        make_channel_key("user", &user.to_lowercase())
    } else if let Some(order) = &query.order {
        make_channel_key("order", order)
    } else {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "missing_channel",
            "message": "Please specify channel, user, or order parameter"
        }));
    };
    
    tracing::info!(target: "sse_events", "subscribe channel={}", channel_key);
    
    // 订阅 broadcast channel
    let rx = {
        let mut map = state.live_channels.write().await;
        let tx = map.entry(channel_key.clone())
            .or_insert_with(|| tokio::sync::broadcast::channel::<String>(1024).0.clone());
        tx.subscribe()
    };
    
    // 构建 SSE stream
    let stream = tokio_stream::wrappers::BroadcastStream::new(rx)
        .filter_map(|m| match m {
            Ok(payload) => Some(payload),
            Err(_) => None,
        })
        .map(|payload| Ok::<_, actix_web::Error>(web::Bytes::from(payload)));
    
    // 处理 CORS
    let origin_hdr = req.headers().get("Origin").and_then(|v| v.to_str().ok());
    let dev_origin = std::env::var("DEV_ORIGIN").ok();
    let allow_origin = origin_hdr.map(|s| s.to_string())
        .or(dev_origin)
        .unwrap_or_else(|| "*".to_string());
    
    HttpResponse::Ok()
        .append_header(("Content-Type", "text/event-stream"))
        .append_header(("Cache-Control", "no-cache"))
        .append_header(("Connection", "keep-alive"))
        .append_header(("Access-Control-Allow-Origin", allow_origin))
        .append_header(("Access-Control-Allow-Credentials", "true"))
        .append_header(("Vary", "Origin"))
        .streaming(stream)
}

/// 心跳端点 - 测试 SSE 连通性
/// POST /api/v1/events/ping
pub async fn ping_event(
    state: web::Data<AppState>,
    body: web::Json<serde_json::Value>,
) -> HttpResponse {
    let channel = body.get("channel")
        .and_then(|v| v.as_str())
        .unwrap_or("test");
    
    push_event(&state, channel, "ping", serde_json::json!({
        "message": "pong",
        "server_time": chrono::Utc::now().to_rfc3339()
    })).await;
    
    HttpResponse::Ok().json(serde_json::json!({
        "ok": true,
        "channel": channel
    }))
}
