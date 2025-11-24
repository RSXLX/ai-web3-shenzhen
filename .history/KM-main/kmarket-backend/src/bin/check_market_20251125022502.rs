use kmarket_backend::onchain::eth::{EthConfig, EthSettlementService, MarketStatus};
use ethers::types::U256;

#[tokio::main]
async fn main() {
    dotenv::dotenv().ok();
    let args: Vec<String> = std::env::args().collect();
    if args.len() < 2 {
        eprintln!("usage: check_market <market_id> [contract_address]");
        return;
    }
    let market_id: u64 = args[1].parse().unwrap_or(0);
    if market_id == 0 {
        eprintln!("invalid market_id");
        return;
    }
    let addr = if args.len() >= 3 { args[2].clone() } else { std::env::var("CONTRACT_ADDRESS").unwrap_or_default() };
    if addr.is_empty() {
        eprintln!("missing contract_address");
        return;
    }
    let cfg = match EthConfig::from_env_for(&addr) { Ok(c) => c, Err(e) => { eprintln!("config_error: {}", e); return; } };
    let svc = match EthSettlementService::new(cfg.clone()).await { Ok(s) => s, Err(e) => { eprintln!("service_error: {}", e); return; } };
    let mid = U256::from(market_id);
    match svc.get_market(mid).await {
        Ok(mi) => {
            let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs();
            println!("contract_address={}", addr);
            println!("chain_id={}", cfg.chain_id);
            println!("market_id={}", market_id);
            println!("status={}", mi.status);
            println!("end_time={}", mi.end_time);
            println!("now={}", now);
            if let Ok(next_id) = svc.next_market_id().await { println!("nextMarketId={}", next_id); }
            if let Ok(stats) = svc.get_market_stats(mid).await { println!("stats.totalBetsA={}", stats.0); println!("stats.totalBetsB={}", stats.1); println!("stats.totalAmountA={}", stats.2); println!("stats.totalAmountB={}", stats.3); println!("stats.totalOrders={}", stats.4); }
            match svc.validate_settlement(mid).await {
                Ok(()) => println!("validation=ok"),
                Err(e) => println!("validation=err reason={}", e),
            }
        }
        Err(e) => {
            println!("get_market_error={}", e);
            if let Ok(next_id) = svc.next_market_id().await { println!("nextMarketId={}", next_id); }
            if let Ok(stats) = svc.get_market_stats(mid).await { println!("stats.totalBetsA={}", stats.0); println!("stats.totalBetsB={}", stats.1); println!("stats.totalAmountA={}", stats.2); println!("stats.totalAmountB={}", stats.3); println!("stats.totalOrders={}", stats.4); }
        }
    }
}