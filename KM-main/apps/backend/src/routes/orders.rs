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

/// 安全地将 KMARK 金额转换为 wei (18 位小数)
/// 避免 f64 * 1e18 转 u64 时溢出（u64 最大约 18.4 KMARK）
fn safe_amount_to_wei(amount: f64) -> U256 {
    if amount <= 0.0 {
        return U256::zero();
    }
    // 使用字符串格式化，避免浮点数精度问题
    let amount_str = format!("{:.0}", amount * 1e18);
    U256::from_dec_str(&amount_str).unwrap_or_else(|_| {
        // 如果解析失败，尝试使用 u128 作为中转（最大约 340 undecillion）
        let amount_u128 = (amount * 1e18) as u128;
        U256::from(amount_u128)
    })
}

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
    pub take_profit_odds: Option<f64>,  // 止盈目标赔率
    pub stop_loss_odds: Option<f64>,    // 止损目标赔率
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

    let amount_wei = safe_amount_to_wei(body.amount);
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
        take_profit_odds: None,
        stop_loss_odds: None,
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

    // placeBet(marketId, amount, option, currentOdds, maxSlippage)
    // Scale amount by 1e18 (assuming KMARK has 18 decimals)
    // Scale odds by 100 (assuming 2 decimals, 150 = 1.5x)
    let call = PredictionMarketCalls::PlaceBet(crate::onchain::eth::PlaceBetCall {
        market_id: U256::from(body.market_id),
        amount: safe_amount_to_wei(body.amount),
        option: (body.option - 1) as u8,  // 后端 1/2 → 合约 0/1
        current_odds: U256::from((body.odds * 100.0) as u64),
        max_slippage: U256::from(5u64),  // Default 5% slippage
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
    
    // 1. 查询订单信息（包含 close_price 用于返还总金额）
    let row = sqlx::query(
        r#"SELECT o.id, o.status::TEXT as status, 
                  o.close_price::DOUBLE PRECISION AS close_price,
                  o.close_pnl::DOUBLE PRECISION AS close_pnl, 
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
    let close_price: f64 = r.try_get("close_price").unwrap_or(0.0);  // 返还总额（本金+盈利）
    let close_pnl: f64 = r.try_get("close_pnl").unwrap_or(0.0);      // 盈利部分（仅用于显示）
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
    
    // 4. 验证：必须有可领取金额（close_price > 0，胜利或平局）
    if close_price <= 0.0 {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error("NO_PAYOUT", "No payout to claim (order lost)")));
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
    
    // 7. 创建 payout_claim 记录（使用 close_price 作为返还金额，包含本金+盈利）
    let amount_wei = format!("{:.0}", close_price * 1e18);
    
    let claim = payout_repo::create_claim(&state.db_pool, id, &requested_wallet, &amount_wei)
        .await
        .map_err(|e| actix_web::error::ErrorInternalServerError(format!("Failed to create payout claim: {}", e)))?;
    
    tracing::info!(
        "Created payout claim {} for order {} (close_price: {} KMARK, pnl: {} KMARK)",
        claim.id,
        id,
        close_price,
        close_pnl
    );
    
    // 8. 立即返回，后台处理
    Ok(HttpResponse::Accepted().json(ApiResponse::success(serde_json::json!({
        "claimId": claim.id,
        "status": "pending",
        "closePrice": close_price,
        "pnl": close_pnl,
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
        // 生产模式：使用 KmarkTokenService 查询 KMARK 代币余额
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
        
        // 使用 KmarkTokenService 查询 KMARK 代币余额（而非原生代币）
        use crate::utils::env_config;
        let token_addr = env_config::require_token_address().map_err(|e| {
            tracing::error!("[ONCHAIN] TOKEN_ADDRESS not configured: {}", e);
            actix_web::error::ErrorInternalServerError("Token address not configured")
        })?;
        
        let cfg = EthConfig::from_env_for(&token_addr).map_err(|e| {
            tracing::error!("[ONCHAIN] EthConfig error: {}", e);
            actix_web::error::ErrorInternalServerError(format!("Chain config error: {}", e))
        })?;
        
        let kmark_svc = KmarkTokenService::new(cfg).await.map_err(|e| {
            tracing::error!("[ONCHAIN] KmarkTokenService init error: {}", e);
            actix_web::error::ErrorInternalServerError("Failed to init token service")
        })?;
        
        let kmark_balance = kmark_svc.balance_of(user_addr).await.map_err(|e| {
            tracing::error!("[ONCHAIN] balance_of failed: {}", e);
            actix_web::error::ErrorInternalServerError("Failed to check KMARK balance")
        })?;
        
        tracing::info!("[ONCHAIN] KMARK balance for {}: {} wei", wallet_address, kmark_balance);
        
        if kmark_balance < amount_wei {
            tracing::warn!("[ONCHAIN] Order rejected: required={}, available={}", amount_wei, kmark_balance);
            return Ok(HttpResponse::UnprocessableEntity().json(ApiResponse::<()>::error(
                ApiErrorCode::InsufficientFunds.code(),
                &format!("{}: required {}, available {}", ApiErrorCode::InsufficientFunds.message(), amount_wei, kmark_balance),
            )));
        }
        tracing::info!("[ONCHAIN] KMARK balance check passed for {}", wallet_address);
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
    
    // 7.5. 查询市场的数据库ID（外键）、业务ID 和链上ID
    let market_row: Option<(i64, i64, Option<i64>)> = sqlx::query_as(
        "SELECT id, market_id, onchain_market_id FROM markets WHERE market_id = $1 ORDER BY id DESC LIMIT 1"
    )
    .bind(body.market_id)
    .fetch_optional(&state.db_pool)
    .await
    .map_err(|e| actix_web::error::ErrorInternalServerError(format!("Failed to query market: {}", e)))?;
    
    let (db_market_id, fixture_id, onchain_market_id) = match market_row {
        Some((db_id, mkt_id, chain_id)) => {
            tracing::info!("[OrderDebug] Resolved market: db_id={}, fixture={}, onchain_id={:?}", db_id, mkt_id, chain_id);
            (db_id, mkt_id, chain_id)
        },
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
        take_profit_odds: body.take_profit_odds,
        stop_loss_odds: body.stop_loss_odds,
    }).await.map_err(|e| actix_web::error::ErrorBadRequest(format!("{}", e)))?;
    
    // 8.5. 扣减余额
    if use_local_balance {
        // 测试模式：扣减本地数据库余额
        if let Err(e) = deduct_kmark_balance(&state.db_pool, &wallet_address, &amount_wei_str).await {
            tracing::error!("[LOCAL_BALANCE] Failed to deduct balance: {}", e);
            // 扣款失败，取消订单
            if let Err(db_err) = sqlx::query("UPDATE orders SET status = 'cancelled', error_msg = $1 WHERE id = $2")
                .bind(format!("Local balance deduction failed: {}", e))
                .bind(order.id)
                .execute(&state.db_pool)
                .await
            {
                tracing::error!("Critical: Failed to cancel order {}: {}", order.id, db_err);
            }
            return Ok(HttpResponse::UnprocessableEntity().json(ApiResponse::<()>::error(
                "DEDUCTION_FAILED",
                &format!("Failed to deduct balance: {}", e),
            )));
        } else {
            tracing::info!("[LOCAL_BALANCE] Deducted {} KMARK from user {}", body.amount, wallet_address);
        }
    } else {
        // 生产模式：执行链上 transferFrom 扣款
        let enable_onchain_deduction = std::env::var("ENABLE_ONCHAIN_DEDUCTION")
            .map(|v| v.to_lowercase() == "true" || v == "1")
            .unwrap_or(false);
        
        if enable_onchain_deduction {
            use crate::utils::env_config;
            
            // 获取平台金库地址（默认使用 TOKEN_ADDRESS 对应的管理员地址）
            let token_addr = match env_config::require_token_address() {
                Ok(addr) => addr,
                Err(e) => {
                    tracing::error!("[ONCHAIN_DEDUCT] TOKEN_ADDRESS not configured: {}", e);
                    return Ok(HttpResponse::InternalServerError().json(ApiResponse::<()>::error(
                        "CONFIG_ERROR",
                        "Token address not configured",
                    )));
                }
            };
            
            let cfg = match EthConfig::from_env_for(&token_addr) {
                Ok(c) => c,
                Err(e) => {
                    tracing::error!("[ONCHAIN_DEDUCT] EthConfig error: {}", e);
                    return Ok(HttpResponse::InternalServerError().json(ApiResponse::<()>::error(
                        "CONFIG_ERROR",
                        &format!("Chain config error: {}", e),
                    )));
                }
            };
            
            // 从管理员私钥推导出金库地址（管理员钱包地址）
            let vault_address = {
                use ethers::signers::Signer;
                let wallet: ethers::signers::LocalWallet = cfg.admin_private_key.parse()
                    .map_err(|_| actix_web::error::ErrorInternalServerError("Invalid admin private key"))?;
                wallet.address()
            };
            tracing::info!("[ONCHAIN_DEDUCT] Vault address (from admin key): {:?}", vault_address);
            
            match KmarkTokenService::new(cfg).await {
                Ok(svc) => {
                    let user_addr = ethers::types::Address::from_str(&wallet_address)
                        .map_err(|_| actix_web::error::ErrorBadRequest("Invalid wallet address"))?;
                    
                    let amount_wei = U256::from_dec_str(&amount_wei_str).unwrap_or(U256::zero());
                    let gas_limit = U256::from(100000u64);
                    let gas_price = U256::from(5000000000u64); // 5 Gwei
                    
                    match svc.transfer_from(user_addr, vault_address, amount_wei, gas_limit, gas_price).await {
                        Ok(receipt) => {
                            tracing::info!(
                                "[ONCHAIN_DEDUCT] Success! tx_hash={:?}, from={}, amount={}",
                                receipt.transaction_hash,
                                wallet_address,
                                body.amount
                            );
                        }
                        Err(e) => {
                            tracing::error!("[ONCHAIN_DEDUCT] TransferFrom failed: {}", e);
                            // 扣款失败，取消订单
                            if let Err(db_err) = sqlx::query("UPDATE orders SET status = 'cancelled', error_msg = $1 WHERE id = $2")
                                .bind(format!("Onchain deduction failed: {}", e))
                                .bind(order.id)
                                .execute(&state.db_pool)
                                .await
                            {
                                tracing::error!("Critical: Failed to cancel order {} after deduction failure: {}", order.id, db_err);
                            }
                            
                            return Ok(HttpResponse::UnprocessableEntity().json(ApiResponse::<()>::error(
                                "DEDUCTION_FAILED",
                                &format!("Failed to deduct KMARK from wallet: {}. Please ensure you have approved the platform to spend your tokens.", e),
                            )));
                        }
                    }
                }
                Err(e) => {
                    tracing::error!("[ONCHAIN_DEDUCT] KmarkTokenService init error: {}", e);
                    // 订单已创建但服务初始化失败，取消订单
                    if let Err(db_err) = sqlx::query("UPDATE orders SET status = 'cancelled', error_msg = $1 WHERE id = $2")
                        .bind(format!("Token service init failed: {}", e))
                        .bind(order.id)
                        .execute(&state.db_pool)
                        .await
                    {
                        tracing::error!("Critical: Failed to cancel order {} after service init failure: {}", order.id, db_err);
                    }
                    return Ok(HttpResponse::InternalServerError().json(ApiResponse::<()>::error(
                        "SERVICE_ERROR",
                        &format!("Failed to init token service: {}", e),
                    )));
                }
            }
        } else {
            tracing::info!("[ONCHAIN] Skipping actual deduction (ENABLE_ONCHAIN_DEDUCTION=false)");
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
    
    // 确保有链上市场ID
    let chain_market_id = match onchain_market_id {
        Some(id) => id,
        None => {
            tracing::error!("Market {} has no onchain_market_id, cannot place bet on-chain", body.market_id);
            // 取消订单
            let _ = sqlx::query("UPDATE orders SET status = 'cancelled', error_msg = 'Market not created on-chain' WHERE id = $1")
                .bind(order.id)
                .execute(&state.db_pool)
                .await;
            return Ok(HttpResponse::UnprocessableEntity().json(ApiResponse::<()>::error(
                "MARKET_NOT_ONCHAIN",
                "Market has not been created on-chain yet",
            )));
        }
    };
    
    tracing::info!("Using onchain_market_id={} for placeBet (fixture_id={})", chain_market_id, fixture_id);
    
    // placeBet(marketId, amount, option, currentOdds, maxSlippage)
    let call = PredictionMarketCalls::PlaceBet(crate::onchain::eth::PlaceBetCall {
        market_id: U256::from(chain_market_id as u64),  // 使用链上市场ID
        amount: safe_amount_to_wei(body.amount),
        option: (body.option - 1) as u8,  // 后端 1/2 → 合约 0/1
        current_odds: U256::from((body.odds * 100.0) as u64),
        max_slippage: U256::from(5u64),  // Default 5% slippage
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
        
        // 回滚：取消订单
        if let Err(db_err) = sqlx::query(
            "UPDATE orders SET status = 'cancelled', error_msg = $1 WHERE id = $2"
        )
            .bind(format!("Queue submission failed: {}", e))
            .bind(order.id)
            .execute(&state.db_pool)
            .await
        {
            tracing::error!("Critical: Failed to cancel order {}: {}", order.id, db_err);
        }
        
        // 回滚：返还本地余额（仅本地模式）
        if use_local_balance {
            if let Err(refund_err) = sqlx::query(
                "UPDATE users SET kmark_balance = kmark_balance + $1 WHERE LOWER(address) = LOWER($2)"
            )
                .bind(&amount_wei_str)
                .bind(&wallet_address)
                .execute(&state.db_pool)
                .await
            {
                tracing::error!("Critical: Failed to refund balance for {}: {}", wallet_address, refund_err);
            } else {
                tracing::info!("[REFUND] Refunded {} wei to {}", amount_wei_str, wallet_address);
            }
        }
        // 链上模式的退款：记录到 audit_logs 以便后续异步补偿
        if !use_local_balance {
            let enable_onchain_deduction = std::env::var("ENABLE_ONCHAIN_DEDUCTION")
                .map(|v| v.to_lowercase() == "true" || v == "1")
                .unwrap_or(false);
            
            if enable_onchain_deduction {
                // 记录待退款信息到 audit_logs
                let _ = sqlx::query(
                    "INSERT INTO audit_logs (action, resource, resource_id, payload_json) VALUES ($1, $2, $3, $4)"
                )
                    .bind("system.pending_refund")
                    .bind("orders")
                    .bind(order.id)
                    .bind(serde_json::json!({
                        "wallet_address": wallet_address,
                        "amount_wei": amount_wei_str,
                        "amount": body.amount,
                        "reason": "queue_submission_failed",
                        "status": "pending",
                        "created_at": chrono::Utc::now().to_rfc3339()
                    }))
                    .execute(&state.db_pool)
                    .await;
                tracing::warn!(
                    "[PENDING_REFUND] Logged pending refund for {}: {} KMARK (order {})",
                    wallet_address, body.amount, order.id
                );
            }
        }
        
        return Ok(HttpResponse::InternalServerError().json(ApiResponse::<()>::error(
            "QUEUE_FAILED",
            "Order submission failed, funds will be refunded",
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
    
    // 4. 获取当前实时赔率（使用 OddsValidator，与下注保持一致）
    let market_id: i64 = row.try_get("market_id").unwrap_or(0);
    let option: i16 = row.try_get("option").unwrap_or(0);
    
    // 从 odds_ticks 表获取最新赔率（带时效性验证）
    let odds_validator = OddsValidator::new(state.db_pool.clone());
    let cash_out_odds = odds_validator.get_cash_out_odds(market_id).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    let current_odds: f64 = if let Some((home_odds, away_odds, _tick_ts)) = cash_out_odds {
        match option {
            1 => home_odds,
            2 => away_odds,
            _ => return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error(
                "INVALID_OPTION", "Invalid betting option for cash out"
            ))),
        }
    } else {
        // 赔率数据不可用或过期，禁止平仓
        return Ok(HttpResponse::ServiceUnavailable().json(ApiResponse::<()>::error(
            "LIVE_ODDS_UNAVAILABLE", "Live odds currently unavailable or expired, cash out suspended"
        )));
    };
    
    if current_odds <= 1.0 {
        // 赔率异常低（<= 1.0 通常意味着数据错误或即将结算），暂停平仓
        return Ok(HttpResponse::ServiceUnavailable().json(ApiResponse::<()>::error(
            "ODDS_SUSPENDED", "Market odds suspended"
        )));
    }
    
    // 5. 计算平仓价值
    let amount: f64 = row.try_get("amount").unwrap_or(0.0);
    let entry_odds: f64 = row.try_get("odds").unwrap_or(1.0);
    let leverage: i16 = row.try_get("leverage").unwrap_or(1);
    let margin: f64 = row.try_get("margin").unwrap_or(amount);
    
    let fee_rate = 0.02;  // 2% 手续费
    
    // 平仓价值计算（新逻辑：赔率差价模式）
    // 公式：平仓价值 = 本金 + (本金 × (当前赔率 - 买入赔率)) - 手续费
    // 注意：与结算逻辑保持一致
    let odds_diff = current_odds - entry_odds;
    let raw_pnl = margin * odds_diff;  // 基于保证金计算的盈亏
    let cash_out_value_before_fee = margin + raw_pnl;  // 平仓总价值（本金+盈亏）
    let fee_amount = cash_out_value_before_fee.max(0.0) * fee_rate;  // 手续费基于正值收益
    let cash_out_value = cash_out_value_before_fee - fee_amount;
    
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
    pub quote_timestamp: Option<i64>,  // 报价时间戳（Unix秒），用于有效期验证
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
    
    // 3.5. 验证报价有效期（如果提供了 quote_timestamp）
    // 有效期为 10 秒（给网络延迟留余量）
    if let Some(quote_ts) = req.quote_timestamp {
        let now = chrono::Utc::now().timestamp();
        let age_seconds = now - quote_ts;
        if age_seconds > 10 || age_seconds < -5 {  // 允许 5 秒时钟偏差
            tracing::warn!(
                "[CashOut] Quote expired: quote_ts={}, now={}, age={}s",
                quote_ts, now, age_seconds
            );
            return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error(
                "QUOTE_EXPIRED", 
                &format!("Quote has expired (age: {}s). Please request a new quote.", age_seconds)
            )));
        }
    }
    
    // 4. 获取当前赔率并计算实际平仓价值
    let market_id: i64 = row.try_get("market_id").unwrap_or(0);
    let option: i16 = row.try_get("option").unwrap_or(0);
    let amount: f64 = row.try_get("amount").unwrap_or(0.0);
    let entry_odds: f64 = row.try_get("odds").unwrap_or(1.0);
    let margin: f64 = row.try_get("margin").unwrap_or(amount);
    let version: i32 = row.try_get("version").unwrap_or(0);
    let user_id: i64 = row.try_get("user_id").unwrap_or(0);
    
    // 从 odds_ticks 表获取最新赔率（带时效性验证，与下注保持一致）
    let odds_validator = OddsValidator::new(state.db_pool.clone());
    let cash_out_odds = odds_validator.get_cash_out_odds(market_id).await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    let current_odds: f64 = if let Some((home_odds, away_odds, _tick_ts)) = cash_out_odds {
        match option {
            1 => home_odds,
            2 => away_odds,
            _ => return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error(
                "INVALID_OPTION", "Invalid betting option for cash out"
            ))),
        }
    } else {
        return Ok(HttpResponse::ServiceUnavailable().json(ApiResponse::<()>::error(
            "LIVE_ODDS_UNAVAILABLE", "Live odds currently unavailable or expired"
        )));
    };
    
    if current_odds <= 1.0 {
        return Ok(HttpResponse::ServiceUnavailable().json(ApiResponse::<()>::error(
            "ODDS_SUSPENDED", "Market odds suspended"
        )));
    };
    
    let fee_rate = 0.02;
    
    // 平仓价值计算（新逻辑：赔率差价模式）
    // 与 get_cash_out_quote 保持一致
    let odds_diff = current_odds - entry_odds;
    let raw_pnl = margin * odds_diff;
    let cash_out_value_before_fee = margin + raw_pnl;
    let fee_amount = cash_out_value_before_fee.max(0.0) * fee_rate;
    let actual_value = cash_out_value_before_fee - fee_amount;
    
    // 5. 滑点检查 (仅检查负向滑点)
    let min_acceptable = req.expected_value * (1.0 - req.slippage_bps as f64 / 10000.0);
    
    if actual_value < min_acceptable {
        return Ok(HttpResponse::BadRequest().json(ApiResponse::<()>::error(
            "SLIPPAGE_EXCEEDED",
            &format!("Price moved unfavorably. Expected: {:.2}, Actual: {:.2}, Min: {:.2}",
                req.expected_value, actual_value, min_acceptable)
        )));
    }

    // 记录滑点信息供审计（保留绝对值供参考）
    let slippage = (req.expected_value - actual_value).abs();
    
    // 6. 执行平仓（更新订单状态）
    let profit = actual_value - margin;
    
    let mut tx = state.db_pool.begin().await
        .map_err(|e| actix_web::error::ErrorInternalServerError(e))?;
    
    // 更新订单
    sqlx::query(r#"
        UPDATE orders
        SET status = 'settled',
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
    
    // 根据模式选择返还方式
    let use_local_balance = std::env::var("USE_LOCAL_BALANCE")
        .map(|v| v.to_lowercase() == "true" || v == "1")
        .unwrap_or(false);
    
    if use_local_balance {
        // 测试模式：更新数据库余额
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
    } else {
        // 生产模式：执行链上 transfer 返还
        let enable_onchain_deduction = std::env::var("ENABLE_ONCHAIN_DEDUCTION")
            .map(|v| v.to_lowercase() == "true" || v == "1")
            .unwrap_or(false);
        
        if enable_onchain_deduction {
            use crate::utils::env_config;
            
            if let Ok(token_addr) = env_config::require_token_address() {
                if let Ok(cfg) = EthConfig::from_env_for(&token_addr) {
                    if let Ok(svc) = KmarkTokenService::new(cfg).await {
                        let user_addr = ethers::types::Address::from_str(&req.wallet_address)
                            .unwrap_or(ethers::types::Address::zero());
                        
                        let amount_wei = U256::from_dec_str(&refund_wei.to_string()).unwrap_or(U256::zero());
                        let gas_limit = U256::from(100000u64);
                        let gas_price = U256::from(5000000000u64); // 5 Gwei
                        
                        match svc.transfer(user_addr, amount_wei, gas_limit, gas_price).await {
                            Ok(receipt) => {
                                tracing::info!(
                                    "[ONCHAIN_REFUND] Cash-out success! tx_hash={:?}, to={}, amount={}",
                                    receipt.transaction_hash,
                                    req.wallet_address,
                                    actual_value
                                );
                            }
                            Err(e) => {
                                tracing::error!("[ONCHAIN_REFUND] Transfer failed: {}", e);
                                // 链上返还失败但数据库已提交，记录错误
                            }
                        }
                    }
                }
            }
        }
    }
    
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
