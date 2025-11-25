use actix_web::{web, HttpResponse, Result, HttpRequest};
use actix_web::http::StatusCode;
use serde::Deserialize;
use sqlx::Row;

use crate::state::AppState;
use crate::utils::{response::ApiResponse};
use crate::repository::{order_repo::OrderRepository, user_repo::UserRepository, market_repo::MarketRepository};
use jsonwebtoken::{Header, EncodingKey, Algorithm, encode};
use bigdecimal::ToPrimitive;
// use crate::models::dto::{FrontendMarket, FrontendPosition};

#[derive(Deserialize)]
pub struct GetMarketsQuery { pub page: Option<i64>, pub page_size: Option<i64> }

pub async fn get_frontend_markets(state: web::Data<AppState>, query: web::Query<GetMarketsQuery>) -> Result<HttpResponse> {
    let page = query.page.unwrap_or(1);
    let page_size = query.page_size.unwrap_or(20).min(100);
    let repo = MarketRepository::new(state.db_pool.clone());
    let markets = repo.list_frontend_markets(page, page_size).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(markets)))
}

#[derive(Deserialize)]
pub struct AddressPath { pub address: String }

#[derive(Deserialize)]
pub struct PositionsQuery {
    pub status: Option<String>,      // 'current' | 'history' | 'all' | 'open' | 'closed'
    pub fixture_id: Option<String>,  // market_id (numeric) 或 market_address
    pub page: Option<i64>,
    pub limit: Option<i64>,
}

pub async fn get_frontend_positions(state: web::Data<AppState>, path: web::Path<AddressPath>, query: web::Query<PositionsQuery>) -> Result<HttpResponse> {
    let page = query.page.unwrap_or(1).max(1);
    let limit = query.limit.unwrap_or(50).clamp(1, 100);
    let repo = OrderRepository::new(state.db_pool.clone());
    let (positions, total) = repo.get_frontend_positions(&path.address, query.status.clone(), query.fixture_id.clone(), page, limit).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"positions": positions, "total": total, "pagination": {"page": page, "limit": limit, "total": total, "total_pages": if limit > 0 { (total + limit - 1) / limit } else { 0 }}}))))
}

#[derive(Deserialize)]
pub struct PositionsByWalletQuery {
    pub wallet_address: Option<String>,
    pub status: Option<String>,
    pub fixture_id: Option<String>,
    pub page: Option<i64>,
    pub limit: Option<i64>,
}

pub async fn get_frontend_positions_by_query(state: web::Data<AppState>, query: web::Query<PositionsByWalletQuery>) -> Result<HttpResponse> {
    let addr = query.wallet_address.clone().unwrap_or_default();
    let addr = addr.trim().to_string();
    if addr.is_empty() {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()> ::error("INVALID_ARGS", "wallet_address required")));
    }
    let page = query.page.unwrap_or(1).max(1);
    let limit = query.limit.unwrap_or(50).clamp(1, 100);
    let repo = OrderRepository::new(state.db_pool.clone());
    let (positions, total) = repo.get_frontend_positions(&addr, query.status.clone(), query.fixture_id.clone(), page, limit)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "positions": positions,
        "total": total,
        "pagination": { "page": page, "limit": limit, "total": total, "total_pages": if limit > 0 { (total + limit - 1) / limit } else { 0 } }
    }))))
}

#[derive(Deserialize)]
pub struct CreateFrontendPositionRequest {
    pub wallet_address: String,
    pub fixture_id: Option<i64>,
    pub market_address: Option<String>,
    pub selected_team: i32,
    pub amount: f64,
    pub multiplier_bps: i32,
    pub odds_home_bps: Option<i32>,
    pub odds_away_bps: Option<i32>,
    pub transaction_signature: Option<String>,
    pub idempotency_key: Option<String>,
    pub gateway: Option<String>,
    pub payment_intent_id: Option<String>,
    pub network: Option<String>,
}

pub async fn create_frontend_position(state: web::Data<AppState>, http_req: HttpRequest, body: web::Json<CreateFrontendPositionRequest>) -> Result<HttpResponse> {
    let req = body.into_inner();
    tracing::info!(target: "kmarket_backend", "create_frontend_position: wallet={}, market_addr={:?}, team={}, amount={}, multiplier_bps={}, odds_h_bps={:?}, odds_a_bps={:?}", req.wallet_address, req.market_address, req.selected_team, req.amount, req.multiplier_bps, req.odds_home_bps, req.odds_away_bps);
    if req.wallet_address.trim().is_empty() || req.amount <= 0.0 || (req.selected_team != 1 && req.selected_team != 2) {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("INVALID_ARGS", "Missing or invalid fields")));
    }

    // 402 Challenge: ONLY enforce for x402 gateway flow. Chain (transaction_signature) bypasses.
    let payment_hdr = http_req.headers().get("X-PAYMENT");
    if payment_hdr.is_some() {
        // Verify payment via facilitator (header value as intent_id)
        if let Some(intent_hdr) = payment_hdr {
            let intent_id = intent_hdr.to_str().unwrap_or("");
            if !intent_id.is_empty() {
                let base = std::env::var("X402_BASE_URL").unwrap_or_else(|_| String::from(""));
                let key = std::env::var("X402_API_KEY").unwrap_or_else(|_| String::from(""));
                if !base.is_empty() {
                    let client = reqwest::Client::new();
                    let resp = client.get(format!("{}/intents/{}", base, intent_id))
                        .header("authorization", format!("Bearer {}", key))
                        .send().await;
                    match resp {
                        Ok(r) => {
                            if r.status().is_success() {
                                let v: serde_json::Value = r.json().await.unwrap_or(serde_json::json!({}));
                                let st = v.get("status").and_then(|x| x.as_str()).unwrap_or("pending");
                                if st != "succeeded" {
                                    return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("PAYMENT_PENDING", "Payment not completed")));
                                }
                            } else {
                                return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("PAYMENT_FAILED", "Payment verification failed")));
                            }
                        }
                        Err(_) => return Ok(HttpResponse::BadGateway().json(ApiResponse::<()>::error("PAYMENT_FAILED", "Facilitator unreachable")))
                    }
                }
            }
        }
    } else if matches!(req.gateway.as_deref(), Some("x402")) {
        let merchant_addr = std::env::var("MERCHANT_SOL_ADDRESS").unwrap_or_else(|_| String::from(""));
        let network = req.network.clone().unwrap_or_else(|| std::env::var("X402_NETWORK").unwrap_or_else(|_| String::from("solana-devnet")));
        let challenge = serde_json::json!({
            "price": format!("${}", req.amount),
            "amount": req.amount,
            "currency": "USDC",
            "network": network,
            "merchant": merchant_addr,
            "resource": "/api/v1/compat/positions",
        });
        return Ok(HttpResponse::build(StatusCode::PAYMENT_REQUIRED).json(challenge));
    }
    let user_repo = UserRepository::new(state.db_pool.clone());
    let user = match user_repo.get_or_create_by_address(&req.wallet_address).await {
        Ok(u) => u,
        Err(e) => return Ok(HttpResponse::InternalServerError().json(ApiResponse::<()>::error("USER_CREATE_FAILED", &format!("{}", e))))
    };
    // 统一：优先使用业务ID fixture_id (market_id)，其次使用 market_address，再次解析 'market_<id>'
    let market_id: i64 = if let Some(fid) = req.fixture_id {
        let row = sqlx::query("SELECT id FROM markets WHERE market_id = $1")
            .bind(fid)
            .fetch_optional(&state.db_pool)
            .await
            .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        match row { Some(r) => r.try_get("id").unwrap_or(0), None => {
            // fallback: create minimal market stub
            let _ = sqlx::query(r#"INSERT INTO markets (market_id, title, description, option_a, option_b, start_time, end_time, status) VALUES ($1, $2, NULL, $3, $4, NOW(), NOW() + interval '7 days', 'active') ON CONFLICT (market_id) DO NOTHING"#)
                .bind(fid)
                .bind(format!("Fixture {}", fid))
                .bind("Home")
                .bind("Away")
                .execute(&state.db_pool)
                .await;
            let row2 = sqlx::query("SELECT id FROM markets WHERE market_id = $1")
                .bind(fid)
                .fetch_optional(&state.db_pool)
                .await
                .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
            match row2 { Some(r2) => r2.try_get("id").unwrap_or(0), None => 0 }
        } }
    } else if let Some(addr) = req.market_address.as_ref() {
        // 1) 地址查找
        let row = sqlx::query("SELECT id FROM markets WHERE market_address = $1")
            .bind(addr)
            .fetch_optional(&state.db_pool)
            .await
            .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
        let mut mid = match row { Some(r) => r.try_get("id").unwrap_or(0), None => 0 };
        // 2) 兼容 'market_<id>'
        if mid == 0 {
            if let Some(stripped) = addr.strip_prefix("market_") {
                if let Ok(n) = stripped.parse::<i64>() {
                    let row2 = sqlx::query("SELECT id FROM markets WHERE market_id = $1")
                        .bind(n)
                        .fetch_optional(&state.db_pool)
                        .await
                        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
                    mid = match row2 { Some(r) => r.try_get("id").unwrap_or(0), None => 0 };
                }
            }
        }
        if mid == 0 {
            // attempt to create stub using parsed market_id from address
            if let Some(stripped) = addr.strip_prefix("market_") {
                if let Ok(n) = stripped.parse::<i64>() {
                    let _ = sqlx::query(r#"INSERT INTO markets (market_id, title, description, option_a, option_b, start_time, end_time, status) VALUES ($1, $2, NULL, $3, $4, NOW(), NOW() + interval '7 days', 'active') ON CONFLICT (market_id) DO NOTHING"#)
                        .bind(n)
                        .bind(format!("Fixture {}", n))
                        .bind("Home")
                        .bind("Away")
                        .execute(&state.db_pool)
                        .await;
                    let row3 = sqlx::query("SELECT id FROM markets WHERE market_id = $1")
                        .bind(n)
                        .fetch_optional(&state.db_pool)
                        .await
                        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
                    mid = match row3 { Some(r3) => r3.try_get("id").unwrap_or(0), None => 0 };
                }
            }
        }
        // Final fallback: derive market_id from address hash and create stub if still not resolved
        if mid == 0 {
            let derived = (xxhash_rust::xxh3::xxh3_64(addr.as_bytes()) as i64).abs();
            let _ = sqlx::query(r#"INSERT INTO markets (market_id, title, description, option_a, option_b, start_time, end_time, status) VALUES ($1, $2, NULL, $3, $4, NOW(), NOW() + interval '7 days', 'active') ON CONFLICT (market_id) DO NOTHING"#)
                .bind(derived)
                .bind(format!("Derived Market {}", derived))
                .bind("Home")
                .bind("Away")
                .execute(&state.db_pool)
                .await;
            let row4 = sqlx::query("SELECT id FROM markets WHERE market_id = $1")
                .bind(derived)
                .fetch_optional(&state.db_pool)
                .await
                .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
            mid = match row4 { Some(r4) => r4.try_get("id").unwrap_or(0), None => 0 };
        }
        mid
    } else { 0 };
    tracing::info!(target: "kmarket_backend", "create_frontend_position: resolved market_id={}", market_id);
    if market_id == 0 { return Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("MARKET_NOT_FOUND", "market_address not found"))); }
    let mut odds = (req.multiplier_bps as f64) / 10000.0;
    if req.selected_team == 1 { if let Some(bps) = req.odds_home_bps { odds = (bps as f64) / 10000.0; }}
    if req.selected_team == 2 { if let Some(bps) = req.odds_away_bps { odds = (bps as f64) / 10000.0; }}
    let option: i16 = if req.selected_team == 1 { 0 } else { 1 };
    // 幂等：优先使用 idempotency_key，其次使用交易签名；否则退化为当前时间戳
    let order_id: i64 = if let Some(key) = &req.idempotency_key {
        (xxhash_rust::xxh3::xxh3_64(key.as_bytes()) as i64).abs()
    } else if let Some(sig) = &req.transaction_signature {
        (xxhash_rust::xxh3::xxh3_64(sig.as_bytes()) as i64).abs()
    } else {
        chrono::Utc::now().timestamp_millis()
    };
    let repo = OrderRepository::new(state.db_pool.clone());
    // 幂等查重：若已存在同 order_id 的订单，则直接返回
    if let Ok(Some(existing)) = repo.find_by_order_id(order_id).await {
        return Ok(HttpResponse::Ok().json(ApiResponse::success(existing)));
    }
    let audit_detail = serde_json::json!({
        "actor": req.wallet_address,
        "market_id": market_id,
        "fixture_id": req.fixture_id,
        "market_address": req.market_address,
        "selected_team": req.selected_team,
        "amount": req.amount,
        "odds": odds,
        "multiplier_bps": req.multiplier_bps,
        "idempotency_key": req.idempotency_key,
        "transaction_signature": req.transaction_signature,
    });
    match repo.create_with_audit_detail(crate::repository::order_repo::CreateOrderRequest { order_id, user_id: user.id, market_id, amount: req.amount, odds, option }, audit_detail).await {
        Ok(order) => {
            // 写入签名与初始确认状态（若提供）
            if let Some(sig) = req.transaction_signature.as_ref() {
                let _ = sqlx::query("UPDATE orders SET transaction_signature = $1, confirmation_status = 'pending' WHERE id = $2")
                    .bind(sig)
                    .bind(order.id)
                    .execute(&state.db_pool)
                    .await;
            }
            // 写入 x402 网关字段（优先 X-PAYMENT，其次请求体 payment_intent_id）
            if matches!(req.gateway.as_deref(), Some("x402")) {
                let mut intent_id: Option<String> = None;
                if let Some(h) = http_req.headers().get("X-PAYMENT") {
                    let v = h.to_str().unwrap_or("");
                    if !v.is_empty() { intent_id = Some(v.to_string()); }
                }
                if intent_id.is_none() { intent_id = req.payment_intent_id.clone(); }
                if let Some(pid) = intent_id {
                    let _ = sqlx::query("UPDATE orders SET gateway = 'x402', payment_intent_id = $1 WHERE id = $2")
                        .bind(pid)
                        .bind(order.id)
                        .execute(&state.db_pool)
                        .await;
                    let _ = sqlx::query("UPDATE orders SET confirmation_status = 'confirmed' WHERE id = $1")
                        .bind(order.id)
                        .execute(&state.db_pool)
                        .await;
                }
            }
            Ok(HttpResponse::Ok().json(ApiResponse::success(order)))
        },
        Err(e) => Ok(HttpResponse::InternalServerError().json(ApiResponse::<()>::error("ORDER_CREATE_FAILED", &format!("{}", e))))
    }
}

#[derive(Deserialize)]
pub struct CloseFrontendPositionRequest { pub position_id: i64, pub wallet_address: Option<String>, pub close_price: Option<f64> }

pub async fn close_frontend_position(state: web::Data<AppState>, body: web::Json<CloseFrontendPositionRequest>) -> Result<HttpResponse> {
    let req = body.into_inner();
    if req.position_id <= 0 { return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("INVALID_ARGS", "position_id required"))); }
    let order = sqlx::query("SELECT id, version, amount::DOUBLE PRECISION as amount FROM orders WHERE id = $1")
        .bind(req.position_id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    if order.is_none() { return Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("POSITION_NOT_FOUND", "position not found"))); }
    let row = order.unwrap();
    let version: i32 = row.try_get("version").unwrap_or(0);
    let amount: f64 = row.try_get("amount").unwrap_or(0.0);
    let mut close_price = req.close_price.unwrap_or(amount);
    let unit = std::env::var("AMOUNT_UNIT").unwrap_or_else(|_| "decimal".to_string());
    if unit == "atomic" {
        let decimals = std::env::var("AMOUNT_DECIMALS").ok().and_then(|s| s.parse::<u32>().ok()).unwrap_or(9);
        let scale = 10f64.powi(decimals as i32);
        close_price = close_price / scale;
    }
    let close_pnl = close_price - amount;
    let repo = OrderRepository::new(state.db_pool.clone());
    let audit_detail = serde_json::json!({
        "actor": req.wallet_address,
        "position_id": req.position_id,
        "close_price": close_price,
        "close_pnl": close_pnl,
    });
    match repo.cancel_with_close_fields(req.position_id, version, Some(close_price), Some(close_pnl), audit_detail).await {
        Ok(updated) => Ok(HttpResponse::Ok().json(ApiResponse::success(updated))),
        Err(e) => Ok(HttpResponse::InternalServerError().json(ApiResponse::<()>::error("POSITION_CLOSE_FAILED", &format!("{}", e))))
    }
}

#[derive(Deserialize)]
pub struct ResolveMarketCompat { pub market_address: Option<String>, pub fixture_id: Option<i64>, pub result: i16, pub resolved_at: Option<chrono::DateTime<chrono::Utc>> }

pub async fn resolve_market_compat(state: web::Data<AppState>, body: web::Json<ResolveMarketCompat>) -> Result<HttpResponse> {
    let req = body.into_inner();
    let mut internal_id: i64 = 0;
    if let Some(fid) = req.fixture_id { let row = sqlx::query("SELECT id FROM markets WHERE market_id = $1").bind(fid).fetch_optional(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?; internal_id = row.and_then(|r| r.try_get("id").ok()).unwrap_or(0); }
    if internal_id == 0 {
        if let Some(addr) = req.market_address.as_ref() {
            let row = sqlx::query("SELECT id FROM markets WHERE market_address = $1").bind(addr).fetch_optional(&state.db_pool).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?; internal_id = row.and_then(|r| r.try_get("id").ok()).unwrap_or(0);
        }
    }
    if internal_id == 0 { return Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("MARKET_NOT_FOUND", "market not found"))); }
    // 直接执行结算与批量订单结算（兼容端，无需管理员认证）
    let resolved_at = req.resolved_at.unwrap_or_else(|| chrono::Utc::now());
    let mut tx = state.db_pool.begin().await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let _ = sqlx::query("UPDATE markets SET status = 'settled', winning_option = $1, resolved_at = $2 WHERE id = $3")
        .bind(req.result)
        .bind(resolved_at)
        .bind(internal_id)
        .execute(&mut *tx)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let ords = sqlx::query("SELECT id, user_id, amount, odds, option FROM orders WHERE market_id = $1 AND status = 'placed'")
        .bind(internal_id)
        .fetch_all(&mut *tx)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    let mut settled_count: i64 = 0;
    let mut total_pnl: f64 = 0.0;
    for r in ords {
        let oid: i64 = r.try_get("id").unwrap_or_default();
        let uid: i64 = r.try_get("user_id").unwrap_or_default();
        let amount_dec: bigdecimal::BigDecimal = r.try_get("amount").unwrap_or_else(|_| bigdecimal::BigDecimal::from(0));
        let amount = amount_dec.to_f64().unwrap_or(0.0);
        let odds_dec: bigdecimal::BigDecimal = r.try_get("odds").unwrap_or_else(|_| bigdecimal::BigDecimal::from(1));
        let odds = odds_dec.to_f64().unwrap_or(1.0);
        let option: i16 = r.try_get("option").unwrap_or(0);
        let is_win = req.result == option;
        let close_price = if is_win { amount * odds } else { 0.0 };
        let close_pnl = close_price - amount;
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
        settled_count += 1;
        total_pnl += close_pnl;
    }
    tx.commit().await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"id": internal_id, "status": "settled", "settled_orders": settled_count, "total_pnl": total_pnl}))))
}

#[derive(Deserialize)]
pub struct ClaimPositionCompat { pub order_id: Option<i64>, pub wallet_address: String, pub payout: Option<f64>, pub transaction_signature: Option<String> }

pub async fn claim_position_compat(state: web::Data<AppState>, body: web::Json<ClaimPositionCompat>) -> Result<HttpResponse> {
    let req = body.into_inner();
    let oid = req.order_id.unwrap_or(0);
    let _ = sqlx::query("INSERT INTO audit_logs (action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4)")
        .bind("compat.position_claim")
        .bind("orders")
        .bind(oid)
        .bind(serde_json::json!({"wallet_address": req.wallet_address, "payout": req.payout, "transaction_signature": req.transaction_signature}))
        .execute(&state.db_pool)
        .await;
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"order_id": oid, "claimed": true}))))
}
