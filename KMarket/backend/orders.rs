// KMarket 后端 - 订单管理核心逻辑 (精简版)
// 完整代码见 apps/backend/src/routes/orders.rs

use actix_web::{web, HttpResponse, Result};
use serde::{Deserialize, Serialize};
use ethers::core::types::U256;

// ============ 请求体定义 ============

#[derive(Deserialize)]
pub struct CreateOrderByAddressBody {
    pub wallet_address: String,      // 用户钱包地址
    pub market_id: i64,
    pub amount: f64,
    pub odds: f64,
    pub option: i16,                 // 1=主队, 2=客队
    pub signature: String,
    pub order_type: Option<String>,  // "market" | "limit"
    pub limit_odds: Option<f64>,     // 限价单目标赔率
    pub leverage: Option<i32>,       // 杠杆倍数 (1-10)
    pub take_profit_odds: Option<f64>,
    pub stop_loss_odds: Option<f64>,
}

// ============ 核心业务：创建订单 ============

pub async fn create_order_by_address(
    state: web::Data<AppState>,
    body: web::Json<CreateOrderByAddressBody>,
) -> Result<HttpResponse> {
    let wallet_address = body.wallet_address.trim().to_lowercase();
    
    // 1. 验证钱包地址格式
    if wallet_address.len() != 42 || !wallet_address.starts_with("0x") {
        return Ok(HttpResponse::BadRequest().json(ApiError::invalid_address()));
    }
    
    // 2. 查找或自动创建用户
    let user_id = get_or_create_user(&state.db_pool, &wallet_address).await?;
    
    // 3. 验证链上 KMARK 余额
    let amount_wei = format!("{:.0}", body.amount * 1e18);
    let kmark_balance = kmark_service.balance_of(user_addr).await?;
    
    if kmark_balance < amount_wei {
        return Ok(HttpResponse::UnprocessableEntity()
            .json(ApiError::insufficient_funds(amount_wei, kmark_balance)));
    }
    
    // 4. 赔率校验 (防止前端传入过期赔率)
    let validator = OddsValidator::new(state.db_pool.clone());
    let validation = validator.validate(&OddsValidationRequest {
        market_id: body.market_id,
        option: body.option as u8,
        submitted_odds: body.odds,
        submitted_ts: body.odds_ts,
        order_type: order_type.clone(),
        limit_odds: body.limit_odds,
    }).await?;
    
    if !validation.is_valid {
        return Ok(HttpResponse::UnprocessableEntity()
            .json(ApiError::odds_validation_failed(validation.rejection_reason)));
    }
    
    // 5. 写入数据库 (状态: pending)
    let order = order_repo.create_with_audit(CreateOrderRequest {
        user_id,
        market_id: body.market_id,
        amount: body.amount,
        odds: validation.validated_odds,
        option: body.option,
        leverage: body.leverage,
        take_profit_odds: body.take_profit_odds,
        stop_loss_odds: body.stop_loss_odds,
        ..Default::default()
    }).await?;
    
    // 6. 构建链上交易任务
    let call = PredictionMarketCalls::PlaceBet(PlaceBetCall {
        market_id: U256::from(body.market_id),
        amount: safe_amount_to_wei(body.amount),
        option: (body.option - 1) as u8,
        current_odds: U256::from((body.odds * 100.0) as u64),
        max_slippage: U256::from(5u64),
    });
    
    // 7. 推送到交易队列 (异步上链)
    let task = RelayerTask {
        task_id: uuid::Uuid::new_v4().to_string(),
        order_id: order.order_id.to_string(),
        to: contract_address,
        data: hex::encode(call.encode()),
        gas_limit: Some(500000),
        ..Default::default()
    };
    
    state.tx_sender.send(task).await?;
    
    // 8. 返回成功响应
    Ok(HttpResponse::Accepted().json(serde_json::json!({
        "order_id": order.order_id,
        "validated_odds": validation.validated_odds,
        "status": "pending_submission",
        "message": "Order accepted and queued for submission"
    })))
}

// ============ 辅助函数：金额转 Wei ============

fn safe_amount_to_wei(amount: f64) -> U256 {
    if amount <= 0.0 { return U256::zero(); }
    let amount_str = format!("{:.0}", amount * 1e18);
    U256::from_dec_str(&amount_str).unwrap_or_else(|_| {
        U256::from((amount * 1e18) as u128)
    })
}
