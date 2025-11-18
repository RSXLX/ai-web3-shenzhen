use anyhow::{Context, Result};
use ethers::{
    contract::abigen,
    core::types::{Address, TransactionReceipt, U256},
    middleware::SignerMiddleware,
    providers::{Http, Provider},
    signers::{LocalWallet, Signer},
};
use std::sync::Arc;
use std::sync::Arc;

abigen!(
    PredictionMarket,
    r"[
        function settleMarket(uint256 marketId, uint8 result) external
        function getMarket(uint256 marketId) external view returns (tuple(uint256 id, string title, string description, string optionA, string optionB, uint256 startTime, uint256 endTime, uint8 status, uint8 result, uint256 totalBetsA, uint256 totalBetsB, uint256 totalAmountA, uint256 totalAmountB, uint256 totalOrders, uint256 platformFeeRate, uint256 platformFeeCollected, uint256 createdAt, uint256 settledAt))
    ]"
);

abigen!(
    ERC20,
    r"[
        function decimals() view returns (uint8)
        function transfer(address to, uint256 amount) returns (bool)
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

    pub async fn get_market(&self, market_id: U256) -> Result<MarketInfo> {
        let m = self.contract.get_market(market_id).call().await.context("Failed to get market info")?;
        Ok(MarketInfo { status: m.7, end_time: m.6 })
    }

    pub async fn validate_settlement(&self, market_id: U256) -> Result<()> {
        let mi = self.get_market(market_id).await?;
        if mi.status != 1 { anyhow::bail!("market status not active") }
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH)?.as_secs();
        if mi.end_time.as_u64() > now { anyhow::bail!("market not ended yet") }
        Ok(())
    }

    pub async fn settle(&self, market_id: U256, result: SettlementResult, gas_limit: U256, gas_price: U256) -> Result<TransactionReceipt> {
        let tx = self.contract.settle_market(market_id, result as u8).gas(gas_limit).gas_price(gas_price);
        let pending = tx.send().await.context("Failed to send settle tx")?;
        let receipt = pending.await.context("Transaction failed")?.ok_or_else(|| anyhow::anyhow!("Transaction receipt not found"))?;
        Ok(receipt)
    }
}

pub struct MarketInfo { pub status: u8, pub end_time: U256 }

pub fn parse_evm_address(addr: &str) -> Option<Address> {
    if addr.len() == 42 && addr.starts_with("0x") { addr.parse().ok() } else { None }
}

#[derive(Debug, Clone)]
pub struct Erc20PayoutConfig {
    pub rpc_url: String,
    pub chain_id: u64,
    pub token_address: String,
    pub admin_private_key: String,
}

pub struct Erc20PayoutService {
    client: Arc<SignerMiddleware<Provider<Http>, LocalWallet>>,
    token: ERC20<SignerMiddleware<Provider<Http>, LocalWallet>>,
}

impl Erc20PayoutService {
    pub async fn new(cfg: Erc20PayoutConfig) -> Result<Self> {
        let provider = Provider::<Http>::try_from(&cfg.rpc_url).context("Failed to create provider")?;
        let wallet: LocalWallet = cfg.admin_private_key.parse().context("Invalid private key")?;
        let wallet = wallet.with_chain_id(cfg.chain_id);
        let client = Arc::new(SignerMiddleware::new(provider, wallet));
        let addr: Address = cfg.token_address.parse().context("Invalid token address")?;
        let token = ERC20::new(addr, client.clone());
        Ok(Self { client, token })
    }

    pub async fn decimals(&self) -> Result<u8> {
        let d = self.token.decimals().call().await.context("Failed to read decimals")?;
        Ok(d)
    }

    pub async fn transfer(&self, to: &str, amount_token: f64, decimals: u8) -> Result<TransactionReceipt> {
        let to_addr: Address = to.parse().context("Invalid recipient address")?;
        let scale = 10u128.pow(decimals as u32);
        let units = (amount_token.max(0.0) * scale as f64).round() as u128;
        let tx = self.token.transfer(to_addr, U256::from(units));
        let pending = tx.send().await.context("Failed to send transfer tx")?;
        let receipt = pending.await.context("Transaction failed")?.ok_or_else(|| anyhow::anyhow!("Transaction receipt not found"))?;
        Ok(receipt)
    }
}
