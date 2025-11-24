use kmarket_backend::onchain::eth::{EthConfig, EthSettlementService, SettlementResult};
use ethers::types::U256;

#[tokio::main]
async fn main() {
    dotenv::dotenv().ok();
    let args: Vec<String> = std::env::args().collect();
    if args.len() < 2 {
        eprintln!("usage: settle_market <market_id> [result(1|2|3)] [contract_address]");
        return;
    }
    let market_id: u64 = args[1].parse().unwrap_or(0);
    if market_id == 0 { eprintln!("invalid market_id"); return; }
    let result_code: u8 = if args.len() >= 3 { args[2].parse().unwrap_or(1) } else { 1 };
    let addr = if args.len() >= 4 { args[3].clone() } else { std::env::var("CONTRACT_ADDRESS").unwrap_or_default() };
    if addr.is_empty() { eprintln!("missing contract_address"); return; }
    let cfg = match EthConfig::from_env_for(&addr) { Ok(c) => c, Err(e) => { eprintln!("config_error={}", e); return; } };
    let svc = match EthSettlementService::new(cfg.clone()).await { Ok(s) => s, Err(e) => { eprintln!("service_error={}", e); return; } };
    let res = match result_code { 1 => SettlementResult::OptionA, 2 => SettlementResult::OptionB, 3 => SettlementResult::Draw, _ => SettlementResult::OptionA };
    println!("contract_address={}", addr);
    println!("chain_id={}", cfg.chain_id);
    println!("market_id={}", market_id);
    println!("result_code={}", result_code);
    match svc.settle(U256::from(market_id), res, cfg.gas_limit, cfg.max_gas_price).await {
        Ok(rc) => {
            println!("tx_hash={:?}", rc.transaction_hash);
            println!("block={:?}", rc.block_number);
            println!("gas_used={:?}", rc.gas_used);
        }
        Err(e) => {
            println!("settle_error={}", e);
        }
    }
}