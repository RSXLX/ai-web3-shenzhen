use crate::onchain::types::ChainError;
use ethers::types::{Address, U256};
use async_trait::async_trait;
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::Mutex;
use thiserror::Error;
use crate::onchain::chain_service::ChainService;

#[derive(Debug, Error)]
pub enum MiddlewareError {
    #[error("Lock acquisition failed")]
    LockError,
    #[error("Chain provider error: {0}")]
    ChainError(String),
    #[error("Internal error: {0}")]
    InternalError(String),
}

impl From<ChainError> for MiddlewareError {
    fn from(e: ChainError) -> Self {
        MiddlewareError::ChainError(e.to_string())
    }
}

#[async_trait]
pub trait NonceProvider: Send + Sync {
    /// Get the next available Nonce (increments internal counter)
    async fn get_next_nonce(&self, address: Address) -> Result<U256, MiddlewareError>;
    
    /// Force sync from chain
    async fn sync_from_chain(&self, address: Address) -> Result<U256, MiddlewareError>;
    
    /// Reset nonce manually
    async fn reset_nonce(&self, address: Address, nonce: U256) -> Result<(), MiddlewareError>;
    
    /// Peek current nonce (without incrementing)
    async fn peek_current_nonce(&self, address: Address) -> Result<U256, MiddlewareError>;
}

pub struct InMemoryNonceManager {
    // We use Mutex<HashMap> for simplicity and thread safety
    nonces: Mutex<HashMap<Address, U256>>,
    // We need ChainService (or ProviderPool) to sync from chain. 
    // Since ChainService wraps ProviderPool, we can use it.
    chain_service: Arc<ChainService>,
}

impl InMemoryNonceManager {
    pub fn new(chain_service: Arc<ChainService>) -> Self {
        Self {
            nonces: Mutex::new(HashMap::new()),
            chain_service,
        }
    }
}

#[async_trait]
impl NonceProvider for InMemoryNonceManager {
    async fn get_next_nonce(&self, address: Address) -> Result<U256, MiddlewareError> {
        let mut guard = self.nonces.lock().await;
        
        // If not in map, sync first
        if !guard.contains_key(&address) {
            // Drop guard before await to avoid deadlock (though ChainService shouldn't call back into NonceManager)
            // But we need to hold lock to prevent race conditions during sync?
            // If we drop lock, another thread might sync at same time.
            // InMemoryNonceManager logic:
            // Ideally we want to upgrade the entry. 
            // Since we can't await inside sync lock easily if it blocks for long time (it holds the lock).
            // But ChainService calls are async. 
            // So we must drop lock or use async-aware lock (tokio::sync::Mutex is async-aware).
            // Yes, tokio::sync::Mutex guard can be held across await points.
            
            let onchain_nonce = self.chain_service.get_transaction_count(address).await?;
            guard.insert(address, onchain_nonce);
        }
        
        let current = guard.get_mut(&address).ok_or(MiddlewareError::InternalError("Nonce not found after sync".into()))?;
        let nonce_to_use = *current;
        *current = *current + 1;
        
        Ok(nonce_to_use)
    }

    async fn sync_from_chain(&self, address: Address) -> Result<U256, MiddlewareError> {
        let mut guard = self.nonces.lock().await;
        let onchain_nonce = self.chain_service.get_transaction_count(address).await?;
        guard.insert(address, onchain_nonce);
        Ok(onchain_nonce)
    }

    async fn reset_nonce(&self, address: Address, nonce: U256) -> Result<(), MiddlewareError> {
        let mut guard = self.nonces.lock().await;
        guard.insert(address, nonce);
        Ok(())
    }

    async fn peek_current_nonce(&self, address: Address) -> Result<U256, MiddlewareError> {
        let mut guard = self.nonces.lock().await;
        if !guard.contains_key(&address) {
            let onchain_nonce = self.chain_service.get_transaction_count(address).await?;
            guard.insert(address, onchain_nonce);
        }
        guard.get(&address).cloned().ok_or(MiddlewareError::InternalError("Nonce missing".into()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::onchain::chain_service::ChainService;
    use crate::onchain::types::{ChainProvider, ChainError};
    use std::sync::Arc;
    use tokio::sync::RwLock;

    struct MockChain {
        nonces: RwLock<HashMap<Address, U256>>,
    }

    #[async_trait]
    impl ChainProvider for MockChain {
        async fn get_balance(&self, _addr: Address) -> Result<U256, ChainError> { Ok(U256::zero()) }
        async fn get_block_number(&self) -> Result<u64, ChainError> { Ok(0) }
        async fn get_transaction_count(&self, addr: Address) -> Result<U256, ChainError> {
            let map = self.nonces.read().await;
            Ok(*map.get(&addr).unwrap_or(&U256::zero()))
        }
        async fn send_raw_transaction(&self, _tx: ethers::types::Bytes) -> Result<ethers::types::TxHash, ChainError> { Ok(ethers::types::TxHash::zero()) }
        async fn estimate_gas(&self, _tx: &ethers::types::TransactionRequest) -> Result<U256, ChainError> { Ok(U256::zero()) }
        async fn get_gas_price(&self) -> Result<U256, ChainError> { Ok(U256::zero()) }
        async fn get_transaction_receipt(&self, _tx_hash: ethers::types::TxHash) -> Result<Option<ethers::types::TransactionReceipt>, ChainError> { Ok(None) }
    }

    #[tokio::test]
    async fn test_nonce_increment() {
        let mock_chain = Arc::new(MockChain { nonces: RwLock::new(HashMap::new()) });
        let service = Arc::new(ChainService::new(mock_chain.clone(), None));
        let manager = InMemoryNonceManager::new(service);
        let addr = Address::random();

        // First call should sync (0)
        let n1 = manager.get_next_nonce(addr).await.unwrap();
        assert_eq!(n1, U256::zero());

        // Second call (1)
        let n2 = manager.get_next_nonce(addr).await.unwrap();
        assert_eq!(n2, U256::from(1));
    }

    #[tokio::test]
    async fn test_sync_from_chain() {
        let mock_chain = Arc::new(MockChain { nonces: RwLock::new(HashMap::new()) });
        let service = Arc::new(ChainService::new(mock_chain.clone(), None));
        let manager = InMemoryNonceManager::new(service);
        let addr = Address::random();

        // Set chain nonce to 10
        {
            let mut map = mock_chain.nonces.write().await;
            map.insert(addr, U256::from(10));
        }

        let n = manager.sync_from_chain(addr).await.unwrap();
        assert_eq!(n, U256::from(10));

        let next = manager.get_next_nonce(addr).await.unwrap();
        assert_eq!(next, U256::from(10)); // Should be 10 because sync sets current, get_next returns current and increments
        
        let next2 = manager.get_next_nonce(addr).await.unwrap();
        assert_eq!(next2, U256::from(11));
    }
}
