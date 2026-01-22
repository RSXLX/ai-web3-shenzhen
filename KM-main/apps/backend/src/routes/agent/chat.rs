
use actix_web::{web, HttpResponse, Responder, HttpRequest};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::env;
use tokio_stream::wrappers::ReceiverStream;
use crate::state::AppState;
use std::time::{Duration, Instant};

#[derive(Serialize, Deserialize, Debug)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct ChatRequest {
    pub messages: Vec<ChatMessage>,
}

// DashScope API Response structures
#[derive(Deserialize, Debug)]
struct DashScopeResponse {
    output: Option<DashScopeOutput>,
    // usage: Option<DashScopeUsage>, // unused
    // request_id: Option<String>, // unused
    // code: Option<String>, // unused
    // message: Option<String>, // unused
}

#[derive(Deserialize, Debug)]
struct DashScopeOutput {
    text: Option<String>,
    finish_reason: Option<String>,
}

#[derive(Debug, thiserror::Error)]
pub enum AgentError {
    #[error("Upstream error: {0}")]
    Upstream(String),
    #[error("Internal error: {0}")]
    Internal(String),
}

impl actix_web::ResponseError for AgentError {
    fn status_code(&self) -> actix_web::http::StatusCode {
        actix_web::http::StatusCode::INTERNAL_SERVER_ERROR
    }
}

pub async fn chat(
    req: web::Json<ChatRequest>, 
    app_state: web::Data<AppState>,
    http_req: HttpRequest
) -> impl Responder {
    let start_time = Instant::now();
    let session_id = uuid::Uuid::new_v4().to_string();
    let ip = http_req.peer_addr().map(|a| a.ip().to_string()).unwrap_or_else(|| "unknown".to_string());
    
    tracing::info!(
        target: "agent_chat",
        session_id = %session_id,
        ip = %ip,
        "New chat request received"
    );

    // Rate Limiting
    if ip != "unknown" {
        let mut limiter = app_state.rate_limiter.lock().await;
        let now = Instant::now();
        let timestamps = limiter.entry(ip.clone()).or_insert_with(Vec::new);
        
        // Remove old timestamps (older than 1 minute)
        timestamps.retain(|&t| now.duration_since(t) < Duration::from_secs(60));
        
        if timestamps.len() >= 10 {
            tracing::warn!(
                target: "agent_chat",
                session_id = %session_id,
                ip = %ip,
                "Rate limit exceeded"
            );
            return HttpResponse::TooManyRequests().body("Rate limit exceeded (10 requests/minute)");
        }
        
        timestamps.push(now);
    }

    let api_key = env::var("DASHSCOPE_API_KEY").expect("DASHSCOPE_API_KEY must be set");
    let model = env::var("AGENT_MODEL").unwrap_or_else(|_| "qwen-plus".to_string());

    let client = Client::builder()
        .danger_accept_invalid_certs(true)
        .pool_max_idle_per_host(0)
        .connect_timeout(Duration::from_secs(10))
        .build()
        .unwrap_or_else(|_| Client::new());
    
    // Construct System Prompt
    let system_prompt = format!(
        "你是一个专业的体育博彩助手 KMarket AI。\n\
        你的任务是帮助用户查询比赛信息、分析赔率，并协助用户进行下注。\n\n\
        # 核心原则\n\
        1. **专业性**: 使用准确的体育术语。\n\
        2. **简洁性**: 回答言简意赅，不要啰嗦。\n\
        3. **安全性**: 不提供具体的投资建议，只客观分析数据。\n\
        4. **格式**: 涉及金额时，明确货币单位 (USDC/ZETA)。\n\
        5. **当前时间**: {}",
        chrono::Local::now().format("%Y-%m-%d %H:%M:%S")
    );

    let mut messages = vec![
        serde_json::json!({
            "role": "system",
            "content": system_prompt
        })
    ];

    // Append recent messages (last 20)
    for msg in req.messages.iter().rev().take(20).rev() {
        messages.push(serde_json::json!({
            "role": msg.role,
            "content": msg.content
        }));
    }

    let payload = serde_json::json!({
        "model": model,
        "input": {
            "messages": messages
        },
        "parameters": {
            "result_format": "text",
            "incremental_output": true
        }
    });

    // Use Arc to share request builder across retries (actually RequestBuilder is not Clone, we need to rebuild it or clone the body)
    // To implement retry, we need to reconstruct the request or use a middleware. 
    // Since reqwest::RequestBuilder doesn't support easy cloning of the body if it's a stream (but here it's JSON), we can rebuild it.
    
    // Clone payload for retries
    let payload_clone = payload.clone();
    let api_key_clone = api_key.clone();
    let client_clone = client.clone();

    let (tx, rx) = tokio::sync::mpsc::channel(100);

    let session_id_clone = session_id.clone();
    tokio::spawn(async move {
        let max_retries = 3;
        let mut attempt = 0;
        let mut final_resp = None;

        while attempt < max_retries {
            attempt += 1;
            
            // Rebuild request
            let request = client_clone
                .post("https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation")
                .header("Authorization", format!("Bearer {}", api_key_clone))
                .header("Content-Type", "application/json")
                .header("X-DashScope-SSE", "enable")
                .json(&payload_clone);

            match request.send().await {
                Ok(resp) => {
                    final_resp = Some(Ok(resp));
                    break;
                }
                Err(e) => {
                    tracing::warn!(
                        target: "agent_chat",
                        session_id = %session_id_clone,
                        attempt = %attempt,
                        error = %e,
                        "Request failed, retrying..."
                    );
                    if attempt < max_retries {
                        tokio::time::sleep(Duration::from_millis(500 * attempt as u64)).await;
                    } else {
                        final_resp = Some(Err(e));
                    }
                }
            }
        }

        let resp = final_resp.unwrap();
        
        match resp {
            Ok(mut response) => {
                let status = response.status();
                tracing::info!(
                    target: "agent_chat",
                    session_id = %session_id_clone,
                    status = %status,
                    duration_ms = %start_time.elapsed().as_millis(),
                    "Upstream response received"
                );

                if !status.is_success() {
                    let error_text = response.text().await.unwrap_or_else(|_| "Unknown error".to_string());
                    tracing::error!(
                        target: "agent_chat",
                        session_id = %session_id_clone,
                        error = %error_text,
                        "Upstream error"
                    );
                    let _ = tx.send(Err(AgentError::Upstream(format!("Status: {}, Body: {}", status, error_text)))).await;
                    return;
                }

                let mut buffer = Vec::new();
                while let Some(item) = response.chunk().await.transpose() {
                    match item {
                        Ok(bytes) => {
                            // Buffer incoming bytes
                            buffer.extend_from_slice(&bytes);

                            // Process complete lines
                            while let Some(idx) = buffer.iter().position(|&b| b == b'\n') {
                                let line_bytes: Vec<u8> = buffer.drain(..=idx).collect();
                                let line = String::from_utf8_lossy(&line_bytes).to_string();
                                let line = line.trim();
                                
                                if line.is_empty() { continue; }
                                
                                if line.starts_with("data:") {
                                    let json_str = line.trim_start_matches("data:").trim();
                                    // Handle [DONE] or empty data
                                    if json_str == "[DONE]" || json_str.is_empty() {
                                        continue;
                                    }

                                    match serde_json::from_str::<DashScopeResponse>(json_str) {
                                        Ok(data) => {
                                            if let Some(output) = data.output {
                                                // Handle Content Filter
                                                if let Some(reason) = output.finish_reason {
                                                    if reason == "content_filter" {
                                                        // Ensure proper escaping for Vercel AI SDK
                                                        let content = "抱歉，我们换个话题聊聊吧。";
                                                        // Vercel AI SDK expects JSON encoded string: 0:"content"\n
                                                        let msg = format!("0:{}\n", serde_json::to_string(content).unwrap());
                                                        // Use send_timeout to prevent hanging if channel is full
                                                        let _ = tx.send_timeout(Ok::<_, AgentError>(web::Bytes::from(msg)), Duration::from_millis(500)).await;
                                                        return;
                                                    }
                                                }

                                                if let Some(text) = output.text {
                                                    // Convert to Vercel AI SDK Stream Data Protocol
                                                    // 0: "text_delta"
                                                    // IMPORTANT: serde_json::to_string will add quotes and escape characters.
                                                    // e.g. text="Hello" -> "Hello" (with quotes)
                                                    // output: 0:"Hello"\n
                                                    let msg = format!("0:{}\n", serde_json::to_string(&text).unwrap());
                                                    tracing::debug!(target: "agent_chat", session_id = %session_id_clone, chunk = %text, "Sending chunk to client");
                                                    if let Err(_) = tx.send(Ok::<_, AgentError>(web::Bytes::from(msg))).await {
                                                        return;
                                                    }
                                                }
                                            }
                                        }
                                        Err(e) => {
                                            tracing::warn!(
                                                target: "agent_chat",
                                                session_id = %session_id_clone,
                                                error = %e,
                                                payload = %json_str,
                                                "Failed to parse DashScope SSE JSON"
                                            );
                                        }
                                    }
                                }
                            }
                        }
                        Err(e) => {
                            let _ = tx.send(Err(AgentError::Upstream(e.to_string()))).await;
                            return;
                        }
                    }
                }
            }
            Err(e) => {
                let _ = tx.send(Err(AgentError::Upstream(e.to_string()))).await;
            }
        }
    });

    HttpResponse::Ok()
        .content_type("text/event-stream")
        .streaming(ReceiverStream::new(rx))
}
