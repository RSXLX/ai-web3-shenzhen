use crate::state::AppState;
use crate::repository::rewards_repo;
use crate::onchain::eth::{EthConfig, KmarkTokenService, parse_evm_address};
use chrono::Utc;
use ethers::core::types::U256;

pub fn spawn_claims_worker(state: std::sync::Arc<AppState>) -> tokio::task::JoinHandle<()> {
    tokio::spawn(async move {
        let interval_ms: u64 = std::env::var("CLAIMS_WORKER_INTERVAL_MS").ok().and_then(|s| s.parse().ok()).unwrap_or(5000);
        loop {
            // fetch latest pending claims
            let _ = process_pending_claims(&state).await;
            tokio::time::sleep(std::time::Duration::from_millis(interval_ms)).await;
        }
    })
}

async fn process_pending_claims(state: &AppState) -> Result<(), String> {
    // Simple strategy: process latest pending for each address today
    let today = Utc::now().date_naive();
    // naive fetch: pull any claim today then filter pending in code
    // optimization: add SQL where status='pending' if available in repo functions
    // We'll reuse get_any_claim_by_address_and_date by scanning distinct addresses from daily_checkins
    let addrs = sqlx::query_scalar::<_, String>("SELECT DISTINCT address FROM daily_checkins WHERE date_utc = $1")
        .bind(today)
        .fetch_all(&state.db_pool)
        .await
        .map_err(|e| format!("list addresses failed: {}", e))?;
    for addr in addrs {
        if let Ok(Some(c)) = rewards_repo::get_any_claim_by_address_and_date(&state.db_pool, &addr, today).await {
            if c.status != "pending" { continue; }
            let token_addr_env = std::env::var("TOKEN_ADDRESS")
                .or_else(|_| std::env::var("KMARK_TOKEN_ADDRESS"))
                .or_else(|_| std::env::var("NEXT_PUBLIC_KMARK_ADDR"))
                .or_else(|_| std::env::var("NEXT_PUBLIC_BSC_TOKEN_ADDRESS"))
                .map_err(|_| "missing token address".to_string())?;
            let to_addr = parse_evm_address(&addr).ok_or_else(|| "bad wallet address".to_string())?;
            let cfg = EthConfig::from_env_for(&token_addr_env).map_err(|e| format!("cfg: {}", e))?;
            let svc = KmarkTokenService::new(cfg).await.map_err(|e| format!("svc: {}", e))?;
            let gas_limit = std::env::var("GAS_LIMIT").ok().and_then(|s| s.parse::<u64>().ok()).map(U256::from).unwrap_or(U256::from(200_000u64));
            let gas_price = std::env::var("MAX_GAS_PRICE").ok().and_then(|s| s.parse::<u64>().ok()).map(U256::from).unwrap_or(U256::from(20_000_000_000u64));
            let amount_wei = c.amount_wei.clone();
            let amount_u256 = U256::from_str_radix(&amount_wei.to_string(), 10).unwrap_or(U256::zero());
            match svc.mint_kmark(to_addr, amount_u256, gas_limit, gas_price).await {
                Ok(rcpt) => {
                    let tx_hash = format!("0x{:x}", rcpt.transaction_hash);
                    let _ = rewards_repo::update_claim_status(&state.db_pool, c.id, "succeeded", Some(&tx_hash), None).await;
                },
                Err(e) => {
                    let _ = rewards_repo::update_claim_status(&state.db_pool, c.id, "failed", None, Some(&format!("{}", e))).await;
                }
            }
        }
    }
    Ok(())
}