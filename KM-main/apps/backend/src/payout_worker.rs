use crate::state::AppState;
use crate::repository::payout_repo;
use crate::onchain::eth::{EthConfig, KmarkTokenService, parse_evm_address};
use ethers::core::types::U256;
use std::sync::Arc;
use tokio::task::JoinHandle;

/// 启动 payout worker 后台任务
pub fn spawn_payout_worker(state: Arc<AppState>) -> JoinHandle<()> {
    tokio::spawn(async move {
        let interval_ms: u64 = std::env::var("PAYOUT_WORKER_INTERVAL_MS")
            .ok()
            .and_then(|s| s.parse().ok())
            .unwrap_or(3000);
        
        tracing::info!("Payout worker started with interval: {}ms", interval_ms);
        
        loop {
            if let Err(e) = process_pending_payouts(&state).await {
                tracing::error!("Payout worker error: {}", e);
            }
            tokio::time::sleep(std::time::Duration::from_millis(interval_ms)).await;
        }
    })
}

/// 处理待处理的 payout 请求
async fn process_pending_payouts(state: &AppState) -> Result<(), String> {
    // 每次处理最多 10 个请求，避免过载
    let pending_claims = payout_repo::get_pending_claims(&state.db_pool, 10)
        .await
        .map_err(|e| format!("Failed to fetch pending claims: {}", e))?;
    
    if pending_claims.is_empty() {
        return Ok(());
    }
    
    tracing::info!("Processing {} pending payout claims", pending_claims.len());
    
    for claim in pending_claims {
        // 标记为 processing，防止并发处理
        if let Err(e) = payout_repo::update_claim_status(
            &state.db_pool,
            claim.id,
            "processing",
            None,
            None,
        ).await {
            tracing::error!("Failed to mark claim {} as processing: {}", claim.id, e);
            continue;
        }
        
        // 执行链上 Mint
        match mint_payout_tokens(state, &claim).await {
            Ok(tx_hash) => {
                // 更新 claim 状态为成功
                if let Err(e) = payout_repo::update_claim_status(
                    &state.db_pool,
                    claim.id,
                    "succeeded",
                    Some(&tx_hash),
                    None,
                ).await {
                    tracing::error!("Failed to update claim {} status: {}", claim.id, e);
                    continue;
                }
                
                // 更新 orders.is_claimed
                if let Err(e) = sqlx::query("UPDATE orders SET is_claimed = TRUE, payout_signature = $1 WHERE id = $2")
                    .bind(&tx_hash)
                    .bind(claim.order_id)
                    .execute(&state.db_pool)
                    .await
                {
                    tracing::error!("Failed to update order {} is_claimed: {}", claim.order_id, e);
                }
                
                // 推送 SSE 通知
                crate::routes::sse_events::push_to_user(
                    state,
                    &claim.user_address,
                    "claim_success",
                    serde_json::json!({
                        "orderId": claim.order_id,
                        "claimId": claim.id,
                        "txHash": tx_hash,
                        "amount": claim.amount_wei
                    })
                ).await;
                
                tracing::info!(
                    "Successfully processed payout claim {} for order {}, tx: {}",
                    claim.id,
                    claim.order_id,
                    tx_hash
                );
            }
            Err(e) => {
                // 更新 claim 状态为失败
                let error_msg = format!("{}", e);
                if let Err(update_err) = payout_repo::update_claim_status(
                    &state.db_pool,
                    claim.id,
                    "failed",
                    None,
                    Some(&error_msg),
                ).await {
                    tracing::error!("Failed to update claim {} error status: {}", claim.id, update_err);
                }
                
                // 推送 SSE 失败通知
                crate::routes::sse_events::push_to_user(
                    state,
                    &claim.user_address,
                    "claim_failed",
                    serde_json::json!({
                        "orderId": claim.order_id,
                        "claimId": claim.id,
                        "error": error_msg
                    })
                ).await;
                
                tracing::error!(
                    "Failed to process payout claim {} for order {}: {}",
                    claim.id,
                    claim.order_id,
                    error_msg
                );
            }
        }
    }
    
    Ok(())
}

/// 执行链上 Mint 操作
async fn mint_payout_tokens(
    state: &AppState,
    claim: &payout_repo::PayoutClaim,
) -> Result<String, anyhow::Error> {
    // 获取 Token 地址配置
    let token_addr_env = std::env::var("TOKEN_ADDRESS")
        .or_else(|_| std::env::var("KMARK_TOKEN_ADDRESS"))
        .or_else(|_| std::env::var("NEXT_PUBLIC_KMARK_ADDR"))
        .or_else(|_| std::env::var("NEXT_PUBLIC_BSC_TOKEN_ADDRESS"))
        .map_err(|_| anyhow::anyhow!("Missing token address configuration"))?;
    
    // 解析用户地址
    let to_addr = parse_evm_address(&claim.user_address)
        .ok_or_else(|| anyhow::anyhow!("Invalid user address: {}", claim.user_address))?;
    
    // 创建 Eth 配置
    let cfg = EthConfig::from_env_for(&token_addr_env)?;
    
    // 创建 Token Service
    let svc = KmarkTokenService::new(cfg).await?;
    
    // 解析金额
    let amount_wei = U256::from_str_radix(&claim.amount_wei, 10)
        .map_err(|_| anyhow::anyhow!("Invalid amount_wei: {}", claim.amount_wei))?;
    
    // Gas 配置
    let gas_limit = std::env::var("GAS_LIMIT")
        .ok()
        .and_then(|s| s.parse::<u64>().ok())
        .map(U256::from)
        .unwrap_or(U256::from(200_000u64));
    
    let gas_price = std::env::var("MAX_GAS_PRICE")
        .ok()
        .and_then(|s| s.parse::<u64>().ok())
        .map(U256::from)
        .unwrap_or(U256::from(20_000_000_000u64));
    
    // 执行 Mint
    let receipt = svc.mint_kmark(to_addr, amount_wei, gas_limit, gas_price).await?;
    
    let tx_hash = format!("0x{:x}", receipt.transaction_hash);
    
    Ok(tx_hash)
}
