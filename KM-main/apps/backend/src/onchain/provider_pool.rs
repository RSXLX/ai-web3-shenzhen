use std::sync::Arc;
use std::time::Duration;
use tokio::sync::RwLock;
use ethers::providers::{Provider, Http, Middleware};
use ethers::types::{Address, U256};
use crate::onchain::types::{ChainError, ChainProvider};
use async_trait::async_trait;
use std::convert::TryFrom;

#[derive(Clone, Debug)]
pub struct NodeConfig {
    pub url: String,
    pub priority: u8, // Lower is better
}

#[derive(Clone)]
struct Node {
    config: NodeConfig,
    provider: Provider<Http>,
    healthy: bool,
    failures: u32,
}

pub struct ProviderPool {
    nodes: Arc<RwLock<Vec<Node>>>,
}

impl ProviderPool {
    pub fn new(configs: Vec<NodeConfig>) -> Result<Self, ChainError> {
        if configs.is_empty() {
            return Err(ChainError::ConfigError("No RPC nodes configured".into()));
        }

        let mut nodes = Vec::new();
        for cfg in configs {
            let provider = Provider::<Http>::try_from(cfg.url.clone())
                .map_err(|e| ChainError::ConfigError(format!("Invalid URL {}: {}", cfg.url, e)))?;
            
            nodes.push(Node {
                config: cfg,
                provider,
                healthy: true, // Optimistic start
                failures: 0,
            });
        }

        // Sort by priority
        nodes.sort_by_key(|n| n.config.priority);

        let pool = Self {
            nodes: Arc::new(RwLock::new(nodes)),
        };

        // Spawn health check task
        let pool_clone = pool.clone();
        tokio::spawn(async move {
            pool_clone.health_check_loop().await;
        });

        Ok(pool)
    }

    // Cloning the pool is cheap (Arc)
    pub fn clone(&self) -> Self {
        Self { nodes: self.nodes.clone() }
    }

    async fn health_check_loop(&self) {
        loop {
            tokio::time::sleep(Duration::from_secs(15)).await;
            self.check_nodes().await;
        }
    }

    async fn check_nodes(&self) {
        let nodes_snapshot = {
            let guard = self.nodes.read().await;
            guard.clone()
        };

        for (idx, node) in nodes_snapshot.iter().enumerate() {
            // Timeout for check
            let check_result = tokio::time::timeout(
                Duration::from_secs(5),
                node.provider.get_block_number()
            ).await;

            let healthy = match check_result {
                Ok(Ok(_)) => true,
                _ => false,
            };

            let mut guard = self.nodes.write().await;
            if let Some(n) = guard.get_mut(idx) {
                // Ensure we are updating the correct node
                if n.config.url == node.config.url {
                     if healthy {
                         if !n.healthy {
                             tracing::info!("RPC Node recovered: {}", n.config.url);
                         }
                         n.healthy = true;
                         n.failures = 0;
                     } else {
                         n.failures += 1;
                         if n.failures >= 3 && n.healthy {
                             n.healthy = false;
                             tracing::warn!("RPC Node marked unhealthy: {}", n.config.url);
                         }
                     }
                }
            }
        }
    }

    // Returns provider and its URL
    pub async fn get_best_provider(&self) -> Result<(Provider<Http>, String), ChainError> {
        let guard = self.nodes.read().await;
        for node in guard.iter() {
            if node.healthy {
                return Ok((node.provider.clone(), node.config.url.clone()));
            }
        }
        Err(ChainError::NoHealthyNodes)
    }

    // Helper to get a different provider (for consensus)
    pub async fn get_secondary_provider(&self, primary_url: &str) -> Result<(Provider<Http>, String), ChainError> {
        let guard = self.nodes.read().await;
        for node in guard.iter() {
            if node.healthy && node.config.url != primary_url {
                return Ok((node.provider.clone(), node.config.url.clone()));
            }
        }
        Err(ChainError::NoHealthyNodes)
    }
}

#[async_trait]
impl ChainProvider for ProviderPool {
    async fn get_balance(&self, addr: Address) -> Result<U256, ChainError> {
        let mut attempts = 0;
        let max_attempts = 3;
        loop {
            let (provider, _url) = match self.get_best_provider().await {
                Ok(p) => p,
                Err(e) => return Err(e),
            };
            
            match provider.get_balance(addr, None).await {
                Ok(bal) => return Ok(bal),
                Err(e) => {
                    attempts += 1;
                    tracing::warn!("RPC get_balance failed (attempt {}): {}", attempts, e);
                    if attempts >= max_attempts {
                        return Err(ChainError::ProviderError(e.to_string()));
                    }
                    tokio::time::sleep(Duration::from_millis(200)).await;
                }
            }
        }
    }

    async fn get_block_number(&self) -> Result<u64, ChainError> {
        let (provider, _) = self.get_best_provider().await?;
        provider.get_block_number().await
            .map(|n| n.as_u64())
            .map_err(|e| ChainError::ProviderError(e.to_string()))
    }

    async fn get_transaction_count(&self, addr: Address) -> Result<U256, ChainError> {
        let mut attempts = 0;
        let max_attempts = 3;
        loop {
            let (provider, _url) = match self.get_best_provider().await {
                Ok(p) => p,
                Err(e) => return Err(e),
            };
            
            // Use Pending for latest nonce
            match provider.get_transaction_count(addr, Some(ethers::types::BlockNumber::Pending.into())).await {
                Ok(nonce) => return Ok(nonce),
                Err(e) => {
                    attempts += 1;
                    tracing::warn!("RPC get_transaction_count failed (attempt {}): {}", attempts, e);
                    if attempts >= max_attempts {
                        return Err(ChainError::ProviderError(e.to_string()));
                    }
                    tokio::time::sleep(Duration::from_millis(200)).await;
                }
            }
        }
    }

    async fn send_raw_transaction(&self, tx: ethers::types::Bytes) -> Result<ethers::types::TxHash, ChainError> {
        let (provider, _) = self.get_best_provider().await?;
        let pending = provider.send_raw_transaction(tx).await
            .map_err(|e| ChainError::ProviderError(e.to_string()))?;
        Ok(pending.tx_hash())
    }

    async fn estimate_gas(&self, tx: &ethers::types::TransactionRequest) -> Result<U256, ChainError> {
        let (provider, _) = self.get_best_provider().await?;
        let typed_tx: ethers::types::transaction::eip2718::TypedTransaction = tx.clone().into();
        provider.estimate_gas(&typed_tx, None).await
            .map_err(|e| ChainError::ProviderError(e.to_string()))
    }

    async fn get_gas_price(&self) -> Result<U256, ChainError> {
        let (provider, _) = self.get_best_provider().await?;
        provider.get_gas_price().await
            .map_err(|e| ChainError::ProviderError(e.to_string()))
    }

    async fn get_transaction_receipt(&self, tx_hash: ethers::types::TxHash) -> Result<Option<ethers::types::TransactionReceipt>, ChainError> {
        let (provider, _) = self.get_best_provider().await?;
        provider.get_transaction_receipt(tx_hash).await
            .map_err(|e| ChainError::ProviderError(e.to_string()))
    }
}
