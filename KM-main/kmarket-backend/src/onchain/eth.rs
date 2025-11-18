use anyhow::{Context, Result};
use ethers::{
    contract::abigen,
    core::types::{Address, TransactionReceipt, U256},
    middleware::SignerMiddleware,
    providers::{Http, Provider},
    signers::{LocalWallet, Signer},
};
use std::sync::Arc;

abigen!(
    PredictionMarket,
    r"[
        function settleMarket(uint256 marketId, uint8 result) external
    ]"
);

#[derive(Debug, Clone, Copy)]
#[repr(u8)]
pub enum SettlementResult { OptionA = 1, OptionB = 2, Draw = 3 }

#[derive(Debug, Clone)]
pub struct EthConfig {
    pub rpc_url: String,
    pub chain_id: u64,
    pub contract_address: Address,
    pub admin_private_key: String,
    pub max_gas_price: U256,
    pub gas_limit: U256,
}

impl EthConfig {
    pub fn from_env_for(address_str: &str) -> Result<Self> {
        dotenv::dotenv().ok();
        let contract_address: Address = address_str.parse().context("Invalid contract address")?;
        Ok(Self {
            rpc_url: std::env::var("RPC_URL").context("RPC_URL not found")?,
            chain_id: std::env::var("CHAIN_ID").context("CHAIN_ID not found")?.parse().context("Invalid CHAIN_ID")?,
            contract_address,
            admin_private_key: std::env::var("ADMIN_PRIVATE_KEY").context("ADMIN_PRIVATE_KEY not found")?,
            max_gas_price: std::env::var("MAX_GAS_PRICE").unwrap_or_else(|_| "20000000000".to_string()).parse().context("Invalid MAX_GAS_PRICE")?,
            gas_limit: std::env::var("GAS_LIMIT").unwrap_or_else(|_| "500000".to_string()).parse().context("Invalid GAS_LIMIT")?,
        })
    }
}

pub struct EthSettlementService {
    contract: PredictionMarket<SignerMiddleware<Provider<Http>, LocalWallet>>,
}

impl EthSettlementService {
    pub async fn new(cfg: EthConfig) -> Result<Self> {
        let provider = Provider::<Http>::try_from(&cfg.rpc_url).context("Failed to create provider")?;
        let wallet: LocalWallet = cfg.admin_private_key.parse().context("Invalid private key")?;
        let wallet = wallet.with_chain_id(cfg.chain_id);
        let client = Arc::new(SignerMiddleware::new(provider, wallet));
        let contract = PredictionMarket::new(cfg.contract_address, client);
        Ok(Self { contract })
    }

    pub async fn settle(&self, market_id: U256, result: SettlementResult, gas_limit: U256, gas_price: U256) -> Result<TransactionReceipt> {
        let tx = self.contract.settle_market(market_id, result as u8).gas(gas_limit).gas_price(gas_price);
        let pending = tx.send().await.context("Failed to send settle tx")?;
        let receipt = pending.await.context("Transaction failed")?.ok_or_else(|| anyhow::anyhow!("Transaction receipt not found"))?;
        Ok(receipt)
    }
}

pub fn parse_evm_address(addr: &str) -> Option<Address> {
    if addr.len() == 42 && addr.starts_with("0x") { addr.parse().ok() } else { None }
}