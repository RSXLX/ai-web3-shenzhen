use actix_web::{web, HttpResponse, Result};
use serde::{Deserialize, Serialize};
use crate::state::AppState;
use crate::repository::order_repo::{OrderRepository, CreateOrderRequest};
use crate::utils::response::ApiResponse;
use crate::utils::odds_validator::{OddsValidator, OddsValidationRequest, OrderType};
use crate::utils::errors::{ApiErrorCode, ApiError};

use ethers::core::types::U256;
use crate::onchain::eth::{EthConfig, KmarkTokenService, parse_evm_address, PredictionMarketCalls};
use sqlx::Row;
use crate::onchain::tx_worker::RelayerTask;
use ethers::abi::AbiEncode;
use ethers::types::Bytes;
use std::str::FromStr;

#[derive(Deserialize)]
pub struct CreateOrderBody {
    pub order_id: i64,
    pub user_id: i64,
    pub market_id: i64,
    pub amount: f64,
    pub odds: f64,
    pub odds_ts: Option<i64>,           // 用户获取赔率的时间戳（毫秒）
    pub option: i16,
    pub signature: String,
    pub order_type: Option<String>,     // "market" | "limit"，默认 "market"
    pub limit_odds: Option<f64>,        // 限价单目标赔率
}

/// 按钱包地址创建订单（前端友好接口）
#[derive(Deserialize)]
pub struct CreateOrderByAddressBody {
    pub wallet_address: String,         // 用户钱包地址
    pub market_id: i64,
    pub amount: f64,
    pub odds: f64,
    pub odds_ts: Option<i64>,
    pub option: i16,                    // 1=主队, 2=客队
    pub signature: String,
    pub order_type: Option<String>,
    pub limit_odds: Option<f64>,
}

/// 签名消息模板请求
#[derive(Deserialize)]
pub struct SignMessageQuery {
    pub market_id: i64,
    pub amount: f64,
    pub option: i16,
    pub wallet_address: String,
}

/// 签名消息模板响应
#[derive(Serialize)]
pub struct SignMessageResponse {
    pub message: String,
    pub nonce: String,
    pub expires_at: i64,
}


pub async fn create_order(
    state: web::Data<AppState>,
    body: web::Json<CreateOrderBody>,
) -> Result<HttpResponse> {
    tracing::info!("create_order: checking user_id={}", body.user_id);
    
    // 0. 解析订单类型
    let order_type_str = body.order_type.as_deref().unwrap_or("market");
    let order_type = OrderType::from_str(order_type_str)
        .map_err(|e| actix_web::error::ErrorBadRequest(format!("Invalid order type: {}", e)))?;
    
    // 1. Check user exists & get address
    let user_addr_str: Option<String> = sqlx::query_scalar("SELECT address FROM users WHERE id = $1")
        .bind(body.user_id)
        .fetch_optional(&state.db_pool)
        .await
        .map_err(|e| actix_web::error::ErrorBadRequest(format!("DB error: {}", e)))?;

    tracing::info!("create_order: user check result: {:?}", user_addr_str);

    let user_addr_str = user_addr_str.ok_or_else(|| actix_web::error::ErrorBadRequest("User not found"))?;
    let user_addr = ethers::types::Address::from_str(&user_addr_str)
        .map_err(|_| actix_web::error::ErrorInternalServerError("Invalid user address in DB"))?;

    let amount_wei = U256::from((body.amount * 1e18) as u64);
    if let Err(e) = state.chain_service.verify_user_funds(user_addr, amount_wei).await {
        tracing::warn!("Order rejected due to insufficient funds: {:?}", e);
        return Err(actix_web::error::ErrorBadRequest(format!("Insufficient funds: {}", e)));
    }

    // 2. 赔率校验
    let validator = OddsValidator::new(state.db_pool.clone());
    let validation_req = OddsValidationRequest {
        market_id: body.market_id,
        option: body.option as u8,
        submitted_odds: body.odds,
        submitted_ts: body.odds_ts,
        order_type: order_type.clone(),
        limit_odds: body.limit_odds,
    };
    
    let validation_result = validator.validate(&validation_req).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(format!("Odds validation error: {}", e)))?;
    
    if !validation_result.is_valid {
        tracing::warn!(
            "Order rejected due to odds validation failure: {:?}",
            validation_result.rejection_reason
        );
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            "ODDS_VALIDATION_FAILED",
            &validation_result.rejection_reason.unwrap_or_else(|| "Invalid odds".to_string()),
        )));
    }
    
    tracing::info!(
        "Odds validation passed: submitted={}, validated={}, deviation={}bps",
        body.odds, validation_result.validated_odds, validation_result.deviation_bps
    );

    // 3. Create in DB (Status: placed, Onchain: PENDING)
    let repo = OrderRepository::new(state.db_pool.clone());
    let order = repo.create_with_audit(CreateOrderRequest {
        order_id: body.order_id,
        user_id: body.user_id,
        market_id: body.market_id,
        amount: body.amount,
        odds: validation_result.validated_odds,  // 使用验证后的赔率
        option: body.option,
        signature: body.signature.clone(),
    }).await.map_err(|e| actix_web::error::ErrorBadRequest(e))?;
    
    // 4. 更新订单的赔率校验字段
    sqlx::query(
        r#"UPDATE orders 
           SET order_type = $1, 
               submitted_odds = $2, 
               validated_odds = $3, 
               odds_tick_id = $4, 
               odds_tick_ts = $5,
               limit_odds = $6
           WHERE id = $7"#
    )
    .bind(order_type.as_str())
    .bind(body.odds)
    .bind(validation_result.validated_odds)
    .bind(validation_result.odds_tick_id)
    .bind(validation_result.odds_tick_ts)
    .bind(body.limit_odds)
    .bind(order.id)
    .execute(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(format!("Failed to update order validation fields: {}", e)))?;

    // 2. Construct Relayer Task
    let contract_addr = std::env::var("CONTRACT_ADDRESS").unwrap_or_else(|_| "0x0000000000000000000000000000000000000000".to_string());
    
    let signature_bytes = Bytes::from_str(&body.signature)
        .map_err(|_| actix_web::error::ErrorBadRequest("Invalid signature format"))?;

    // placeOrder(marketId, option, amount, odds, signature)
    // Scale amount by 1e18 (assuming KMARK has 18 decimals)
    // Scale odds by 100 (assuming 2 decimals)
    let call = PredictionMarketCalls::PlaceOrder(crate::onchain::eth::PlaceOrderCall {
        market_id: U256::from(body.market_id),
        option: body.option as u8,
        amount: U256::from((body.amount * 1e18) as u64),
        odds: U256::from((body.odds * 100.0) as u64),
        signature: signature_bytes,
    });

    let data_vec = call.encode();
    let data_hex = format!("0x{}", hex::encode(data_vec));

    let task = RelayerTask {
        task_id: uuid::Uuid::new_v4().to_string(),
        order_id: order.order_id.to_string(),
        relayer_address: "".to_string(), // Worker will pick
        to: contract_addr,
        data: data_hex,
        value: "0x0".to_string(),
        gas_limit: Some(500000), 
        nonce: None,
        priority: 0,
        retry_count: 0,
        created_at: chrono::Utc::now().timestamp(),
    };

    // 3. Push to Channel
    if let Err(e) = state.tx_sender.send(task).await {
        tracing::error!("Failed to send task to channel: {}", e);
        // If sending to channel fails, we should probably mark the order as failed or log it for recovery.
        // For now, logging is enough as the recovery process (not yet implemented) should pick up PENDING orders.
        // Or we can return error to user. But the order is already in DB.
        // Let's assume we return success but log error, and recovery will handle it.
        // Or better: since this is critical, we should fail the request if we can't enqueue.
        // But since we already committed the DB transaction, we can't easily rollback here without another DB call.
        // Given requirement "ensure atomicity (DB first)", we accept the risk of channel failure.
        // We could delete the order, but that might fail too.
        // A background recovery worker is the robust solution.
        // For now, we return 500.
        return Err(actix_web::error::ErrorInternalServerError("Failed to submit order task"));
    }

    // 4. Return Accepted
    Ok(HttpResponse::Accepted().json(ApiResponse::success(serde_json::json!({
        "order_id": order.order_id,
        "status": "pending_submission",
        "message": "Order accepted and queued for submission"
    }))))
}

#[derive(Deserialize)]
pub struct AddressPath { pub address: String }

pub async fn get_user_orders(state: web::Data<AppState>, path: web::Path<AddressPath>) -> Result<HttpResponse> {
    let repo = OrderRepository::new(state.db_pool.clone());
    let orders = repo.get_user_orders_by_address(&path.address).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(orders)))
}

pub async fn get_user_stats(state: web::Data<AppState>, path: web::Path<AddressPath>) -> Result<HttpResponse> {
    let addr = path.address.trim().to_ascii_lowercase();
    if addr.is_empty() {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()> ::error("INVALID_ARGS", "wallet_address required")));
    }
    let row = sqlx::query(
        r#"
        SELECT
            COUNT(*) FILTER (WHERE o.status = 'placed') AS placed,
            COUNT(*) FILTER (WHERE o.status = 'cancelled') AS cancelled,
            COUNT(*) FILTER (WHERE o.status = 'settled') AS settled,
            COALESCE(SUM(o.amount) FILTER (WHERE o.status = 'placed'), 0)::TEXT AS amount_placed,
            COALESCE(SUM(o.amount) FILTER (WHERE o.status = 'settled'), 0)::TEXT AS amount_settled,
            COUNT(*) FILTER (WHERE o.status = 'settled' AND COALESCE(o.close_pnl, 0) > 0) AS won_positions,
            COUNT(*) FILTER (WHERE o.status = 'settled' AND COALESCE(o.close_pnl, 0) <= 0) AS lost_positions,
            COALESCE(SUM(o.amount), 0)::DOUBLE PRECISION AS total_volume,
            COALESCE(SUM(o.close_pnl), 0)::DOUBLE PRECISION AS total_pnl,
            0.0::DOUBLE PRECISION AS total_fees_paid,
            CASE WHEN COUNT(*) = 0 THEN 0.0
                 ELSE (COUNT(*) FILTER (WHERE o.status = 'settled' AND COALESCE(o.close_pnl, 0) > 0))::DOUBLE PRECISION / COUNT(*)::DOUBLE PRECISION
            END AS win_rate
        FROM orders o
        JOIN users u ON u.id = o.user_id
        WHERE LOWER(u.address) = LOWER($1)
        "#
    )
    .bind(&addr)
    .fetch_one(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let stats = serde_json::json!({
        "placed": row.try_get::<i64, _>("placed").unwrap_or(0),
        "cancelled": row.try_get::<i64, _>("cancelled").unwrap_or(0),
        "settled": row.try_get::<i64, _>("settled").unwrap_or(0),
        "amount_placed": row.try_get::<String, _>("amount_placed").unwrap_or_else(|_| "0".into()),
        "amount_settled": row.try_get::<String, _>("amount_settled").unwrap_or_else(|_| "0".into()),
        "won_positions": row.try_get::<i64, _>("won_positions").unwrap_or(0),
        "lost_positions": row.try_get::<i64, _>("lost_positions").unwrap_or(0),
        "total_volume": row.try_get::<f64, _>("total_volume").unwrap_or(0.0),
        "total_pnl": row.try_get::<f64, _>("total_pnl").unwrap_or(0.0),
        "total_fees_paid": row.try_get::<f64, _>("total_fees_paid").unwrap_or(0.0),
        "win_rate": row.try_get::<f64, _>("win_rate").unwrap_or(0.0),
    });
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({ "stats": stats }))))
}

#[derive(Deserialize)]
pub struct StatsQuery { pub wallet_address: Option<String> }

pub async fn get_user_stats_by_query(state: web::Data<AppState>, query: web::Query<StatsQuery>) -> Result<HttpResponse> {
    let addr_raw = query.wallet_address.clone().unwrap_or_default();
    let addr = addr_raw.trim().to_ascii_lowercase();
    if addr.is_empty() {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()> ::error("INVALID_ARGS", "wallet_address required")));
    }
    let row = sqlx::query(
        r#"
        SELECT
            COUNT(*) FILTER (WHERE o.status = 'placed') AS placed,
            COUNT(*) FILTER (WHERE o.status = 'cancelled') AS cancelled,
            COUNT(*) FILTER (WHERE o.status = 'settled') AS settled,
            COALESCE(SUM(o.amount) FILTER (WHERE o.status = 'placed'), 0)::TEXT AS amount_placed,
            COALESCE(SUM(o.amount) FILTER (WHERE o.status = 'settled'), 0)::TEXT AS amount_settled,
            COUNT(*) FILTER (WHERE o.status = 'settled' AND COALESCE(o.close_pnl, 0) > 0) AS won_positions,
            COUNT(*) FILTER (WHERE o.status = 'settled' AND COALESCE(o.close_pnl, 0) <= 0) AS lost_positions,
            COALESCE(SUM(o.amount), 0)::DOUBLE PRECISION AS total_volume,
            COALESCE(SUM(o.close_pnl), 0)::DOUBLE PRECISION AS total_pnl,
            0.0::DOUBLE PRECISION AS total_fees_paid,
            CASE WHEN COUNT(*) = 0 THEN 0.0
                 ELSE (COUNT(*) FILTER (WHERE o.status = 'settled' AND COALESCE(o.close_pnl, 0) > 0))::DOUBLE PRECISION / COUNT(*)::DOUBLE PRECISION
            END AS win_rate
        FROM orders o
        JOIN users u ON u.id = o.user_id
        WHERE LOWER(u.address) = LOWER($1)
        "#
    )
    .bind(&addr)
    .fetch_one(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;

    let stats = serde_json::json!({
        "placed": row.try_get::<i64, _>("placed").unwrap_or(0),
        "cancelled": row.try_get::<i64, _>("cancelled").unwrap_or(0),
        "settled": row.try_get::<i64, _>("settled").unwrap_or(0),
        "amount_placed": row.try_get::<String, _>("amount_placed").unwrap_or_else(|_| "0".into()),
        "amount_settled": row.try_get::<String, _>("amount_settled").unwrap_or_else(|_| "0".into()),
        "won_positions": row.try_get::<i64, _>("won_positions").unwrap_or(0),
        "lost_positions": row.try_get::<i64, _>("lost_positions").unwrap_or(0),
        "total_volume": row.try_get::<f64, _>("total_volume").unwrap_or(0.0),
        "total_pnl": row.try_get::<f64, _>("total_pnl").unwrap_or(0.0),
        "total_fees_paid": row.try_get::<f64, _>("total_fees_paid").unwrap_or(0.0),
        "win_rate": row.try_get::<f64, _>("win_rate").unwrap_or(0.0),
    });
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({ "stats": stats }))))
}

#[derive(Deserialize)]
pub struct OrderPath { pub id: i64 }

pub async fn get_order(state: web::Data<AppState>, path: web::Path<OrderPath>) -> Result<HttpResponse> {
    let repo = OrderRepository::new(state.db_pool.clone());
    let id = path.id;
    // translate id->order_id if necessary by lookup; here assume id as order_id for simplicity if not found by id
    let found = sqlx::query_as::<_, crate::models::order::Order>(
        r#"SELECT id, order_id, user_id, market_id, amount::TEXT as amount, odds::TEXT as odds,
            option, status, version, created_at, updated_at, signature, onchain_status FROM orders WHERE id = $1"#
    )
    .bind(id)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    match found {
        Some(order) => Ok(HttpResponse::Ok().json(ApiResponse::success(order))),
        None => Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("NOT_FOUND", "order not found"))),
    }
}

#[derive(Deserialize)]
pub struct UpdateOrderStatusBody { pub expected_version: i32, pub status: String }

pub async fn update_order_status(state: web::Data<AppState>, path: web::Path<OrderPath>, body: web::Json<UpdateOrderStatusBody>) -> Result<HttpResponse> {
    let id = path.id;
    let new_status = match body.status.as_str() {
        "placed" => crate::models::order::OrderStatus::Placed,
        "cancelled" => crate::models::order::OrderStatus::Cancelled,
        "settled" => crate::models::order::OrderStatus::Settled,
        _ => return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("INVALID_STATUS", "Unknown status"))),
    };
    let repo = OrderRepository::new(state.db_pool.clone());
    let updated = repo.update_status_with_version(id, body.expected_version, new_status)
        .await
        .map_err(|e| actix_web::error::ErrorConflict(e))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(updated)))
}

pub async fn delete_order(state: web::Data<AppState>, path: web::Path<OrderPath>) -> Result<HttpResponse> {
    let id = path.id;
    let repo = OrderRepository::new(state.db_pool.clone());
    repo.delete_by_id(id).await
        .map_err(|e| actix_web::error::ErrorNotFound(e))?;
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({"deleted": true, "id": id}))))
}

#[derive(Deserialize)]
pub struct ClaimOrderBody { pub wallet_address: String }

/// 异步化的订单奖励领取接口
/// 不再同步等待链上确认，而是创建 payout_claim 记录并立即返回
/// 由 payout_worker 后台处理实际的链上 mint 操作
pub async fn claim_order(state: web::Data<AppState>, path: web::Path<OrderPath>, body: web::Json<ClaimOrderBody>) -> Result<HttpResponse> {
    use crate::repository::payout_repo;
    
    let id = path.id;
    let requested_wallet = body.wallet_address.trim().to_string();
    
    if requested_wallet.is_empty() {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("INVALID_ARGS", "wallet_address required")));
    }
    
    // 1. 查询订单信息
    let row = sqlx::query(
        r#"SELECT o.id, o.status, o.close_pnl::DOUBLE PRECISION AS close_pnl, 
                  o.is_claimed, u.address AS user_address 
           FROM orders o 
           JOIN users u ON u.id = o.user_id 
           WHERE o.id = $1"#
    )
    .bind(id)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    if row.is_none() {
        return Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("NOT_FOUND", "order not found")));
    }
    
    let r = row.unwrap();
    let status: String = r.try_get("status").unwrap_or_else(|_| "placed".to_string());
    let close_pnl: f64 = r.try_get("close_pnl").unwrap_or(0.0);
    let claimed: Option<bool> = r.try_get("is_claimed").ok();
    let owner_wallet: String = r.try_get("user_address").unwrap_or_else(|_| String::new());
    
    // 2. 验证：已领取
    if claimed.unwrap_or(false) {
        return Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
            "id": id,
            "claimed": true,
            "message": "Already claimed"
        }))));
    }
    
    // 3. 验证：必须是已结算的订单
    if status.to_ascii_lowercase() != "settled" {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("INVALID_STATUS", "Order must be settled first")));
    }
    
    // 4. 验证：必须有盈利
    if close_pnl <= 0.0 {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("NO_PROFIT", "No profit to claim")));
    }
    
    // 5. 验证：钱包地址匹配
    if owner_wallet.is_empty() {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("OWNER_WALLET_MISSING", "Order owner wallet missing")));
    }
    
    if owner_wallet.trim().to_ascii_lowercase() != requested_wallet.trim().to_ascii_lowercase() {
        return Ok(HttpResponse::Unauthorized().json(ApiResponse::<()>::error("NOT_ORDER_OWNER", "Wallet address does not match order owner")));
    }
    
    // 6. 检查是否已存在 payout_claim
    if let Ok(Some(existing_claim)) = payout_repo::get_claim_by_order_id(&state.db_pool, id).await {
        return Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
            "claimId": existing_claim.id,
            "status": existing_claim.status,
            "txHash": existing_claim.tx_hash,
            "message": "Claim request already exists"
        }))));
    }
    
    // 7. 创建 payout_claim 记录
    let amount_wei = ((close_pnl * 1e18) as u128).to_string();
    
    let claim = payout_repo::create_claim(&state.db_pool, id, &requested_wallet, &amount_wei)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(format!("Failed to create payout claim: {}", e)))?;
    
    tracing::info!(
        "Created payout claim {} for order {} (amount: {} KMARK)",
        claim.id,
        id,
        close_pnl
    );
    
    // 8. 立即返回，后台处理
    Ok(HttpResponse::Accepted().json(ApiResponse::success(serde_json::json!({
        "claimId": claim.id,
        "status": "pending",
        "message": "Claim request submitted successfully. Processing in background.",
        "estimatedTime": "30-60 seconds"
    }))))
}

/// 查询订单的 payout claim 状态
pub async fn get_claim_status(state: web::Data<AppState>, path: web::Path<OrderPath>) -> Result<HttpResponse> {
    use crate::repository::payout_repo;
    
    let order_id = path.id;
    
    let claim = payout_repo::get_claim_by_order_id(&state.db_pool, order_id)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    match claim {
        Some(c) => Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
            "claimId": c.id,
            "orderId": c.order_id,
            "status": c.status,
            "txHash": c.tx_hash,
            "error": c.error,
            "createdAt": c.created_at,
            "updatedAt": c.updated_at
        })))),
        None => Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error("NOT_FOUND", "No claim found for this order")))
    }
}

// ============================================
// 新增：按地址创建订单（前端友好接口）
// ============================================

/// 获取下注签名消息模板
/// GET /api/v1/orders/sign-message?market_id=1&amount=100&option=1&wallet_address=0x...
pub async fn get_sign_message_template(
    query: web::Query<SignMessageQuery>,
) -> Result<HttpResponse> {
    let wallet_address = query.wallet_address.trim().to_lowercase();
    
    // 验证地址格式
    if wallet_address.len() != 42 || !wallet_address.starts_with("0x") {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            ApiErrorCode::InvalidAddress.code(),
            ApiErrorCode::InvalidAddress.message(),
        )));
    }
    
    // 验证金额
    if query.amount <= 0.0 {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            ApiErrorCode::InvalidAmount.code(),
            ApiErrorCode::InvalidAmount.message(),
        )));
    }
    
    // 验证选项
    if query.option != 1 && query.option != 2 {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            ApiErrorCode::InvalidArgs.code(),
            "option must be 1 (home) or 2 (away)",
        )));
    }
    
    let nonce = uuid::Uuid::new_v4().to_string();
    let now = chrono::Utc::now();
    let expires_at = now + chrono::Duration::minutes(5);
    
    // 构建标准化签名消息
    let message = format!(
        "KMarket Order Signature\n\nAction: Place Bet\nMarket ID: {}\nAmount: {} KMARK\nOption: {}\nWallet: {}\nNonce: {}\nExpires: {}",
        query.market_id,
        query.amount,
        if query.option == 1 { "Home" } else { "Away" },
        wallet_address,
        nonce,
        expires_at.to_rfc3339()
    );
    
    Ok(HttpResponse::Ok().json(ApiResponse::success(SignMessageResponse {
        message,
        nonce,
        expires_at: expires_at.timestamp(),
    })))
}

/// 按钱包地址创建订单
/// POST /api/v1/orders/address
pub async fn create_order_by_address(
    state: web::Data<AppState>,
    body: web::Json<CreateOrderByAddressBody>,
) -> Result<HttpResponse> {
    let wallet_address = body.wallet_address.trim().to_lowercase();
    
    tracing::info!("create_order_by_address: wallet={}", wallet_address);
    
    // 1. 验证地址格式
    if wallet_address.len() != 42 || !wallet_address.starts_with("0x") {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            ApiErrorCode::InvalidAddress.code(),
            ApiErrorCode::InvalidAddress.message(),
        )));
    }
    
    // 2. 验证金额
    if body.amount <= 0.0 {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            ApiErrorCode::InvalidAmount.code(),
            ApiErrorCode::InvalidAmount.message(),
        )));
    }
    
    // 3. 查找或创建用户
    let user_row: Option<(i64,)> = sqlx::query_as(
        "SELECT id FROM users WHERE LOWER(address) = LOWER($1)"
    )
    .bind(&wallet_address)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(format!("DB error: {}", e)))?;
    
    let user_id = match user_row {
        Some((id,)) => id,
        None => {
            // 自动创建用户
            let new_user: (i64,) = sqlx::query_as(
                "INSERT INTO users (address, status, version) VALUES ($1, 'active', 1) RETURNING id"
            )
            .bind(&wallet_address)
            .fetch_one(&state.db_pool)
            .await
            .map_err(|e| actix_web::error::ErrorInternalServerError(format!("Failed to create user: {}", e)))?;
            new_user.0
        }
    };
    
    tracing::info!("create_order_by_address: user_id={}", user_id);
    
    // 4. 生成订单 ID（时间戳 + 随机数）
    let order_id = chrono::Utc::now().timestamp_millis();
    
    // 5. 解析订单类型
    let order_type_str = body.order_type.as_deref().unwrap_or("market");
    let order_type = OrderType::from_str(order_type_str)
        .map_err(|e| actix_web::error::ErrorBadRequest(format!("Invalid order type: {}", e)))?;
    
    // 6. 验证用户余额
    let user_addr = ethers::types::Address::from_str(&wallet_address)
        .map_err(|_| actix_web::error::ErrorBadRequest(ApiErrorCode::InvalidAddress.message()))?;
    
    let amount_wei = U256::from((body.amount * 1e18) as u64);
    if let Err(e) = state.chain_service.verify_user_funds(user_addr, amount_wei).await {
        tracing::warn!("Order rejected due to insufficient funds: {:?}", e);
        return Ok(HttpResponse::UnprocessableEntity().json(ApiResponse::<()>::error(
            ApiErrorCode::InsufficientFunds.code(),
            &format!("{}: {}", ApiErrorCode::InsufficientFunds.message(), e),
        )));
    }
    
    // 7. 赔率校验
    let validator = OddsValidator::new(state.db_pool.clone());
    let validation_req = OddsValidationRequest {
        market_id: body.market_id,
        option: body.option as u8,
        submitted_odds: body.odds,
        submitted_ts: body.odds_ts,
        order_type: order_type.clone(),
        limit_odds: body.limit_odds,
    };
    
    let validation_result = validator.validate(&validation_req).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(format!("Odds validation error: {}", e)))?;
    
    if !validation_result.is_valid {
        tracing::warn!(
            "Order rejected due to odds validation failure: {:?}",
            validation_result.rejection_reason
        );
        return Ok(HttpResponse::UnprocessableEntity().json(ApiResponse::<()>::error(
            ApiErrorCode::OddsValidationFailed.code(),
            &validation_result.rejection_reason.unwrap_or_else(|| ApiErrorCode::OddsValidationFailed.message().to_string()),
        )));
    }
    
    tracing::info!(
        "Odds validation passed: submitted={}, validated={}, deviation={}bps",
        body.odds, validation_result.validated_odds, validation_result.deviation_bps
    );
    
    // 8. 创建订单
    let repo = OrderRepository::new(state.db_pool.clone());
    let order = repo.create_with_audit(CreateOrderRequest {
        order_id,
        user_id,
        market_id: body.market_id,
        amount: body.amount,
        odds: validation_result.validated_odds,
        option: body.option,
        signature: body.signature.clone(),
    }).await.map_err(|e| actix_web::error::ErrorBadRequest(format!("{}", e)))?;
    
    // 9. 更新订单的赔率校验字段
    sqlx::query(
        r#"UPDATE orders 
           SET order_type = $1, 
               submitted_odds = $2, 
               validated_odds = $3, 
               odds_tick_id = $4, 
               odds_tick_ts = $5,
               limit_odds = $6
           WHERE id = $7"#
    )
    .bind(order_type.as_str())
    .bind(body.odds)
    .bind(validation_result.validated_odds)
    .bind(validation_result.odds_tick_id)
    .bind(validation_result.odds_tick_ts)
    .bind(body.limit_odds)
    .bind(order.id)
    .execute(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(format!("Failed to update order validation fields: {}", e)))?;
    
    // 10. 构建链上交易任务
    let contract_addr = std::env::var("CONTRACT_ADDRESS")
        .unwrap_or_else(|_| "0x0000000000000000000000000000000000000000".to_string());
    
    let signature_bytes = Bytes::from_str(&body.signature)
        .map_err(|_| actix_web::error::ErrorBadRequest(ApiErrorCode::InvalidSignature.message()))?;
    
    let call = PredictionMarketCalls::PlaceOrder(crate::onchain::eth::PlaceOrderCall {
        market_id: U256::from(body.market_id),
        option: body.option as u8,
        amount: U256::from((body.amount * 1e18) as u64),
        odds: U256::from((body.odds * 100.0) as u64),
        signature: signature_bytes,
    });
    
    let data_vec = call.encode();
    let data_hex = format!("0x{}", hex::encode(data_vec));
    
    let task = RelayerTask {
        task_id: uuid::Uuid::new_v4().to_string(),
        order_id: order.order_id.to_string(),
        relayer_address: "".to_string(),
        to: contract_addr,
        data: data_hex,
        value: "0x0".to_string(),
        gas_limit: Some(500000),
        nonce: None,
        priority: 0,
        retry_count: 0,
        created_at: chrono::Utc::now().timestamp(),
    };
    
    // 11. 推送到交易队列
    if let Err(e) = state.tx_sender.send(task).await {
        tracing::error!("Failed to send task to channel: {}", e);
        return Ok(HttpResponse::InternalServerError().json(ApiResponse::<()>::error(
            ApiErrorCode::InternalError.code(),
            "Failed to submit order task",
        )));
    }
    
    // 12. 返回成功响应
    Ok(HttpResponse::Accepted().json(ApiResponse::success(serde_json::json!({
        "orderId": order.order_id,
        "userId": user_id,
        "status": "pending_submission",
        "message": "Order accepted and queued for submission"
    }))))
}
