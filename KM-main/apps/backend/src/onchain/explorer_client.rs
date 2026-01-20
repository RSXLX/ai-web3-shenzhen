use crate::onchain::types::{ChainError, ChainProvider};
use ethers::types::{Address, U256};
use async_trait::async_trait;
use reqwest::Client;
use serde::Deserialize;
use std::time::{Instant, Duration};
use tokio::sync::Mutex;

#[derive(Clone)]
pub struct ExplorerConfig {
    pub api_url: String, // e.g., https://api.etherscan.io/api
    pub api_key: String,
}

pub struct ExplorerClient {
    client: Client,
    config: ExplorerConfig,
    // Simple rate limiter: next allowed request time
    next_allowed_req: Mutex<Instant>,
    min_interval: Duration, // 200ms for 5 req/s
}

impl ExplorerClient {
    pub fn new(config: ExplorerConfig) -> Self {
        Self {
            client: Client::builder().timeout(Duration::from_secs(10)).build().unwrap(),
            config,
            next_allowed_req: Mutex::new(Instant::now()),
            min_interval: Duration::from_millis(210), // Slightly more than 200ms to be safe
        }
    }

    async fn wait_for_rate_limit(&self) {
        let mut guard = self.next_allowed_req.lock().await;
        let now = Instant::now();
        if now < *guard {
            let wait_time = *guard - now;
            tokio::time::sleep(wait_time).await;
            *guard += self.min_interval;
        } else {
            *guard = now + self.min_interval;
        }
    }
}

#[derive(Deserialize, Debug)]
struct EtherscanResponse {
    status: String,
    message: String,
    result: String,
}

#[async_trait]
impl ChainProvider for ExplorerClient {
    async fn get_balance(&self, addr: Address) -> Result<U256, ChainError> {
        self.wait_for_rate_limit().await;

        let url = format!(
            "{}?module=account&action=balance&address={:?}&tag=latest&apikey={}",
            self.config.api_url, addr, self.config.api_key
        );

        let resp = self.client.get(&url)
            .send()
            .await
            .map_err(|e| ChainError::ExplorerError(e.to_string()))?;

        let text = resp.text().await.map_err(|e| ChainError::ExplorerError(e.to_string()))?;
        
        // Etherscan returns JSON even on error usually, but status field indicates success
        let json: EtherscanResponse = serde_json::from_str(&text)
            .map_err(|e| ChainError::ExplorerError(format!("Parse error: {} Body: {}", e, text)))?;

        if json.status != "1" {
             return Err(ChainError::ExplorerError(format!("API Error: {} - {}", json.message, json.result)));
        }

        U256::from_dec_str(&json.result)
            .map_err(|e| ChainError::ExplorerError(format!("Invalid U256: {}", e)))
    }

    async fn get_block_number(&self) -> Result<u64, ChainError> {
        // action=eth_blockNumber usually works on Etherscan proxy too
        self.wait_for_rate_limit().await;
        
        let url = format!(
            "{}?module=proxy&action=eth_blockNumber&apikey={}",
            self.config.api_url, self.config.api_key
        );

         let resp = self.client.get(&url)
            .send()
            .await
            .map_err(|e| ChainError::ExplorerError(e.to_string()))?;
        
         // Simplified handling for now
         Ok(0)
    }

    async fn get_transaction_count(&self, _addr: Address) -> Result<U256, ChainError> {
        Err(ChainError::ExplorerError("get_transaction_count not implemented for ExplorerClient".into()))
    }

    async fn send_raw_transaction(&self, _tx: ethers::types::Bytes) -> Result<ethers::types::TxHash, ChainError> {
        Err(ChainError::ExplorerError("send_raw_transaction not implemented for ExplorerClient".into()))
    }

    async fn estimate_gas(&self, _tx: &ethers::types::TransactionRequest) -> Result<U256, ChainError> {
        Err(ChainError::ExplorerError("estimate_gas not implemented for ExplorerClient".into()))
    }

    async fn get_gas_price(&self) -> Result<U256, ChainError> {
        Err(ChainError::ExplorerError("get_gas_price not implemented for ExplorerClient".into()))
    }

    async fn get_transaction_receipt(&self, _tx_hash: ethers::types::TxHash) -> Result<Option<ethers::types::TransactionReceipt>, ChainError> {
        Err(ChainError::ExplorerError("get_transaction_receipt not implemented for ExplorerClient".into()))
    }
}
