use actix_web::{web, HttpResponse, Result};
use serde::{Deserialize, Serialize};
use crate::state::AppState;
use crate::repository::order_repo::{OrderRepository, CreateOrderRequest};
use crate::repository::user_repo::{get_kmark_balance, deduct_kmark_balance, check_balance_sufficient};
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
    pub leverage: Option<i32>,          // 杠杆倍数 (1-10)
    pub margin: Option<f64>,            // 保证金（用户实际投入）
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
        fixture_id: None,  // 旧API不使用fixture_id
        amount: body.amount,
        odds: validation_result.validated_odds,  // 使用验证后的赔率
        option: body.option,
        signature: body.signature.clone(),
        leverage: None,
        margin: None,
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

#[derive(Deserialize)]
pub struct PaginationParams {
    pub page: Option<i64>,
    pub page_size: Option<i64>,
    pub status: Option<String>,
}

pub async fn get_user_orders(
    state: web::Data<AppState>, 
    path: web::Path<AddressPath>,
    query: web::Query<PaginationParams>
) -> Result<HttpResponse> {
    let repo = OrderRepository::new(state.db_pool.clone());
    let page = query.page.unwrap_or(1);
    let limit = query.page_size.unwrap_or(20);
    
    let (orders, total) = repo.get_user_orders_paged(
        &path.address, 
        page, 
        limit, 
        query.status.clone()
    ).await.map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    Ok(HttpResponse::Ok().json(ApiResponse::success(serde_json::json!({
        "orders": orders,
        "total": total,
        "page": page,
        "page_size": limit
    }))))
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
    
    // 5.1 限价单边界条件校验
    if order_type == OrderType::Limit {
        let limit_odds = body.limit_odds.unwrap_or(0.0);
        
        // a) 目标赔率必须在当前赔率 ±50% 范围内
        let current_odds = body.odds;
        let min_odds = current_odds * 0.5;
        let max_odds = current_odds * 1.5;
        if limit_odds < min_odds || limit_odds > max_odds {
            return Ok(HttpResponse::UnprocessableEntity().json(ApiResponse::<()>::error(
                "LIMIT_ODDS_OUT_OF_RANGE",
                &format!("目标赔率 {:.2} 超出允许范围 [{:.2}, {:.2}]", limit_odds, min_odds, max_odds),
            )));
        }
        
        // b) 赔率边界 [1.01, 50.00]
        if limit_odds < 1.01 || limit_odds > 50.0 {
            return Ok(HttpResponse::UnprocessableEntity().json(ApiResponse::<()>::error(
                "LIMIT_ODDS_INVALID",
                &format!("目标赔率 {:.2} 必须在 [1.01, 50.00] 范围内", limit_odds),
            )));
        }
        
        // c) 单笔金额上限 10,000 KMARK
        if body.amount > 10000.0 {
            return Ok(HttpResponse::UnprocessableEntity().json(ApiResponse::<()>::error(
                "AMOUNT_EXCEEDS_LIMIT",
                "限价单单笔金额上限 10,000 KMARK",
            )));
        }
        
        tracing::info!(
            "Limit order validation passed: target_odds={:.2}, current_odds={:.2}, amount={:.2}",
            limit_odds, current_odds, body.amount
        );
    }
    
    // 6. 验证用户余额
    // 通过环境变量 USE_LOCAL_BALANCE 控制：
    // - true: 使用本地数据库余额（测试模式）
    // - false/不设置: 使用链上ABI查询余额（生产模式）
    let use_local_balance = std::env::var("USE_LOCAL_BALANCE")
        .map(|v| v.to_lowercase() == "true" || v == "1")
        .unwrap_or(false);
    
    let amount_wei_str = format!("{:.0}", body.amount * 1e18);
    
    if use_local_balance {
        // 测试模式：使用本地数据库余额
        let is_sufficient = check_balance_sufficient(&state.db_pool, &wallet_address, &amount_wei_str).await
            .map_err(|e| actix_web::error::ErrorInternalServerError(format!("Balance check error: {}", e)))?;
        
        if !is_sufficient {
            let current_balance = get_kmark_balance(&state.db_pool, &wallet_address).await
                .unwrap_or_else(|_| "0".to_string());
            tracing::warn!("[LOCAL_BALANCE] Order rejected: required={}, available={}", amount_wei_str, current_balance);
            return Ok(HttpResponse::UnprocessableEntity().json(ApiResponse::<()>::error(
                ApiErrorCode::InsufficientFunds.code(),
                &format!("{}: required {}, available {}", ApiErrorCode::InsufficientFunds.message(), amount_wei_str, current_balance),
            )));
        }
        tracing::info!("[LOCAL_BALANCE] Balance check passed for {}", wallet_address);
    } else {
        // 生产模式：使用链上ABI查询余额
        let user_addr = ethers::types::Address::from_str(&wallet_address)
            .map_err(|_| actix_web::error::ErrorBadRequest(ApiErrorCode::InvalidAddress.message()))?;
        
        // 安全计算金额：避免溢出，使用 u128 中转
        let amount_f64 = body.amount * 1e18;
        let amount_wei = if amount_f64 > u64::MAX as f64 {
            // 金额过大，使用字符串解析
            U256::from_dec_str(&amount_wei_str).unwrap_or(U256::MAX)
        } else {
            U256::from(amount_f64 as u64)
        };
        
        if let Err(e) = state.chain_service.verify_user_funds(user_addr, amount_wei).await {
            tracing::warn!("[ONCHAIN] Order rejected due to insufficient funds: {:?}", e);
            return Ok(HttpResponse::UnprocessableEntity().json(ApiResponse::<()>::error(
                ApiErrorCode::InsufficientFunds.code(),
                &format!("{}: {}", ApiErrorCode::InsufficientFunds.message(), e),
            )));
        }
        tracing::info!("[ONCHAIN] Balance check passed for {}", wallet_address);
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
    
    // 7.5. 查询市场的数据库ID（外键）和业务ID（链上结算）
    let market_row: Option<(i64, i64)> = sqlx::query_as(
        "SELECT id, market_id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1"
    )
    .bind(body.market_id)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(format!("Failed to query market: {}", e)))?;
    
    let (db_market_id, fixture_id) = match market_row {
        Some((db_id, mkt_id)) => (db_id, mkt_id),
        None => {
            tracing::warn!("Market not found: {}", body.market_id);
            return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error(
                "MARKET_NOT_FOUND",
                &format!("Market {} not found", body.market_id),
            )));
        }
    };
    
    tracing::info!("Market resolved: db_id={}, fixture_id={}", db_market_id, fixture_id);
    
    // 8. 创建订单
    let repo = OrderRepository::new(state.db_pool.clone());
    let order = repo.create_with_audit(CreateOrderRequest {
        order_id,
        user_id,
        market_id: db_market_id,  // 使用数据库ID满足外键约束
        fixture_id: Some(fixture_id),  // 业务ID用于链上结算
        amount: body.amount,
        odds: validation_result.validated_odds,
        option: body.option,
        signature: body.signature.clone(),
        leverage: body.leverage.map(|l| l as i16),
        margin: body.margin,
    }).await.map_err(|e| actix_web::error::ErrorBadRequest(format!("{}", e)))?;
    
    // 8.5. 扣减本地KMARK余额（仅测试模式）
    if use_local_balance {
        if let Err(e) = deduct_kmark_balance(&state.db_pool, &wallet_address, &amount_wei_str).await {
            tracing::error!("[LOCAL_BALANCE] Failed to deduct balance: {}", e);
        } else {
            tracing::info!("[LOCAL_BALANCE] Deducted {} KMARK from user {}", body.amount, wallet_address);
        }
    }
    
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

// ============================================
// Cash-Out 平仓 API
// ============================================

/// Cash-Out 报价请求
#[derive(Deserialize)]
pub struct CashOutQuoteQuery {
    pub wallet_address: Option<String>,
}

/// Cash-Out 报价响应
#[derive(Serialize)]
pub struct CashOutQuoteResponse {
    pub order_id: i64,
    pub entry_odds: f64,
    pub current_odds: f64,
    pub amount: f64,          // 名义价值（下注金额）
    pub margin: f64,          // 保证金
    pub leverage: i16,        // 杠杆
    pub cash_out_value: f64,  // 平仓可得金额
    pub profit: f64,          // 盈亏金额
    pub profit_rate: f64,     // 盈亏率（基于保证金）
    pub fee_rate: f64,        // 手续费率
    pub fee_amount: f64,      // 手续费金额
    pub valid_until: String,  // 报价有效期
}

/// 获取 Cash-Out 平仓报价
/// GET /api/v1/orders/{id}/cash-out-quote
pub async fn get_cash_out_quote(
    state: web::Data<AppState>,
    path: web::Path<i64>,
    query: web::Query<CashOutQuoteQuery>,
) -> Result<HttpResponse> {
    let order_id = path.into_inner();
    
    // 1. 获取订单信息
    let order_row = sqlx::query(r#"
        SELECT o.id, o.order_id, o.amount::DOUBLE PRECISION as amount, 
               o.odds::DOUBLE PRECISION as odds, o.option, o.market_id, o.user_id,
               o.leverage, o.margin::DOUBLE PRECISION as margin, o.status::TEXT as status,
               u.address as user_address
        FROM orders o
        JOIN users u ON o.user_id = u.id
        WHERE o.id = $1
    "#)
    .bind(order_id)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    let row = match order_row {
        Some(r) => r,
        None => return Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error(
            "ORDER_NOT_FOUND", "Order not found"
        ))),
    };
    
    // 2. 验证订单状态
    let status: String = row.try_get("status").unwrap_or_default();
    if status != "placed" {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            "INVALID_ORDER_STATUS", &format!("Order status is {}, only 'placed' orders can be cashed out", status)
        )));
    }
    
    // 3. 验证所有权（可选）
    if let Some(wallet) = &query.wallet_address {
        let user_address: String = row.try_get("user_address").unwrap_or_default();
        if !wallet.trim().eq_ignore_ascii_case(&user_address) {
            return Ok(HttpResponse::Forbidden().json(ApiResponse::<()>::error(
                "FORBIDDEN", "Not order owner"
            )));
        }
    }
    
    // 4. 获取当前实时赔率
    let market_id: i64 = row.try_get("market_id").unwrap_or(0);
    let option: i16 = row.try_get("option").unwrap_or(0);
    
    // 从 markets 表获取最新实时赔率（更可靠，模拟时已更新）
    let live_odds: Option<(i32, i32)> = sqlx::query_as(r#"
        SELECT live_odds_home_bps, live_odds_away_bps 
        FROM markets WHERE id = $1
    "#)
    .bind(market_id)
    .fetch_optional(&state.db_pool)
    .await
    .ok()
    .flatten();
    
    let current_odds: f64 = if let Some((home_bps, away_bps)) = live_odds {
        // 使用市场表中的实时赔率
        if option == 0 {
            home_bps as f64 / 10000.0
        } else {
            away_bps as f64 / 10000.0
        }
    } else {
        // 回退到入场赔率
        row.try_get::<f64, _>("odds").unwrap_or(1.0)
    };
    
    // 如果实时赔率为0或无效，使用入场赔率
    let current_odds = if current_odds <= 0.0 {
        row.try_get::<f64, _>("odds").unwrap_or(1.0)
    } else {
        current_odds
    };
    
    // 5. 计算平仓价值
    let amount: f64 = row.try_get("amount").unwrap_or(0.0);
    let entry_odds: f64 = row.try_get("odds").unwrap_or(1.0);
    let leverage: i16 = row.try_get("leverage").unwrap_or(1);
    let margin: f64 = row.try_get("margin").unwrap_or(amount);
    
    let fee_rate = 0.02;  // 2% 手续费
    
    // 平仓价值 = 保证金 × (当前赔率 / 入场赔率) × (1 - 手续费率)
    // 对于杠杆订单，盈亏按保证金计算
    let odds_ratio = current_odds / entry_odds;
    let raw_cash_out = margin * odds_ratio;
    let fee_amount = raw_cash_out * fee_rate;
    let cash_out_value = raw_cash_out - fee_amount;
    
    // 盈亏 = 平仓价值 - 保证金
    let profit = cash_out_value - margin;
    let profit_rate = if margin > 0.0 { profit / margin } else { 0.0 };
    
    // 6. 设置有效期（5秒）
    let valid_until = (chrono::Utc::now() + chrono::Duration::seconds(5)).to_rfc3339();
    
    Ok(HttpResponse::Ok().json(ApiResponse::success(CashOutQuoteResponse {
        order_id,
        entry_odds,
        current_odds,
        amount,
        margin,
        leverage,
        cash_out_value: (cash_out_value * 100.0).round() / 100.0,
        profit: (profit * 100.0).round() / 100.0,
        profit_rate,
        fee_rate,
        fee_amount: (fee_amount * 100.0).round() / 100.0,
        valid_until,
    })))
}

/// Cash-Out 执行请求
#[derive(Deserialize)]
pub struct ExecuteCashOutRequest {
    pub wallet_address: String,
    pub expected_value: f64,   // 预期平仓价值
    pub slippage_bps: i32,     // 滑点容忍度 (基点, 100 = 1%)
}

/// Cash-Out 执行响应
#[derive(Serialize)]
pub struct ExecuteCashOutResponse {
    pub order_id: i64,
    pub status: String,
    pub cash_out_value: f64,
    pub entry_odds: f64,
    pub exit_odds: f64,
    pub profit: f64,
    pub fee: f64,
    pub slippage: f64,
}

/// 执行 Cash-Out 平仓
/// POST /api/v1/orders/{id}/cash-out
pub async fn execute_cash_out(
    state: web::Data<AppState>,
    path: web::Path<i64>,
    body: web::Json<ExecuteCashOutRequest>,
) -> Result<HttpResponse> {
    let order_id = path.into_inner();
    let req = body.into_inner();
    
    // 1. 获取订单信息（同quote逻辑）
    let order_row = sqlx::query(r#"
        SELECT o.id, o.order_id, o.amount::DOUBLE PRECISION as amount, 
               o.odds::DOUBLE PRECISION as odds, o.option, o.market_id, o.user_id,
               o.leverage, o.margin::DOUBLE PRECISION as margin, o.status::TEXT as status,
               o.version, u.address as user_address
        FROM orders o
        JOIN users u ON o.user_id = u.id
        WHERE o.id = $1
    "#)
    .bind(order_id)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    let row = match order_row {
        Some(r) => r,
        None => return Ok(HttpResponse::NotFound().json(ApiResponse::<()>::error(
            "ORDER_NOT_FOUND", "Order not found"
        ))),
    };
    
    // 2. 验证订单状态
    let status: String = row.try_get("status").unwrap_or_default();
    if status != "placed" {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            "INVALID_ORDER_STATUS", &format!("Cannot cash out: order status is {}", status)
        )));
    }
    
    // 3. 验证所有权
    let user_address: String = row.try_get("user_address").unwrap_or_default();
    if !req.wallet_address.trim().eq_ignore_ascii_case(&user_address) {
        return Ok(HttpResponse::Forbidden().json(ApiResponse::<()>::error(
            "FORBIDDEN", "Not order owner"
        )));
    }
    
    // 4. 获取当前赔率并计算实际平仓价值
    let market_id: i64 = row.try_get("market_id").unwrap_or(0);
    let option: i16 = row.try_get("option").unwrap_or(0);
    let amount: f64 = row.try_get("amount").unwrap_or(0.0);
    let entry_odds: f64 = row.try_get("odds").unwrap_or(1.0);
    let margin: f64 = row.try_get("margin").unwrap_or(amount);
    let version: i32 = row.try_get("version").unwrap_or(0);
    let user_id: i64 = row.try_get("user_id").unwrap_or(0);
    
    // 从 markets 表获取最新实时赔率
    let live_odds: Option<(i32, i32)> = sqlx::query_as(r#"
        SELECT live_odds_home_bps, live_odds_away_bps 
        FROM markets WHERE id = $1
    "#)
    .bind(market_id)
    .fetch_optional(&state.db_pool)
    .await
    .ok()
    .flatten();
    
    let current_odds: f64 = if let Some((home_bps, away_bps)) = live_odds {
        if option == 0 {
            home_bps as f64 / 10000.0
        } else {
            away_bps as f64 / 10000.0
        }
    } else {
        entry_odds
    };
    
    // 如果实时赔率为0或无效，使用入场赔率
    let current_odds = if current_odds <= 0.0 {
        entry_odds
    } else {
        current_odds
    };
    
    let fee_rate = 0.02;
    let odds_ratio = current_odds / entry_odds;
    let raw_cash_out = margin * odds_ratio;
    let fee_amount = raw_cash_out * fee_rate;
    let actual_value = raw_cash_out - fee_amount;
    
    // 5. 滑点检查
    let slippage = (req.expected_value - actual_value).abs();
    let max_slippage = req.expected_value * (req.slippage_bps as f64 / 10000.0);
    
    if slippage > max_slippage {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            "SLIPPAGE_EXCEEDED",
            &format!("Price moved beyond tolerance. Expected: {:.2}, Actual: {:.2}, Slippage: {:.2} > Max: {:.2}",
                req.expected_value, actual_value, slippage, max_slippage)
        )));
    }
    
    // 6. 执行平仓（更新订单状态）
    let profit = actual_value - margin;
    
    let mut tx = state.db_pool.begin().await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    // 更新订单
    sqlx::query(r#"
        UPDATE orders
        SET status = 'cancelled',
            version = version + 1,
            close_price = $2,
            close_pnl = $3,
            closed_at = NOW()
        WHERE id = $1 AND version = $4
    "#)
    .bind(order_id)
    .bind(actual_value)
    .bind(profit)
    .bind(version)
    .execute(&mut *tx)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    // 退还平仓价值到用户余额
    let refund_wei = (actual_value * 1e18) as u128;
    sqlx::query(r#"
        UPDATE users 
        SET kmark_balance = COALESCE(kmark_balance, 0) + $2::NUMERIC,
            updated_at = NOW()
        WHERE id = $1
    "#)
    .bind(user_id)
    .bind(refund_wei.to_string())
    .execute(&mut *tx)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    // 写入审计日志
    sqlx::query(r#"
        INSERT INTO order_audits (order_id, action, detail)
        VALUES ($1, 'cashed_out', $2::jsonb)
    "#)
    .bind(order_id)
    .bind(serde_json::json!({
        "entry_odds": entry_odds,
        "exit_odds": current_odds,
        "cash_out_value": actual_value,
        "profit": profit,
        "fee": fee_amount,
        "slippage": slippage,
        "wallet": req.wallet_address
    }))
    .execute(&mut *tx)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    tx.commit().await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    tracing::info!(
        "Cash-out executed: order_id={}, value={:.2}, profit={:.2}", 
        order_id, actual_value, profit
    );
    
    Ok(HttpResponse::Ok().json(ApiResponse::success(ExecuteCashOutResponse {
        order_id,
        status: "cashed_out".to_string(),
        cash_out_value: (actual_value * 100.0).round() / 100.0,
        entry_odds,
        exit_odds: current_odds,
        profit: (profit * 100.0).round() / 100.0,
        fee: (fee_amount * 100.0).round() / 100.0,
        slippage: (slippage * 100.0).round() / 100.0,
    })))
}
