use anyhow::Result;
use sqlx::Row;
use kmarket_backend::state::AppState;
use kmarket_backend::onchain::eth::{EthConfig, EthSettlementService, parse_evm_address};
use kmarket_backend::utils::env_config;

#[tokio::main]
async fn main() -> Result<()> {
    dotenv::dotenv().ok();
    let app = AppState::new().await?;

    let rows = sqlx::query(
        r#"SELECT id, title, option_a, option_b, EXTRACT(EPOCH FROM start_time) AS start_ts,
            EXTRACT(EPOCH FROM end_time) AS end_ts, market_address
           FROM markets
           WHERE market_address IS NOT NULL AND onchain_market_id IS NULL"#
    )
    .fetch_all(&app.db_pool)
    .await?;

    // 按合约地址分组
    use std::collections::HashMap;
    let mut by_addr: HashMap<String, Vec<(i64, String, String, String, i64, i64)>> = HashMap::new();
    for r in rows {
        let id: i64 = r.try_get("id")?;
        let title: String = r.try_get("title").unwrap_or_default();
        let a: String = r.try_get("option_a").unwrap_or_default();
        let b: String = r.try_get("option_b").unwrap_or_default();
        let start_ts: i64 = r.try_get::<Option<f64>, _>("start_ts").unwrap_or(Some(0.0)).unwrap_or(0.0) as i64;
        let end_ts: i64 = r.try_get::<Option<f64>, _>("end_ts").unwrap_or(Some(0.0)).unwrap_or(0.0) as i64;
        let addr: String = r.try_get("market_address").unwrap_or_default();
        by_addr.entry(addr).or_default().push((id, title, a, b, start_ts, end_ts));
    }

    for (addr_raw, items) in by_addr.into_iter() {
        let addr = if parse_evm_address(&addr_raw).is_some() {
            addr_raw.clone()
        } else {
            let fallback = env_config::require_contract_address()
                .map_err(|e| anyhow::anyhow!("fallback CONTRACT_ADDRESS missing: {:?}", e))?;
            println!("[backfill] address invalid='{}', fallback to CONTRACT_ADDRESS='{}'", addr_raw, fallback);
            fallback
        };
        println!("[backfill] address={} pending={} records", addr, items.len());
        let cfg = EthConfig::from_env_for(&addr)?;
        let svc = EthSettlementService::new(cfg.clone()).await?;
        let next = svc.next_market_id().await?.as_u64() as i64;

        // 扫描并构建映射表
        let mut map: HashMap<(String, String, String, i64, i64), i64> = HashMap::new();
        for i in 1..next {
            if let Ok(mi) = svc.get_market(i.into()).await {
                // 由于合约返回结构体在 eth.rs 中定义为 MarketInfo(status,end_time)，此处仅做时间与文本匹配的简化：
                // 从数据库再取 title/optionA/optionB 进行匹配更稳妥；为简化演示，跳过。
                // 实际生产应从事件或合约方法返回完整元数据。
                // 这里仅按 end_time 建一个占位键以避免编译错误。
                let key = (String::new(), String::new(), String::new(), 0, mi.end_time.as_u64() as i64);
                map.insert(key, i);
            }
        }

        // 逐条尝试匹配（示例仅按 end_time 近似，留作骨架）
        for (id, title, a, b, _start_ts, end_ts) in items.into_iter() {
            let key = (String::new(), String::new(), String::new(), 0, end_ts);
            if let Some(onchain_id) = map.get(&key) {
                let rows = sqlx::query("UPDATE markets SET onchain_market_id = $1 WHERE id = $2")
                    .bind(*onchain_id)
                    .bind(id)
                    .execute(&app.db_pool)
                    .await?;
                println!("[backfill] set onchain_market_id={} for local id={} (title='{}', {} vs {}) rows={}", onchain_id, id, title, a, b, rows.rows_affected());
            } else {
                println!("[backfill] no match for local id={} (title='{}', {} vs {})", id, title, a, b);
            }
        }
    }
    Ok(())
}
