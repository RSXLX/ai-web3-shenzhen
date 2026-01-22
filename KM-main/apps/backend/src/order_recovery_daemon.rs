use crate::state::AppState;
use crate::onchain::tx_worker::RelayerTask;
use crate::onchain::eth::PredictionMarketCalls;
use ethers::core::types::U256;
use ethers::abi::AbiEncode;
use ethers::types::Bytes;
use std::str::FromStr;
use std::sync::Arc;
use tokio::task::JoinHandle;
use sqlx::Row;

/// 启动订单恢复守护进程
/// 用于恢复因系统重启、通道阻塞等原因未能成功上链的订单
pub fn spawn_order_recovery_daemon(state: Arc<AppState>) -> JoinHandle<()> {
    tokio::spawn(async move {
        let interval_ms: u64 = std::env::var("ORDER_RECOVERY_INTERVAL_MS")
            .ok()
            .and_then(|s| s.parse().ok())
            .unwrap_or(60000); // 默认 1 分钟
        
        tracing::info!("Order recovery daemon started with interval: {}ms", interval_ms);
        
        // 首次启动时等待 30 秒，避免与其他守护进程冲突
        tokio::time::sleep(std::time::Duration::from_secs(30)).await;
        
        loop {
            if let Err(e) = recover_stuck_orders(&state).await {
                tracing::error!("Order recovery daemon error: {}", e);
            }
            tokio::time::sleep(std::time::Duration::from_millis(interval_ms)).await;
        }
    })
}

/// 恢复卡住的订单
async fn recover_stuck_orders(state: &AppState) -> Result<(), String> {
    // 查询：创建超过 5 分钟，但 onchain_status 仍为 pending 的订单
    // 或者 status='placed' 但 onchain_status 为 NULL 的订单
    let stuck_orders = sqlx::query(
        r#"
        SELECT o.id, o.order_id, o.user_id, o.market_id, o.amount, o.odds, 
               o.option, o.signature, o.created_at, o.onchain_status
        FROM orders o
        WHERE o.status = 'placed'
          AND (
              (o.onchain_status = 'pending' AND o.created_at < NOW() - INTERVAL '5 minutes')
              OR o.onchain_status IS NULL
          )
        ORDER BY o.created_at ASC
        LIMIT 50
        "#
    )
    .fetch_all(&state.db_pool)
    .await
    .map_err(|e| format!("Failed to fetch stuck orders: {}", e))?;
    
    if stuck_orders.is_empty() {
        return Ok(());
    }
    
    tracing::warn!("Found {} stuck orders, attempting recovery", stuck_orders.len());
    
    for row in stuck_orders {
        let id: i64 = row.try_get("id").unwrap_or(0);
        let order_id: i64 = row.try_get("order_id").unwrap_or(0);
        let market_id: i64 = row.try_get("market_id").unwrap_or(0);
        let amount: f64 = row.try_get::<String, _>("amount")
            .ok()
            .and_then(|s| s.parse().ok())
            .unwrap_or(0.0);
        let odds: f64 = row.try_get::<String, _>("odds")
            .ok()
            .and_then(|s| s.parse().ok())
            .unwrap_or(0.0);
        let option: i16 = row.try_get("option").unwrap_or(0);
        let signature: String = row.try_get("signature").unwrap_or_default();
        
        if signature.is_empty() {
            tracing::warn!("Order {} has no signature, skipping recovery", order_id);
            continue;
        }
        
        // 重新构造 RelayerTask
        match build_relayer_task(order_id, market_id, amount, odds, option, signature) {
            Ok(task) => {
                // 推送到 tx_sender
                if let Err(e) = state.tx_sender.send(task).await {
                    tracing::error!("Failed to send recovery task for order {}: {}", order_id, e);
                } else {
                    tracing::info!("Successfully queued recovery task for order {}", order_id);
                    
                    // 更新 onchain_status 为 pending（如果是 NULL）
                    let _ = sqlx::query(
                        "UPDATE orders SET onchain_status = 'pending' WHERE id = $1 AND onchain_status IS NULL"
                    )
                    .bind(id)
                    .execute(&state.db_pool)
                    .await;
                }
            }
            Err(e) => {
                tracing::error!("Failed to build recovery task for order {}: {}", order_id, e);
            }
        }
    }
    
    Ok(())
}

/// 构造 RelayerTask
fn build_relayer_task(
    order_id: i64,
    market_id: i64,
    amount: f64,
    odds: f64,
    option: i16,
    signature: String,
) -> Result<RelayerTask, String> {
    let contract_addr = std::env::var("CONTRACT_ADDRESS")
        .unwrap_or_else(|_| "0x0000000000000000000000000000000000000000".to_string());
    
    let signature_bytes = Bytes::from_str(&signature)
        .map_err(|_| "Invalid signature format".to_string())?;
    
    // placeBet(marketId, amount, option, currentOdds, maxSlippage)
    let call = PredictionMarketCalls::PlaceBet(crate::onchain::eth::PlaceBetCall {
        market_id: U256::from(market_id),
        amount: U256::from((amount * 1e18) as u64),
        option: option as u8,
        current_odds: U256::from((odds * 100.0) as u64),
        max_slippage: U256::from(5u64),  // Default 5% slippage
    });
    
    let data_vec = call.encode();
    let data_hex = format!("0x{}", hex::encode(data_vec));
    
    let task = RelayerTask {
        task_id: uuid::Uuid::new_v4().to_string(),
        order_id: order_id.to_string(),
        relayer_address: "".to_string(),
        to: contract_addr,
        data: data_hex,
        value: "0x0".to_string(),
        gas_limit: Some(500000),
        nonce: None,
        priority: 2, // 恢复任务优先级最高
        retry_count: 0,
        created_at: chrono::Utc::now().timestamp(),
    };
    
    Ok(task)
}
