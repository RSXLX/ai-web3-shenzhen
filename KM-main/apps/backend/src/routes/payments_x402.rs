use actix_web::{web, HttpResponse, Result, HttpRequest};
use serde::Deserialize;

#[derive(Deserialize)]
pub struct CreateIntentBody {
    pub amount: f64,
    pub currency: String,
    pub wallet_address: Option<String>,
    pub metadata: Option<serde_json::Value>,
    pub idempotency_key: Option<String>,
    pub network: Option<String>,
}


pub async fn create_intent(http_req: HttpRequest, payload: web::Json<CreateIntentBody>) -> Result<HttpResponse> {
    let body = payload.into_inner();
    let base = std::env::var("X402_BASE_URL").unwrap_or_else(|_| String::new());
    let key = std::env::var("X402_API_KEY").unwrap_or_else(|_| String::new());
    let network = body.network.clone().unwrap_or_else(|| std::env::var("X402_NETWORK").unwrap_or_else(|_| "solana-devnet".to_string()));
    if base.is_empty() || key.is_empty() {
        let intent_id = format!("mock_{}", chrono::Utc::now().timestamp_millis());
        let pay_url = format!("https://example-pay.test/pay/{}", intent_id);
        return Ok(HttpResponse::Ok().json(serde_json::json!({ "intent_id": intent_id, "pay_url": pay_url })));
    }
    let client = reqwest::Client::new();
    let mut payload_json = serde_json::json!({
        "amount": body.amount,
        "currency": body.currency,
        "network": network,
        "metadata": body.metadata.unwrap_or(serde_json::json!({})),
    });
    if let Some(k) = body.idempotency_key { payload_json["idempotency_key"] = serde_json::Value::String(k); }
    if let Some(addr) = body.wallet_address { payload_json["wallet_address"] = serde_json::Value::String(addr); }
    // Forward Trustline risk headers if present
    let mut headers = reqwest::header::HeaderMap::new();
    for (name, value) in http_req.headers().iter() {
        let lname = name.as_str().to_ascii_lowercase();
        if lname.starts_with("x-trustline-") {
            if let Ok(hn) = reqwest::header::HeaderName::from_bytes(name.as_str().as_bytes()) {
                headers.insert(hn, value.clone());
            }
        }
    }
    let resp = client.post(format!("{}/intents", base))
        .header("authorization", format!("Bearer {}", key))
        .headers(headers)
        .json(&payload_json)
        .send()
        .await
        .map_err(|e| actix_web::error::ErrorBadGateway(e))?;
    let status = resp.status();
    let val: serde_json::Value = resp.json().await.unwrap_or(serde_json::json!({}));
    if !status.is_success() {
        return Ok(HttpResponse::BadRequest().json(serde_json::json!({"ok": false, "error": val}))); 
    }
    let intent_id = val.get("intent_id").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let pay_url = val.get("pay_url").and_then(|v| v.as_str()).unwrap_or("").to_string();
    Ok(HttpResponse::Ok().json(serde_json::json!({ "intent_id": intent_id, "pay_url": pay_url })))
}

#[derive(Deserialize)]
pub struct StatusQuery { pub intent_id: String }

pub async fn get_intent_status(http_req: HttpRequest, q: web::Query<StatusQuery>) -> Result<HttpResponse> {
    let base = std::env::var("X402_BASE_URL").unwrap_or_else(|_| String::new());
    let key = std::env::var("X402_API_KEY").unwrap_or_else(|_| String::new());
    if base.is_empty() || key.is_empty() {
        return Ok(HttpResponse::Ok().json(serde_json::json!({ "status": "succeeded", "amount": 0, "currency": "USD" })));
    }
    let client = reqwest::Client::new();
    // Forward risk headers if present
    let mut headers = reqwest::header::HeaderMap::new();
    for (name, value) in http_req.headers().iter() {
        let lname = name.as_str().to_ascii_lowercase();
        if lname.starts_with("x-trustline-") {
            if let Ok(hn) = reqwest::header::HeaderName::from_bytes(name.as_str().as_bytes()) {
                headers.insert(hn, value.clone());
            }
        }
    }
    let resp = client.get(format!("{}/intents/{}", base, q.intent_id))
        .header("authorization", format!("Bearer {}", key))
        .headers(headers)
        .send()
        .await
        .map_err(|e| actix_web::error::ErrorBadGateway(e))?;
    let status = resp.status();
    let val: serde_json::Value = resp.json().await.unwrap_or(serde_json::json!({}));
    if !status.is_success() {
        return Ok(HttpResponse::BadRequest().json(serde_json::json!({"ok": false, "error": val}))); 
    }
    Ok(HttpResponse::Ok().json(val))
}
