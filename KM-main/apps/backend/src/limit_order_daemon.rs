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

/// 启动限价单守护进程
pub fn spawn_limit_order_daemon(state: Arc<AppState>) -> JoinHandle<()> {
    tokio::spawn(async move {
        let interval_ms: u64 = std::env::var("LIMIT_ORDER_SCAN_INTERVAL_MS")
            .ok()
            .and_then(|s| s.parse().ok())
            .unwrap_or(5000);
        
        tracing::info!("Limit order daemon started with interval: {}ms", interval_ms);
        
        loop {
            if let Err(e) = scan_and_match_limit_orders(&state).await {
                tracing::error!("Limit order daemon error: {}", e);
            }
            tokio::time::sleep(std::time::Duration::from_millis(interval_ms)).await;
        }
    })
}

/// 扫描并匹配限价单
async fn scan_and_match_limit_orders(state: &AppState) -> Result<(), String> {
    // 1. 查询所有未成交的限价单
    // 限价单特征：order_type='limit' AND filled_at IS NULL（尚未匹配成交）
    let limit_orders = sqlx::query(
        r#"
        SELECT o.id, o.order_id, o.user_id, o.market_id, o.amount, o.odds, 
               o.option, o.signature, o.limit_odds, o.limit_expires_at
        FROM orders o
        WHERE o.order_type = 'limit'
          AND o.filled_at IS NULL
          AND (o.limit_expires_at IS NULL OR o.limit_expires_at > NOW())
        ORDER BY o.created_at ASC
        LIMIT 100
        "#
    )
    .fetch_all(&state.db_pool)
    .await
    .map_err(|e| format!("Failed to fetch limit orders: {}", e))?;
    
    if limit_orders.is_empty() {
        return Ok(());
    }
    
    tracing::info!("Processing {} pending limit orders", limit_orders.len());
    
    for row in limit_orders {
        let id: i64 = row.try_get("id").unwrap_or(0);
        let order_id: i64 = row.try_get("order_id").unwrap_or(0);
        let user_id: i64 = row.try_get("user_id").unwrap_or(0);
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
        let limit_odds: Option<f64> = row.try_get("limit_odds").ok();
        
        if limit_odds.is_none() {
            tracing::warn!("Order {} has no limit_odds, skipping", order_id);
            continue;
        }
        
        let target_odds = limit_odds.unwrap();
        
        // 2. 获取最新赔率
        let latest_odds = match get_latest_odds(&state.db_pool, market_id, option).await {
            Ok(Some(odds)) => odds,
            Ok(None) => {
                tracing::debug!("No odds data for market {}, order {}", market_id, order_id);
                continue;
            }
            Err(e) => {
                tracing::error!("Failed to get odds for market {}: {}", market_id, e);
                continue;
            }
        };
        
        // 3. 判断是否满足条件
        let target_met = latest_odds >= target_odds;
        
        if !target_met {
            tracing::debug!(
                "Order {} not yet matched: current odds {:.2} < target {:.2}",
                order_id,
                latest_odds,
                target_odds
            );
            continue;
        }
        
        // 4. 匹配成功，更新状态并上链
        tracing::info!(
            "Matching limit order {}: current odds {:.2} >= target {:.2}",
            order_id,
            latest_odds,
            target_odds
        );
        
        // 更新订单：设置 filled_at 标记已成交
        let update_result = sqlx::query(
            r#"UPDATE orders 
               SET validated_odds = $1,
                   filled_at = NOW(),
                   updated_at = NOW()
               WHERE id = $2 AND filled_at IS NULL"#
        )
        .bind(latest_odds)
        .bind(id)
        .execute(&state.db_pool)
        .await;
        
        match update_result {
            Ok(result) if result.rows_affected() > 0 => {
                // 成功更新，构造上链任务
                if let Err(e) = submit_limit_order_to_chain(
                    state,
                    order_id,
                    user_id,
                    market_id,
                    amount,
                    latest_odds,
                    option,
                    signature,
                ).await {
                    tracing::error!("Failed to submit limit order {} to chain: {}", order_id, e);
                    // 回滚：重置 filled_at
                    let _ = sqlx::query("UPDATE orders SET filled_at = NULL WHERE id = $1")
                        .bind(id)
                        .execute(&state.db_pool)
                        .await;
                } else {
                    tracing::info!("Successfully matched and submitted limit order {}", order_id);
                }
            }
            Ok(_) => {
                tracing::warn!("Order {} was already matched by another process", order_id);
            }
            Err(e) => {
                tracing::error!("Failed to update order {} status: {}", order_id, e);
            }
        }
    }
    
    Ok(())
}

/// 获取市场的最新赔率
async fn get_latest_odds(
    pool: &sqlx::PgPool,
    market_id: i64,
    option: i16,
) -> Result<Option<f64>, sqlx::Error> {
    // 先尝试从 odds_ticks 获取（最精确）
    let tick_result = sqlx::query(
        r#"
        SELECT home_odds::DOUBLE PRECISION as home_odds, 
               away_odds::DOUBLE PRECISION as away_odds
        FROM odds_ticks
        WHERE match_id = CAST($1 AS TEXT)
        ORDER BY ts DESC
        LIMIT 1
        "#
    )
    .bind(market_id)
    .fetch_optional(pool)
    .await?;
    
    if let Some(row) = tick_result {
        let home_odds: f64 = row.try_get("home_odds").unwrap_or(0.0);
        let away_odds: f64 = row.try_get("away_odds").unwrap_or(0.0);
        let odds = if option == 0 { home_odds } else { away_odds };
        return Ok(Some(odds));
    }
    
    // 如果 odds_ticks 没有数据，从 markets 表获取
    let market_result = sqlx::query(
        r#"
        SELECT live_odds_home_bps, live_odds_away_bps, 
               odds_home_bps, odds_away_bps
        FROM markets
        WHERE id = $1
        "#
    )
    .bind(market_id)
    .fetch_optional(pool)
    .await?;
    
    if let Some(row) = market_result {
        let live_home_bps: Option<i32> = row.try_get("live_odds_home_bps").ok();
        let live_away_bps: Option<i32> = row.try_get("live_odds_away_bps").ok();
        let odds_home_bps: Option<i32> = row.try_get("odds_home_bps").ok();
        let odds_away_bps: Option<i32> = row.try_get("odds_away_bps").ok();
        
        // 优先使用 live odds，否则使用初始 odds
        let bps = if option == 0 {
            live_home_bps.or(odds_home_bps)
        } else {
            live_away_bps.or(odds_away_bps)
        };
        
        if let Some(bps_value) = bps {
            let odds = (bps_value as f64) / 10000.0;
            return Ok(Some(odds));
        }
    }
    
    Ok(None)
}

/// 提交限价单到链上
async fn submit_limit_order_to_chain(
    state: &AppState,
    order_id: i64,
    user_id: i64,
    market_id: i64,
    amount: f64,
    odds: f64,
    option: i16,
    signature: String,
) -> Result<(), String> {
    // 构造 RelayerTask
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
        priority: 1, // 限价单优先级稍高
        retry_count: 0,
        created_at: chrono::Utc::now().timestamp(),
    };
    
    // 发送到 tx_sender 通道
    state.tx_sender
        .send(task)
        .await
        .map_err(|e| format!("Failed to send task to channel: {}", e))?;
    
    tracing::info!("Submitted limit order {} to tx_sender", order_id);
    
    Ok(())
}
