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
        function createMarket(string title, string description, string optionA, string optionB, uint256 startTime, uint256 endTime) external returns (uint256)
        function updateMarketStatus(uint256 marketId, uint8 newStatus) external
        function cancelMarket(uint256 marketId) external
        function settleMarket(uint256 marketId, uint8 result) external
        function withdrawPlatformFee(uint256 marketId) external
        function nextMarketId() external view returns (uint256)
        function getMarketStats(uint256 marketId) external view returns (uint256 totalBetsA, uint256 totalBetsB, uint256 totalAmountA, uint256 totalAmountB, uint256 totalOrders)
        function getMarket(uint256 marketId) external view returns (tuple(uint256 id, string title, string description, string optionA, string optionB, uint256 startTime, uint256 endTime, uint8 status, uint8 result, uint256 totalBetsA, uint256 totalBetsB, uint256 totalAmountA, uint256 totalAmountB, uint256 totalOrders, uint256 platformFeeRate, uint256 platformFeeCollected, uint256 createdAt, uint256 settledAt))
        function placeBet(uint256 marketId, uint256 amount, uint8 option, uint256 currentOdds, uint256 maxSlippage) external returns (uint256)
    ]"
);

abigen!(
    KMARKToken,
    r"[
        function mint(address to, uint256 amount) external
        function batchTransfer(address[] calldata recipients, uint256[] calldata amounts) external returns (bool)
        function balanceOf(address account) external view returns (uint256)
        function decimals() external view returns (uint8)
        function totalSupply() external view returns (uint256)
        function MAX_SUPPLY() external view returns (uint256)
        function transfer(address to, uint256 amount) external returns (bool)
        function approve(address spender, uint256 amount) external returns (bool)
        function transferFrom(address from, address to, uint256 amount) external returns (bool)
        function allowance(address owner, address spender) external view returns (uint256)
    ]"
);

#[derive(Debug, Clone, Copy)]
#[repr(u8)]
pub enum SettlementResult { OptionA = 1, OptionB = 2, Draw = 3 }

#[derive(Debug, Clone, Copy)]
#[repr(u8)]
pub enum MarketStatus {
    Pending = 0,
    Active = 1,
    Cancelled = 2,
    Settled = 3,
}

#[derive(Debug)]
pub struct CreateMarketReceipt {
    pub tx_hash: String,
    pub market_id: u64,
    pub block_number: u64,
    pub gas_used: u64,
}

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

        // 解析 Gas 配置: 必须使用 from_dec_str() 来按十进制解析,否则 parse() 会按十六进制解析
        let max_gas_price_str = std::env::var("MAX_GAS_PRICE").unwrap_or_else(|_| "20000000000".to_string());
        let gas_limit_str = std::env::var("GAS_LIMIT").unwrap_or_else(|_| "500000".to_string());

        let max_gas_price = U256::from_dec_str(&max_gas_price_str)
            .context(format!("Invalid MAX_GAS_PRICE: {}", max_gas_price_str))?;
        let gas_limit = U256::from_dec_str(&gas_limit_str)
            .context(format!("Invalid GAS_LIMIT: {}", gas_limit_str))?;

        tracing::info!(target: "kmarket_backend",
            "[EthConfig] Parsed Gas config: max_gas_price={} ({}), gas_limit={} ({})",
            max_gas_price, max_gas_price_str, gas_limit, gas_limit_str);

        Ok(Self {
            rpc_url: std::env::var("RPC_URL").context("RPC_URL not found")?,
            chain_id: std::env::var("CHAIN_ID").context("CHAIN_ID not found")?.parse().context("Invalid CHAIN_ID")?,
            contract_address,
            admin_private_key: std::env::var("ADMIN_PRIVATE_KEY").context("ADMIN_PRIVATE_KEY not found")?,
            max_gas_price,
            gas_limit,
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

    pub async fn from_env() -> Result<Self> {
        let contract_address = std::env::var("CONTRACT_ADDRESS").context("CONTRACT_ADDRESS not found")?;
        let cfg = EthConfig::from_env_for(&contract_address)?;
        Self::new(cfg).await
    }

    pub async fn get_market(&self, market_id: U256) -> Result<MarketInfo> {
        let m = self.contract.get_market(market_id).call().await.context("Failed to get market info")?;
        Ok(MarketInfo { status: m.7, end_time: m.6 })
    }

    pub async fn next_market_id(&self) -> Result<U256> {
        let n = self.contract.next_market_id().call().await.context("Failed to get nextMarketId")?;
        Ok(n)
    }

    pub async fn get_market_stats(&self, market_id: U256) -> Result<(U256, U256, U256, U256, U256)> {
        let s = self.contract.get_market_stats(market_id).call().await.context("Failed to get getMarketStats")?;
        Ok(s)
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

    pub async fn create_market(
        &self,
        title: String,
        description: String,
        option_a: String,
        option_b: String,
        start_time: U256,
        end_time: U256,
        gas_limit: U256,
        gas_price: U256,
    ) -> Result<CreateMarketReceipt> {
        tracing::info!(target: "kmarket_backend",
            "[eth.rs] Building createMarket transaction: title='{}', start_time={}, end_time={}, gas_limit={}, gas_price={}",
            title, start_time, end_time, gas_limit, gas_price);

        let tx = self.contract
            .create_market(title.clone(), description.clone(), option_a.clone(), option_b.clone(), start_time, end_time)
            .gas(gas_limit)
            .gas_price(gas_price);

        tracing::info!(target: "kmarket_backend", "[eth.rs] Sending transaction to network...");

        let pending = tx.send().await.context("Failed to send create market tx")?;

        tracing::info!(target: "kmarket_backend", "[eth.rs] Transaction sent! Waiting for confirmation...");

        let receipt = pending.await.context("Transaction failed")?
            .ok_or_else(|| anyhow::anyhow!("Transaction receipt not found"))?;

        tracing::info!(target: "kmarket_backend", "[eth.rs] Transaction confirmed! tx_hash={:?}, block={:?}, gas_used={:?}",
            receipt.transaction_hash, receipt.block_number, receipt.gas_used);

        // 从事件日志中解析 market_id
        let market_id = self.parse_market_id_from_receipt(&receipt)?;

        tracing::info!(target: "kmarket_backend", "[eth.rs] Parsed marketId from receipt: {}", market_id);

        Ok(CreateMarketReceipt {
            tx_hash: format!("{:?}", receipt.transaction_hash),
            market_id,
            block_number: receipt.block_number.map(|b| b.as_u64()).unwrap_or(0),
            gas_used: receipt.gas_used.map(|g| g.as_u64()).unwrap_or(0),
        })
    }

    /// 从交易Receipt的事件日志中解析MarketCreated事件的marketId
    fn parse_market_id_from_receipt(&self, receipt: &TransactionReceipt) -> Result<u64> {
        use ethers::core::utils::keccak256;

        // MarketCreated(uint256 indexed marketId, string title, string optionA, string optionB, uint256 startTime, uint256 endTime)
        let event_signature = keccak256("MarketCreated(uint256,string,string,string,uint256,uint256)");

        tracing::debug!(target: "kmarket_backend",
            "[eth.rs] Looking for MarketCreated event, signature: {:?}",
            ethers::core::types::H256::from(event_signature));

        for log in &receipt.logs {
            tracing::debug!(target: "kmarket_backend",
                "[eth.rs] Checking log with topics: {:?}", log.topics);

            if let Some(topic0) = log.topics.get(0) {
                if topic0.as_bytes() == &event_signature {
                    // topics[1] 是 indexed marketId (uint256)
                    if let Some(market_id_topic) = log.topics.get(1) {
                        let market_id = U256::from(market_id_topic.as_bytes()).as_u64();

                        tracing::info!(target: "kmarket_backend",
                            "[eth.rs] ✅ Successfully parsed marketId from MarketCreated event: {}", market_id);

                        return Ok(market_id);
                    }
                }
            }
        }

        // 如果未找到事件,尝试备用方案:查询合约的nextMarketId - 1
        tracing::warn!(target: "kmarket_backend",
            "[eth.rs] ⚠️ MarketCreated event not found in logs, trying fallback method...");

        Err(anyhow::anyhow!(
            "MarketCreated event not found in transaction receipt. \
            Please check contract events are emitted correctly. \
            Receipt had {} logs.",
            receipt.logs.len()
        ))
    }

    pub async fn update_market_status(
        &self,
        market_id: U256,
        new_status: MarketStatus,
        gas_limit: U256,
        gas_price: U256,
    ) -> Result<TransactionReceipt> {
        let tx = self.contract
            .update_market_status(market_id, new_status as u8)
            .gas(gas_limit)
            .gas_price(gas_price);

        let pending = tx.send().await.context("Failed to send update status tx")?;
        let receipt = pending.await.context("Transaction failed")?
            .ok_or_else(|| anyhow::anyhow!("Transaction receipt not found"))?;

        Ok(receipt)
    }

    pub async fn cancel_market(
        &self,
        market_id: U256,
        gas_limit: U256,
        gas_price: U256,
    ) -> Result<TransactionReceipt> {
        let tx = self.contract
            .cancel_market(market_id)
            .gas(gas_limit)
            .gas_price(gas_price);

        let pending = tx.send().await.context("Failed to send cancel tx")?;
        let receipt = pending.await.context("Transaction failed")?
            .ok_or_else(|| anyhow::anyhow!("Transaction receipt not found"))?;

        Ok(receipt)
    }

    pub async fn withdraw_platform_fee(
        &self,
        market_id: U256,
        gas_limit: U256,
        gas_price: U256,
    ) -> Result<TransactionReceipt> {
        let tx = self.contract
            .withdraw_platform_fee(market_id)
            .gas(gas_limit)
            .gas_price(gas_price);

        let pending = tx.send().await.context("Failed to send withdraw fee tx")?;
        let receipt = pending.await.context("Transaction failed")?
            .ok_or_else(|| anyhow::anyhow!("Transaction receipt not found"))?;

        Ok(receipt)
    }
    pub fn address(&self) -> Address {
        self.contract.client().address()
    }
}

pub struct MarketInfo { pub status: u8, pub end_time: U256 }

pub fn parse_evm_address(addr: &str) -> Option<Address> {
    if addr.len() == 42 && addr.starts_with("0x") { addr.parse().ok() } else { None }
}

pub struct KmarkTokenService {
    contract: KMARKToken<SignerMiddleware<Provider<Http>, LocalWallet>>,
}

impl KmarkTokenService {
    pub async fn new(cfg: EthConfig) -> Result<Self> {
        let provider = Provider::<Http>::try_from(&cfg.rpc_url).context("Failed to create provider")?;
        let wallet: LocalWallet = cfg.admin_private_key.parse().context("Invalid private key")?;
        let wallet = wallet.with_chain_id(cfg.chain_id);
        let client = Arc::new(SignerMiddleware::new(provider, wallet));
        let contract = KMARKToken::new(cfg.contract_address, client);
        Ok(Self { contract })
    }

    pub async fn mint_kmark(&self, to: Address, amount: U256, gas_limit: U256, gas_price: U256) -> Result<TransactionReceipt> {
        let tx = self.contract.mint(to, amount).gas(gas_limit).gas_price(gas_price);
        let pending = tx.send().await.context("Failed to send mint tx")?;
        let receipt = pending.await.context("Transaction failed")?.ok_or_else(|| anyhow::anyhow!("Transaction receipt not found"))?;
        Ok(receipt)
    }

    pub async fn balance_of(&self, addr: Address) -> Result<U256> {
        let bal = self.contract.balance_of(addr).call().await.context("Failed to call balanceOf")?;
        Ok(bal)
    }

    pub async fn token_decimals(&self) -> Result<u8> {
        let d = self.contract.decimals().call().await.context("Failed to call decimals")?;
        Ok(d)
    }

    /// 查询用户对某地址的授权额度
    pub async fn allowance(&self, owner: Address, spender: Address) -> Result<U256> {
        let allowance = self.contract.allowance(owner, spender).call().await
            .context("Failed to call allowance")?;
        Ok(allowance)
    }

    /// 从平台金库转账给用户（用于结算/平仓发放）
    pub async fn transfer(&self, to: Address, amount: U256, gas_limit: U256, gas_price: U256) -> Result<TransactionReceipt> {
        let tx = self.contract.transfer(to, amount).gas(gas_limit).gas_price(gas_price);
        let pending = tx.send().await.context("Failed to send transfer tx")?;
        let receipt = pending.await.context("Transfer transaction failed")?
            .ok_or_else(|| anyhow::anyhow!("Transfer receipt not found"))?;
        Ok(receipt)
    }

    /// 从用户钱包扣款到平台金库（用于下注扣费，需用户先 approve）
    pub async fn transfer_from(&self, from: Address, to: Address, amount: U256, gas_limit: U256, gas_price: U256) -> Result<TransactionReceipt> {
        let tx = self.contract.transfer_from(from, to, amount).gas(gas_limit).gas_price(gas_price);
        let pending = tx.send().await.context("Failed to send transferFrom tx")?;
        let receipt = pending.await.context("TransferFrom transaction failed")?
            .ok_or_else(|| anyhow::anyhow!("TransferFrom receipt not found"))?;
        
        // 检查交易状态：status = 1 表示成功，status = 0 表示失败
        if receipt.status != Some(ethers::types::U64::from(1)) {
            return Err(anyhow::anyhow!(
                "TransferFrom transaction reverted: tx_hash={:?}, status={:?}",
                receipt.transaction_hash,
                receipt.status
            ));
        }
        
        Ok(receipt)
    }
}
