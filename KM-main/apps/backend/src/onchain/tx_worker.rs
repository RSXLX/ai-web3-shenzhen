use ethers::types::{Address, U256, Bytes, TxHash};
use ethers::types::transaction::eip2718::TypedTransaction;
use serde::{Serialize, Deserialize};
use tokio::sync::mpsc::{Receiver, Sender};
use std::sync::Arc;
use crate::onchain::nonce_manager::NonceProvider;
use crate::onchain::chain_service::ChainService;
use ethers::prelude::*;
use std::str::FromStr;
use std::collections::HashMap;
use sqlx::{PgPool, Row};
use crate::onchain::eth::{PredictionMarketCalls, PlaceBetCall};
use ethers::abi::AbiEncode;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RelayerTask {
    pub task_id: String,
    pub order_id: String,
    pub relayer_address: String, 
    pub to: String,           
    pub data: String,         // Hex String (0x prefixed)
    pub value: String,        // Hex String (0x prefixed)
    pub gas_limit: Option<u64>, 
    pub nonce: Option<u64>,     
    pub priority: u8,         
    pub retry_count: u32,     
    pub created_at: i64,      
}

pub async fn run_worker(
    mut rx: Receiver<RelayerTask>, 
    nonce_manager: Arc<dyn NonceProvider>, 
    chain_service: Arc<ChainService>,
    wallets: HashMap<Address, LocalWallet>,
    db_pool: PgPool
) {
    while let Some(task) = rx.recv().await {
        match process_task(&task, &nonce_manager, &chain_service, &wallets, &db_pool).await {
            Ok(_) => {
                tracing::info!("Task {} processed successfully", task.task_id);
            },
            Err(e) => {
                tracing::error!("Task {} failed: {:?}", task.task_id, e);
                // Update DB status to FAILED (cancelled)
                if let Ok(order_id) = task.order_id.parse::<i64>() {
                    let _ = sqlx::query("UPDATE orders SET status = 'cancelled', onchain_status = 'FAILED', error_msg = $1 WHERE order_id = $2")
                        .bind(e.to_string())
                        .bind(order_id)
                        .execute(&db_pool).await;
                }
            }
        }
    }
}

pub async fn recover_pending_orders(db_pool: &PgPool, tx_sender: &Sender<RelayerTask>) -> anyhow::Result<()> {
    let rows = sqlx::query(
        "SELECT order_id, market_id, amount, odds, option, signature FROM orders WHERE onchain_status = 'PENDING'"
    )
    .fetch_all(db_pool)
    .await?;

    let contract_addr = std::env::var("CONTRACT_ADDRESS").unwrap_or_else(|_| "0x0000000000000000000000000000000000000000".to_string());

    for row in rows {
        let order_id_i64: i64 = row.try_get("order_id")?;
        let market_id: i64 = row.try_get("market_id")?;
        let amount_str: String = row.try_get("amount")?;
        let odds_str: String = row.try_get("odds")?;
        let option: i16 = row.try_get("option")?;
        let signature_str: Option<String> = row.try_get("signature")?;

        if let Some(signature) = signature_str {
            let amount_f64 = amount_str.parse::<f64>().unwrap_or(0.0);
            let odds_f64 = odds_str.parse::<f64>().unwrap_or(0.0);
            
            let signature_bytes = Bytes::from_str(&signature).unwrap_or_default();

            // placeBet(marketId, amount, option, currentOdds, maxSlippage)
            let call = PredictionMarketCalls::PlaceBet(PlaceBetCall {
                market_id: U256::from(market_id),
                amount: U256::from((amount_f64 * 1e18) as u64),
                option: option as u8,
                current_odds: U256::from((odds_f64 * 100.0) as u64),
                max_slippage: U256::from(5u64),  // Default 5% slippage
            });

            let data_vec = call.encode();
            let data_hex = format!("0x{}", hex::encode(data_vec));

            let task = RelayerTask {
                task_id: uuid::Uuid::new_v4().to_string(),
                order_id: order_id_i64.to_string(),
                relayer_address: "".to_string(),
                to: contract_addr.clone(),
                data: data_hex,
                value: "0x0".to_string(),
                gas_limit: Some(500000), 
                nonce: None,
                priority: 0,
                retry_count: 0,
                created_at: chrono::Utc::now().timestamp(),
            };

            if let Err(e) = tx_sender.send(task).await {
                tracing::error!("Failed to recover task for order {}: {}", order_id_i64, e);
            } else {
                tracing::info!("Recovered pending order {}", order_id_i64);
            }
        } else {
            tracing::warn!("Skipping recovery for order {} due to missing signature", order_id_i64);
        }
    }
    Ok(())
}

async fn process_task(
    task: &RelayerTask, 
    nonce_manager: &Arc<dyn NonceProvider>, 
    chain_service: &Arc<ChainService>,
    wallets: &HashMap<Address, LocalWallet>,
    db_pool: &PgPool
) -> anyhow::Result<()> {
    let relayer_addr = if task.relayer_address.is_empty() {
        wallets.keys().next().cloned().ok_or_else(|| anyhow::anyhow!("No relayer wallets available"))?
    } else {
        Address::from_str(&task.relayer_address)?
    };

    let wallet = wallets.get(&relayer_addr).ok_or_else(|| anyhow::anyhow!("Relayer wallet not found"))?;
    
    // 2. Data & Value (prepare before retry loop)
    let data = Bytes::from_str(&task.data)?;
    let value_str = task.value.trim_start_matches("0x");
    let value = if value_str.is_empty() {
        U256::zero()
    } else {
        U256::from_str_radix(value_str, 16)?
    };
    let to_addr = Address::from_str(&task.to)?;

    // Retry loop for nonce issues
    const MAX_RETRIES: u32 = 3;
    let mut last_error: Option<anyhow::Error> = None;
    
    for attempt in 0..=MAX_RETRIES {
        if attempt > 0 {
            tracing::info!("Retry attempt {} for task {} after nonce sync", attempt, task.task_id);
        }
        
        // 1. Nonce - 每次重试都重新获取
        let nonce = if let Some(n) = task.nonce {
            U256::from(n)
        } else {
            match nonce_manager.get_next_nonce(relayer_addr).await {
                Ok(n) => n,
                Err(e) => {
                    last_error = Some(anyhow::anyhow!("Failed to get nonce: {}", e));
                    continue;
                }
            }
        };
        
        tracing::debug!("Using nonce {} for task {}", nonce, task.task_id);

        // 3. Gas Price
        let gas_price = match chain_service.get_gas_price().await {
            Ok(p) => p,
            Err(e) => {
                last_error = Some(anyhow::anyhow!("Failed to get gas price: {}", e));
                continue;
            }
        };

        // 4. Build Tx Request
        let mut tx_req = Eip1559TransactionRequest::new()
            .from(relayer_addr)
            .to(to_addr)
            .value(value)
            .data(data.clone())
            .nonce(nonce)
            .chain_id(wallet.chain_id())
            .max_fee_per_gas(gas_price)
            .max_priority_fee_per_gas(gas_price);

        // 5. Gas Limit
        if let Some(limit) = task.gas_limit {
            tx_req = tx_req.gas(limit);
        } else {
            let legacy_req = TransactionRequest::new()
                .from(relayer_addr)
                .to(to_addr)
                .data(data.clone())
                .value(value);
            
            match chain_service.estimate_gas(&legacy_req).await {
                Ok(estimated) => tx_req = tx_req.gas(estimated),
                Err(e) => {
                    last_error = Some(anyhow::anyhow!("Failed to estimate gas: {}", e));
                    continue;
                }
            }
        }

        // 6. Sign
        let typed_tx: TypedTransaction = tx_req.into();
        let signature = match wallet.sign_transaction(&typed_tx).await {
            Ok(s) => s,
            Err(e) => {
                last_error = Some(anyhow::anyhow!("Failed to sign transaction: {}", e));
                continue;
            }
        };
        let signed_tx = typed_tx.rlp_signed(&signature);

        // 7. Send
        match chain_service.send_raw_transaction(signed_tx).await {
            Ok(tx_hash) => {
                // 成功发送，返回结果
                return handle_tx_success(tx_hash, task, relayer_addr, db_pool, chain_service).await;
            }
            Err(e) => {
                let err_str = e.to_string();
                tracing::warn!("Transaction send failed (attempt {}): {}", attempt + 1, err_str);
                
                // 检查是否是 nonce 相关错误
                if err_str.contains("nonce too low") || err_str.contains("nonce") || err_str.contains("replacement transaction underpriced") {
                    tracing::info!("Detected nonce error, syncing from chain...");
                    
                    // 从链上同步 nonce
                    if let Err(sync_err) = nonce_manager.sync_from_chain(relayer_addr).await {
                        tracing::error!("Failed to sync nonce from chain: {}", sync_err);
                    } else {
                        tracing::info!("Successfully synced nonce from chain for {:?}", relayer_addr);
                    }
                    
                    last_error = Some(anyhow::anyhow!("{}", err_str));
                    // 继续下一次重试
                    continue;
                } else {
                    // 非 nonce 错误，直接返回失败
                    return Err(anyhow::anyhow!("{}", err_str));
                }
            }
        }
    }
    
    // 所有重试都失败了
    Err(last_error.unwrap_or_else(|| anyhow::anyhow!("Transaction failed after {} retries", MAX_RETRIES)))
}

// 抽取成功处理逻辑到单独函数
async fn handle_tx_success(
    tx_hash: TxHash,
    task: &RelayerTask,
    relayer_addr: Address,
    db_pool: &PgPool,
    chain_service: &Arc<ChainService>,
) -> anyhow::Result<()> {
    
    tracing::info!("Tx Sent: {:?} for Task {}", tx_hash, task.task_id);

    // 8. Update DB & Spawn Confirmation
    let order_id = task.order_id.parse::<i64>()?;
    let tx_hash_str = format!("{:?}", tx_hash);
    let relayer_addr_str = format!("{:?}", relayer_addr);
    
    // Status SUBMITTED only in onchain_status, also set status to placed (tx submitted successfully)
    sqlx::query("UPDATE orders SET status = 'placed', onchain_status = 'SUBMITTED', tx_hash = $1, relayer_address = $2 WHERE order_id = $3")
        .bind(&tx_hash_str)
        .bind(&relayer_addr_str)
        .bind(order_id)
        .execute(db_pool).await?;

    let db_clone = db_pool.clone();
    let cs_clone = chain_service.clone();
    let order_id_val = order_id;
    let tx_hash_val = tx_hash;

    tokio::spawn(async move {
        wait_for_confirmation(tx_hash_val, order_id_val, db_clone, cs_clone).await;
    });

    Ok(())
}

async fn wait_for_confirmation(tx_hash: TxHash, order_id: i64, db_pool: PgPool, chain_service: Arc<ChainService>) {
    let start_time = std::time::Instant::now();
    loop {
        if start_time.elapsed() > std::time::Duration::from_secs(120) {
            tracing::warn!("Order {} confirmation timed out", order_id);
            let _ = sqlx::query("UPDATE orders SET status = 'cancelled', onchain_status = 'FAILED', error_msg = 'Confirmation timeout' WHERE order_id = $1")
                .bind(order_id)
                .execute(&db_pool).await;
            break;
        }

        match chain_service.get_transaction_receipt(tx_hash).await {
            Ok(Some(receipt)) => {
                let raw_status = receipt.status.map(|s| s.as_u64());
                tracing::info!("Order {} receipt received: raw_status={:?}", order_id, raw_status);
                
                let status = if raw_status == Some(1) { "CONFIRMED" } else { "FAILED" };
                // Use i64 for gas_used to avoid f64/Decimal issues
                let gas_used = receipt.gas_used.unwrap_or_default().as_u64() as i64;
                
                tracing::info!("Order {} confirmed: status={}, gas_used={}", order_id, status, gas_used);
                
                if status == "CONFIRMED" {
                    let result = sqlx::query("UPDATE orders SET status = 'placed', onchain_status = 'CONFIRMED', gas_used = $1 WHERE order_id = $2")
                        .bind(gas_used)
                        .bind(order_id)
                        .execute(&db_pool).await;
                    match result {
                        Ok(r) => tracing::info!("Order {} status updated to placed, rows_affected={}", order_id, r.rows_affected()),
                        Err(e) => tracing::error!("Order {} failed to update status: {}", order_id, e),
                    }
                } else {
                    let _ = sqlx::query("UPDATE orders SET status = 'cancelled', onchain_status = 'FAILED', gas_used = $1 WHERE order_id = $2")
                        .bind(gas_used)
                        .bind(order_id)
                        .execute(&db_pool).await;
                }
                break;
            }
            Ok(None) => {
                tokio::time::sleep(std::time::Duration::from_secs(2)).await;
            }
            Err(e) => {
                tracing::error!("Failed to get receipt for {}: {:?}", order_id, e);
                tokio::time::sleep(std::time::Duration::from_secs(2)).await;
            }
        }
    }
}
