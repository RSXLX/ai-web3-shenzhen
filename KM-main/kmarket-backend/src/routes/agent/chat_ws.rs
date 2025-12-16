
use actix_web::{web, HttpRequest, HttpResponse, Error};
use actix_ws::Message;
use futures_util::StreamExt as _;
use serde::{Deserialize, Serialize};
use std::time::{Duration, Instant};
use crate::state::AppState;
use reqwest::Client;
use std::env;

#[derive(Serialize, Deserialize, Debug)]
pub struct WsMessageIn {
    pub content: String,
    pub history: Option<Vec<ChatMessage>>,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
}

#[derive(Serialize, Deserialize, Debug)]
#[serde(tag = "type", content = "content")]
pub enum WsMessageOut {
    #[serde(rename = "chunk")]
    Chunk(String),
    #[serde(rename = "done")]
    Done,
    #[serde(rename = "error")]
    Error(String),
}

// DashScope API Response structures (reused from chat.rs, but private here)
#[derive(Deserialize, Debug)]
struct DashScopeResponse {
    output: Option<DashScopeOutput>,
}

#[derive(Deserialize, Debug)]
struct DashScopeOutput {
    text: Option<String>,
    finish_reason: Option<String>,
}

pub async fn chat_ws(
    req: HttpRequest,
    stream: web::Payload,
    app_state: web::Data<AppState>,
) -> Result<HttpResponse, Error> {
    let (res, mut session, mut msg_stream) = actix_ws::handle(&req, stream)?;

    let ip = req.peer_addr().map(|a| a.ip().to_string()).unwrap_or_else(|| "unknown".to_string());
    let session_id = uuid::Uuid::new_v4().to_string();

    tracing::info!(
        target: "agent_chat_ws",
        session_id = %session_id,
        ip = %ip,
        "New WebSocket connection"
    );

    actix_web::rt::spawn(async move {
        let api_key = env::var("DASHSCOPE_API_KEY").expect("DASHSCOPE_API_KEY must be set");
        let model = env::var("AGENT_MODEL").unwrap_or_else(|_| "qwen-plus".to_string());
        
        let client = Client::builder()
            .danger_accept_invalid_certs(true)
            .pool_max_idle_per_host(0)
            .connect_timeout(Duration::from_secs(10))
            .build()
            .unwrap_or_else(|_| Client::new());

        while let Some(Ok(msg)) = msg_stream.next().await {
            match msg {
                Message::Text(text) => {
                    let input: Result<WsMessageIn, _> = serde_json::from_str(&text);
                    if let Ok(input) = input {
                        tracing::info!(target: "agent_chat_ws", "Received message: {:?}", input.content);

                        // Rate Limiting Logic (Simplified)
                        {
                            let mut limiter = app_state.rate_limiter.lock().await;
                            let now = Instant::now();
                            let timestamps = limiter.entry(ip.clone()).or_insert_with(Vec::new);
                            timestamps.retain(|&t| now.duration_since(t) < Duration::from_secs(60));
                            if timestamps.len() >= 10 {
                                let _ = session.text(serde_json::to_string(&WsMessageOut::Error("Rate limit exceeded".into())).unwrap()).await;
                                continue;
                            }
                            timestamps.push(now);
                        }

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

                        if let Some(history) = input.history {
                            for msg in history.iter().rev().take(20).rev() {
                                messages.push(serde_json::json!({
                                    "role": msg.role,
                                    "content": msg.content
                                }));
                            }
                        }
                        
                        messages.push(serde_json::json!({
                            "role": "user",
                            "content": input.content
                        }));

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

                        // Call DashScope
                        let request = client
                            .post("https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation")
                            .header("Authorization", format!("Bearer {}", api_key))
                            .header("Content-Type", "application/json")
                            .header("X-DashScope-SSE", "enable")
                            .json(&payload);

                        match request.send().await {
                            Ok(mut resp) => {
                                if !resp.status().is_success() {
                                    let _ = session.text(serde_json::to_string(&WsMessageOut::Error("Upstream error".into())).unwrap()).await;
                                } else {
                                    let mut buffer = Vec::new();
                                    let mut text_buffer = String::new();
                                    const MIN_CHUNK_SIZE: usize = 2; // 最小片段大小
                                    
                                    while let Some(chunk) = resp.chunk().await.transpose() {
                                        if let Ok(bytes) = chunk {
                                            buffer.extend_from_slice(&bytes);
                                            while let Some(idx) = buffer.iter().position(|&b| b == b'\n') {
                                                let line_bytes: Vec<u8> = buffer.drain(..=idx).collect();
                                                let line = String::from_utf8_lossy(&line_bytes).trim().to_string();
                                                if line.starts_with("data:") {
                                                    let json_str = line.trim_start_matches("data:").trim();
                                                    if json_str == "[DONE]" || json_str.is_empty() { continue; }
                                                    if let Ok(data) = serde_json::from_str::<DashScopeResponse>(json_str) {
                                                        if let Some(output) = data.output {
                                                            if let Some(text) = output.text {
                                                                text_buffer.push_str(&text);
                                                                
                                                                // 当缓冲区达到最小大小或收到完成信号时发送
                                                                if text_buffer.len() >= MIN_CHUNK_SIZE || output.finish_reason.is_some() {
                                                                    tracing::debug!(target: "agent_chat_ws", chunk = %text_buffer, "Sending chunk to client");
                                                                    let _ = session.text(serde_json::to_string(&WsMessageOut::Chunk(text_buffer.clone())).unwrap()).await;
                                                                    text_buffer.clear();
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                    
                                    // 发送剩余的缓冲内容
                                    if !text_buffer.is_empty() {
                                        tracing::debug!(target: "agent_chat_ws", chunk = %text_buffer, "Sending final chunk to client");
                                        let _ = session.text(serde_json::to_string(&WsMessageOut::Chunk(text_buffer)).unwrap()).await;
                                    }
                                    
                                    let _ = session.text(serde_json::to_string(&WsMessageOut::Done).unwrap()).await;
                                }
                            }
                            Err(e) => {
                                let _ = session.text(serde_json::to_string(&WsMessageOut::Error(e.to_string())).unwrap()).await;
                            }
                        }
                    }
                }
                Message::Close(reason) => {
                    let _ = session.close(reason).await;
                    break;
                }
                _ => {}
            }
        }
        tracing::info!(target: "agent_chat_ws", session_id = %session_id, "WebSocket closed");
    });

    Ok(res)
}
