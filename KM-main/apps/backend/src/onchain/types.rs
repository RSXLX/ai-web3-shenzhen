use ethers::types::{Address, U256};
use thiserror::Error;
use async_trait::async_trait;

#[derive(Error, Debug)]
pub enum ChainError {
    #[error("All RPC nodes are unhealthy")]
    NoHealthyNodes,
    
    #[error("Provider error: {0}")]
    ProviderError(String),
    
    #[error("Explorer API error: {0}")]
    ExplorerError(String),
    
    #[error("Security Risk: Balance mismatch (RPC: {rpc}, Exp: {exp})")]
    BalanceMismatch { rpc: String, exp: String },
    
    #[error("Verification Timeout")]
    Timeout,

    #[error("Insufficient funds: required {required}, available {available}")]
    InsufficientFunds { required: String, available: String },

    #[error("Configuration Error: {0}")]
    ConfigError(String),
}

#[async_trait]
pub trait ChainProvider: Send + Sync {
    async fn get_balance(&self, addr: Address) -> Result<U256, ChainError>;
    async fn get_block_number(&self) -> Result<u64, ChainError>;
    async fn get_transaction_count(&self, addr: Address) -> Result<U256, ChainError>;
    async fn send_raw_transaction(&self, tx: ethers::types::Bytes) -> Result<ethers::types::TxHash, ChainError>;
    async fn estimate_gas(&self, tx: &ethers::types::TransactionRequest) -> Result<U256, ChainError>;
    async fn get_gas_price(&self) -> Result<U256, ChainError>;
    async fn get_transaction_receipt(&self, tx_hash: ethers::types::TxHash) -> Result<Option<ethers::types::TransactionReceipt>, ChainError>;
}
