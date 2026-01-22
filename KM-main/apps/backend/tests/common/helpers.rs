use std::time::Duration;
use sqlx::{postgres::PgPoolOptions, PgPool};
use kmarket_backend::onchain::types::{ChainProvider, ChainError};
use kmarket_backend::onchain::chain_service::ChainService;
use ethers::types::{Address, U256};
use async_trait::async_trait;
use std::sync::Arc;
use kmarket_backend::state::AppState;
use tokio::sync::{RwLock, mpsc};
use std::collections::HashMap;
use kmarket_backend::onchain::nonce_manager::InMemoryNonceManager;

pub static MIGRATOR: sqlx::migrate::Migrator = sqlx::migrate!("./migrations");

pub async fn maybe_init_test_db() -> Option<PgPool> {
    let db_url = std::env::var("DATABASE_URL")
        .unwrap_or_else(|_| "postgresql://postgre:55258864@localhost:5432/kmarket".to_string());

    let pool = PgPoolOptions::new()
        .min_connections(1)
        .max_connections(5)
        .acquire_timeout(Duration::from_secs(5))
        .connect(&db_url)
        .await
        .ok()?;

    if MIGRATOR.run(&pool).await.is_err() {
        return None;
    }
    Some(pool)
}

struct MockChainProvider;
#[async_trait]
impl ChainProvider for MockChainProvider {
    async fn get_balance(&self, _addr: Address) -> Result<U256, ChainError> { Ok(U256::zero()) }
    async fn get_block_number(&self) -> Result<u64, ChainError> { Ok(0) }
    async fn get_transaction_count(&self, _addr: Address) -> Result<U256, ChainError> { Ok(U256::zero()) }
    async fn send_raw_transaction(&self, _tx: ethers::types::Bytes) -> Result<ethers::types::TxHash, ChainError> { Ok(ethers::types::TxHash::zero()) }
    async fn estimate_gas(&self, _tx: &ethers::types::TransactionRequest) -> Result<U256, ChainError> { Ok(U256::zero()) }
    async fn get_gas_price(&self) -> Result<U256, ChainError> { Ok(U256::zero()) }
}

pub fn create_test_chain_service() -> Arc<ChainService> {
    Arc::new(ChainService::new(Arc::new(MockChainProvider), None))
}

pub fn create_test_app_state(pool: PgPool) -> AppState {
    let chain_service = create_test_chain_service();
    let (tx_sender, _) = mpsc::channel(1);
    let nonce_manager = Arc::new(InMemoryNonceManager::new(chain_service.clone()));
    
    AppState {
        db_pool: pool,
        live_channels: Arc::new(RwLock::new(HashMap::new())),
        sim_handles: Arc::new(RwLock::new(HashMap::new())),
        onchain_lock: Arc::new(tokio::sync::Mutex::new(())),
        chain_service,
        tx_sender,
        nonce_manager,
        rate_limiter: Arc::new(tokio::sync::Mutex::new(HashMap::new())),
    }
}
