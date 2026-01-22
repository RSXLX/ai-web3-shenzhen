use crate::state::AppState;
use crate::repository::order_repo::OrderRepository;
use std::sync::Arc;
use tokio::task::JoinHandle;
use sqlx::Row;

/// 启动止盈止损守护进程
pub fn spawn_tp_sl_daemon(state: Arc<AppState>) -> JoinHandle<()> {
    tokio::spawn(async move {
        let interval_ms: u64 = std::env::var("TP_SL_SCAN_INTERVAL_MS")
            .ok()
            .and_then(|s| s.parse().ok())
            .unwrap_or(3000);
        
        tracing::info!("TP/SL daemon started with interval: {}ms", interval_ms);
        
        loop {
            if let Err(e) = scan_and_process_tp_sl(&state).await {
                tracing::error!("TP/SL daemon error: {}", e);
            }
            tokio::time::sleep(std::time::Duration::from_millis(interval_ms)).await;
        }
    })
}

/// 扫描并处理止盈止损订单
async fn scan_and_process_tp_sl(state: &AppState) -> Result<(), String> {
    // 1. 查询所有待监控的订单
    // 条件：status='placed' AND (take_profit_odds IS NOT NULL OR stop_loss_odds IS NOT NULL) AND tp_sl_status != 'triggered'
    let orders = sqlx::query(
        r#"
        SELECT o.id, o.order_id, o.user_id, o.market_id, o.amount, o.odds, 
               o.option, o.take_profit_odds, o.stop_loss_odds, o.leverage, o.margin
        FROM orders o
        WHERE o.status = 'placed'
          AND (o.take_profit_odds IS NOT NULL OR o.stop_loss_odds IS NOT NULL)
          AND (o.tp_sl_status IS NULL OR o.tp_sl_status = 'none')
        ORDER BY o.created_at ASC
        LIMIT 100
        "#
    )
    .fetch_all(&state.db_pool)
    .await
    .map_err(|e| format!("Failed to fetch TP/SL orders: {}", e))?;
    
    if orders.is_empty() {
        return Ok(());
    }
    
    tracing::info!("Processing {} orders with TP/SL settings", orders.len());
    
    for row in orders {
        let id: i64 = row.try_get("id").unwrap_or(0);
        let order_id: i64 = row.try_get("order_id").unwrap_or(0);
        let market_id: i64 = row.try_get("market_id").unwrap_or(0);
        let option: i16 = row.try_get("option").unwrap_or(0);
        let entry_odds: f64 = row.try_get::<String, _>("odds")
            .ok()
            .and_then(|s| s.parse().ok())
            .unwrap_or(0.0);
        let amount: f64 = row.try_get::<String, _>("amount")
            .ok()
            .and_then(|s| s.parse().ok())
            .unwrap_or(0.0);
        
        let take_profit_odds: Option<f64> = row.try_get::<String, _>("take_profit_odds")
            .ok()
            .and_then(|s| s.parse().ok());
        let stop_loss_odds: Option<f64> = row.try_get::<String, _>("stop_loss_odds")
            .ok()
            .and_then(|s| s.parse().ok());
        
        let leverage: Option<i16> = row.try_get("leverage").ok();
        let margin: Option<f64> = row.try_get::<String, _>("margin")
            .ok()
            .and_then(|s| s.parse().ok());
        
        // 2. 获取当前赔率
        let current_odds = match get_latest_odds(&state.db_pool, market_id, option).await {
            Ok(Some(odds)) => odds,
            Ok(None) => {
                tracing::debug!("No current odds for market {}, order {}", market_id, order_id);
                continue;
            }
            Err(e) => {
                tracing::error!("Failed to get current odds for market {}: {}", market_id, e);
                continue;
            }
        };
        
        // 3. 检查止盈条件
        let take_profit_triggered = if let Some(tp_odds) = take_profit_odds {
            current_odds >= tp_odds
        } else {
            false
        };
        
        // 4. 检查止损条件
        let stop_loss_triggered = if let Some(sl_odds) = stop_loss_odds {
            current_odds <= sl_odds
        } else {
            false
        };
        
        // 5. 如果任一条件触发，执行平仓
        if take_profit_triggered || stop_loss_triggered {
            let trigger_type = if take_profit_triggered { "take_profit" } else { "stop_loss" };
            
            tracing::info!(
                "TP/SL triggered for order {}: type={}, entry_odds={:.2}, current_odds={:.2}, target={:.2}",
                order_id,
                trigger_type,
                entry_odds,
                current_odds,
                if take_profit_triggered { take_profit_odds.unwrap() } else { stop_loss_odds.unwrap() }
            );
            
            // 执行自动平仓
            if let Err(e) = auto_close_order(
                &state.db_pool,
                id,
                order_id,
                entry_odds,
                current_odds,
                amount,
                leverage,
                margin,
                trigger_type,
            ).await {
                tracing::error!("Failed to auto-close order {}: {}", order_id, e);
            } else {
                tracing::info!("Successfully auto-closed order {} via {}", order_id, trigger_type);
            }
        }
    }
    
    Ok(())
}

/// 获取市场的最新赔率（复用 limit_order_daemon 的逻辑）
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

/// 自动平仓订单
async fn auto_close_order(
    pool: &sqlx::PgPool,
    order_internal_id: i64,
    order_id: i64,
    entry_odds: f64,
    close_odds: f64,
    amount: f64,
    leverage: Option<i16>,
    margin: Option<f64>,
    trigger_type: &str,
) -> Result<(), String> {
    // 计算平仓价格和盈亏
    let (close_price, close_pnl) = calculate_close_pnl(
        entry_odds,
        close_odds,
        amount,
        leverage,
        margin,
    );
    
    // 开启事务
    let mut tx = pool.begin().await
        .map_err(|e| format!("Failed to begin transaction: {}", e))?;
    
    // 1. 更新订单状态为已取消（自动平仓）
    let update_result = sqlx::query(
        r#"
        UPDATE orders 
        SET status = 'cancelled',
            tp_sl_status = 'triggered',
            close_price = $1,
            close_pnl = $2,
            closed_at = NOW(),
            updated_at = NOW()
        WHERE id = $3 AND status = 'placed'
        "#
    )
    .bind(close_price)
    .bind(close_pnl)
    .bind(order_internal_id)
    .execute(&mut *tx)
    .await
    .map_err(|e| format!("Failed to update order: {}", e))?;
    
    if update_result.rows_affected() == 0 {
        return Err(format!("Order {} was already closed", order_id));
    }
    
    // 2. 插入审计日志
    let audit_detail = serde_json::json!({
        "trigger_type": trigger_type,
        "entry_odds": entry_odds,
        "close_odds": close_odds,
        "close_price": close_price,
        "close_pnl": close_pnl,
        "auto_closed": true,
    });
    
    sqlx::query(
        r#"INSERT INTO order_audits (order_id, action, detail) VALUES ($1, 'tp_sl_auto_closed', $2::jsonb)"#
    )
    .bind(order_id)
    .bind(audit_detail)
    .execute(&mut *tx)
    .await
    .map_err(|e| format!("Failed to insert audit: {}", e))?;
    
    // 提交事务
    tx.commit().await
        .map_err(|e| format!("Failed to commit transaction: {}", e))?;
    
    Ok(())
}

/// 计算平仓盈亏
fn calculate_close_pnl(
    entry_odds: f64,
    close_odds: f64,
    amount: f64,
    leverage: Option<i16>,
    margin: Option<f64>,
) -> (f64, f64) {
    // 如果有杠杆
    if let (Some(lev), Some(mar)) = (leverage, margin) {
        if lev > 1 {
            // 杠杆交易：盈亏基于赔率变化和保证金
            // close_price = margin * (close_odds / entry_odds) * leverage
            // close_pnl = close_price - margin
            let multiplier = close_odds / entry_odds;
            let close_price = mar * multiplier * (lev as f64);
            let close_pnl = close_price - mar;
            return (close_price, close_pnl);
        }
    }
    
    // 普通订单：close_price = amount * close_odds
    let close_price = amount * close_odds;
    let close_pnl = close_price - amount;
    (close_price, close_pnl)
}
