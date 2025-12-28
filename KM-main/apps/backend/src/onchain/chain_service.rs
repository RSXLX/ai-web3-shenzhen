use crate::onchain::types::{ChainError, ChainProvider};
use ethers::types::{Address, U256};
use std::sync::Arc;

pub struct ChainService {
    pool: Arc<dyn ChainProvider>,
    explorer: Option<Arc<dyn ChainProvider>>,
}

impl ChainService {
    pub fn new(pool: Arc<dyn ChainProvider>, explorer: Option<Arc<dyn ChainProvider>>) -> Self {
        Self { pool, explorer }
    }

    pub async fn verify_user_funds(&self, user: Address, required_amount: U256) -> Result<(), ChainError> {
        // 1. Get RPC balance
        let rpc_bal_fut = self.pool.get_balance(user);
        
        let rpc_bal = if let Some(explorer) = &self.explorer {
            // Dual verification
            let exp_bal_fut = explorer.get_balance(user);
            
            let (rpc_res, exp_res) = tokio::join!(rpc_bal_fut, exp_bal_fut);
            
            let rpc_val = rpc_res?;
            let exp_val = exp_res?;
            
            if rpc_val != exp_val {
                 // Discrepancy detected
                 tracing::error!("Security Alert: Balance mismatch for {:?}. RPC: {}, Explorer: {}", user, rpc_val, exp_val);
                 
                 return Err(ChainError::BalanceMismatch { 
                     rpc: rpc_val.to_string(), 
                     exp: exp_val.to_string() 
                 });
            }
            rpc_val
        } else {
            // Single source (Dev mode or degraded)
            rpc_bal_fut.await?
        };

        if rpc_bal < required_amount {
            return Err(ChainError::InsufficientFunds {
                required: required_amount.to_string(),
                available: rpc_bal.to_string(),
            });
        }

        Ok(())
    }

    pub async fn get_transaction_count(&self, addr: Address) -> Result<U256, ChainError> {
        self.pool.get_transaction_count(addr).await
    }

    pub async fn send_raw_transaction(&self, tx: ethers::types::Bytes) -> Result<ethers::types::TxHash, ChainError> {
        self.pool.send_raw_transaction(tx).await
    }

    pub async fn estimate_gas(&self, tx: &ethers::types::TransactionRequest) -> Result<U256, ChainError> {
        self.pool.estimate_gas(tx).await
    }

    pub async fn get_gas_price(&self) -> Result<U256, ChainError> {
        self.pool.get_gas_price().await
    }

    pub async fn get_transaction_receipt(&self, tx_hash: ethers::types::TxHash) -> Result<Option<ethers::types::TransactionReceipt>, ChainError> {
        self.pool.get_transaction_receipt(tx_hash).await
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use async_trait::async_trait;
    use ethers::types::U256;
    // use std::str::FromStr;

    struct MockProvider {
        balance: U256,
        should_fail: bool,
    }

    #[async_trait]
    impl ChainProvider for MockProvider {
        async fn get_balance(&self, _addr: Address) -> Result<U256, ChainError> {
            if self.should_fail {
                Err(ChainError::ProviderError("Mock error".into()))
            } else {
                Ok(self.balance)
            }
        }
        async fn get_block_number(&self) -> Result<u64, ChainError> {
            Ok(100)
        }
        async fn get_transaction_count(&self, _addr: Address) -> Result<U256, ChainError> {
            Ok(U256::zero())
        }
        async fn send_raw_transaction(&self, _tx: ethers::types::Bytes) -> Result<ethers::types::TxHash, ChainError> {
            Ok(ethers::types::TxHash::zero())
        }
        async fn estimate_gas(&self, _tx: &ethers::types::TransactionRequest) -> Result<U256, ChainError> {
            Ok(U256::from(21000))
        }
        async fn get_gas_price(&self) -> Result<U256, ChainError> {
            Ok(U256::from(1000000000))
        }
        async fn get_transaction_receipt(&self, _tx_hash: ethers::types::TxHash) -> Result<Option<ethers::types::TransactionReceipt>, ChainError> {
            Ok(None)
        }
    }


    #[tokio::test]
    async fn test_verify_funds_success() {
        let pool = Arc::new(MockProvider { balance: U256::from(100), should_fail: false });
        let explorer = Arc::new(MockProvider { balance: U256::from(100), should_fail: false });
        let service = ChainService::new(pool, Some(explorer));

        let res = service.verify_user_funds(Address::zero(), U256::from(50)).await;
        assert!(res.is_ok());
    }

    #[tokio::test]
    async fn test_verify_funds_mismatch() {
        let pool = Arc::new(MockProvider { balance: U256::from(100), should_fail: false });
        let explorer = Arc::new(MockProvider { balance: U256::from(101), should_fail: false });
        let service = ChainService::new(pool, Some(explorer));

        let res = service.verify_user_funds(Address::zero(), U256::from(50)).await;
        match res {
            Err(ChainError::BalanceMismatch { .. }) => (),
            _ => panic!("Expected BalanceMismatch"),
        }
    }
}
