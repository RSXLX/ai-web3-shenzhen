use std::time::Duration;
use sqlx::Row;
use tokio::task::JoinHandle;
use crate::state::AppState;
use crate::repository::order_repo::OrderRepository;

pub fn spawn_risk_daemon(state: AppState) -> JoinHandle<()> {
    tokio::spawn(async move {
        let enabled = std::env::var("ENABLE_LIQUIDATION").ok().map(|v| v == "true").unwrap_or(false);
        if !enabled { return; }
        let interval_ms = std::env::var("RISK_SCAN_INTERVAL_MS").ok().and_then(|s| s.parse::<u64>().ok()).unwrap_or(5000);
        let drawdown_bps = std::env::var("RISK_DRAW_DOWN_BPS").ok().and_then(|s| s.parse::<i64>().ok()).unwrap_or(5000);
        let repo = OrderRepository::new(state.db_pool.clone());
        loop {
            let rows = sqlx::query(
                r#"SELECT o.id, o.version, o.amount::DOUBLE PRECISION as amount, o.odds::DOUBLE PRECISION as odds, o.option, m.live_odds_home_bps, m.live_odds_away_bps
                   FROM orders o JOIN markets m ON m.id = o.market_id WHERE o.status = 'placed'"#
            )
            .fetch_all(&state.db_pool)
            .await
            .unwrap_or_default();
            for r in rows {
                let id: i64 = r.try_get("id").unwrap_or(0);
                let version: i32 = r.try_get("version").unwrap_or(0);
                let amount: f64 = r.try_get("amount").unwrap_or(0.0);
                let odds: f64 = r.try_get("odds").unwrap_or(1.0);
                let option: i16 = r.try_get("option").unwrap_or(0);
                let home_bps: i32 = r.try_get("live_odds_home_bps").unwrap_or(0);
                let away_bps: i32 = r.try_get("live_odds_away_bps").unwrap_or(0);
                let live_home = (home_bps as f64) / 10000.0;
                let live_away = (away_bps as f64) / 10000.0;
                let live_odds = if option == 0 { if live_home > 0.0 { live_home } else { odds } } else { if live_away > 0.0 { live_away } else { odds } };
                let mark_close_price = amount * live_odds;
                let close_pnl = mark_close_price - amount;
                let loss_ratio_bps = if amount > 0.0 { ((-close_pnl.max(0.0)) / amount * 10000.0) as i64 } else { 0 };
                if close_pnl < 0.0 && loss_ratio_bps >= drawdown_bps {
                    let _ = repo.liquidate_with_close_fields(id, version, Some(mark_close_price), Some(close_pnl), Some("drawdown".to_string())).await;
                }
            }
            tokio::time::sleep(Duration::from_millis(interval_ms)).await;
        }
    })
}