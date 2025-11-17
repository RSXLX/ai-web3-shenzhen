use anyhow::{Context, Result};
use ethers::{
    contract::abigen,
    core::types::{Address, TransactionReceipt, U256},
    middleware::SignerMiddleware,
    providers::{Http, Middleware, Provider},
    signers::{LocalWallet, Signer},
};
use std::sync::Arc;
use tracing::{info, warn};

// 生成 PredictionMarket 合约的 Rust 绑定
abigen!(
    PredictionMarket,
    r#"[
        function settleMarket(uint256 marketId, uint8 result) external
        function getMarket(uint256 marketId) external view returns (tuple(uint256 id, string title, string description, string optionA, string optionB, uint256 startTime, uint256 endTime, uint8 status, uint8 result, uint256 totalBetsA, uint256 totalBetsB, uint256 totalAmountA, uint256 totalAmountB, uint256 totalOrders, uint256 platformFeeRate, uint256 platformFeeCollected, uint256 createdAt, uint256 settledAt))
        event MarketSettled(uint256 indexed marketId, uint8 result, uint256 timestamp)
    ]"#
);

/// 结算结果枚举
#[derive(Debug, Clone, Copy)]
#[repr(u8)]
pub enum SettlementResult {
    None = 0,
    OptionA = 1,
    OptionB = 2,
    Draw = 3,
}

impl SettlementResult {
    fn to_u8(self) -> u8 {
        self as u8
    }
}

/// 市场状态枚举
#[derive(Debug, Clone, Copy, PartialEq)]
#[repr(u8)]
pub enum MarketStatus {
    Pending = 0,
    Active = 1,
    Settled = 2,
    Cancelled = 3,
}

/// 配置结构
#[derive(Debug)]
pub struct Config {
    pub rpc_url: String,
    pub chain_id: u64,
    pub contract_address: Address,
    pub admin_private_key: String,
    pub max_gas_price: U256,
    pub gas_limit: U256,
}

impl Config {
    /// 从环境变量加载配置
    pub fn from_env() -> Result<Self> {
        dotenv::dotenv().ok();

        Ok(Self {
            rpc_url: std::env::var("RPC_URL")
                .context("RPC_URL not found in environment")?,
            chain_id: std::env::var("CHAIN_ID")
                .context("CHAIN_ID not found")?
                .parse()
                .context("Invalid CHAIN_ID")?,
            contract_address: std::env::var("PREDICTION_MARKET_ADDRESS")
                .context("PREDICTION_MARKET_ADDRESS not found")?
                .parse()
                .context("Invalid contract address")?,
            admin_private_key: std::env::var("ADMIN_PRIVATE_KEY")
                .context("ADMIN_PRIVATE_KEY not found")?,
            max_gas_price: std::env::var("MAX_GAS_PRICE")
                .unwrap_or_else(|_| "20000000000".to_string())
                .parse()
                .context("Invalid MAX_GAS_PRICE")?,
            gas_limit: std::env::var("GAS_LIMIT")
                .unwrap_or_else(|_| "500000".to_string())
                .parse()
                .context("Invalid GAS_LIMIT")?,
        })
    }
}

/// 市场结算服务
pub struct MarketSettlementService {
    contract: PredictionMarket<SignerMiddleware<Provider<Http>, LocalWallet>>,
    config: Config,
}

impl MarketSettlementService {
    /// 创建新的市场结算服务实例
    pub async fn new(config: Config) -> Result<Self> {
        // 创建 HTTP Provider
        let provider = Provider::<Http>::try_from(&config.rpc_url)
            .context("Failed to create provider")?;

        // 创建 Wallet
        let wallet: LocalWallet = config
            .admin_private_key
            .parse()
            .context("Invalid private key")?;
        let wallet = wallet.with_chain_id(config.chain_id);

        // 创建 SignerMiddleware
        let client = SignerMiddleware::new(provider, wallet);
        let client = Arc::new(client);

        // 创建合约实例
        let contract = PredictionMarket::new(config.contract_address, client);

        Ok(Self { contract, config })
    }

    /// 获取市场信息
    pub async fn get_market(&self, market_id: U256) -> Result<MarketInfo> {
        info!("获取市场 {} 信息", market_id);

        let market = self
            .contract
            .get_market(market_id)
            .call()
            .await
            .context("Failed to get market info")?;

        Ok(MarketInfo {
            id: market.0,
            title: market.1,
            status: market.7,
            end_time: market.6,
            total_bets_a: market.9,
            total_bets_b: market.10,
            total_amount_a: market.11,
            total_amount_b: market.12,
        })
    }

    /// 验证市场是否可以结算
    pub async fn validate_settlement(&self, market_id: U256) -> Result<()> {
        let market = self.get_market(market_id).await?;

        // 检查市场状态
        if market.status != 1 {
            // Active = 1
            anyhow::bail!("市场状态必须为 Active (当前: {})", market.status);
        }

        // 检查是否到达结束时间
        let current_time = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)?
            .as_secs();

        if market.end_time.as_u64() > current_time {
            anyhow::bail!(
                "市场尚未结束 (结束时间: {}, 当前时间: {})",
                market.end_time,
                current_time
            );
        }

        info!("✅ 市场 {} 验证通过,可以结算", market_id);
        Ok(())
    }

    /// 结算市场
    pub async fn settle_market(
        &self,
        market_id: U256,
        result: SettlementResult,
    ) -> Result<TransactionReceipt> {
        info!("开始结算市场 {}, 结果: {:?}", market_id, result);

        // 验证市场状态
        self.validate_settlement(market_id).await?;

        // 构建交易
        let tx = self
            .contract
            .settle_market(market_id, result.to_u8())
            .gas(self.config.gas_limit)
            .gas_price(self.config.max_gas_price);

        info!("发送结算交易...");

        // 发送交易并等待确认
        let pending_tx = tx.send().await.context("Failed to send transaction")?;
        let tx_hash = pending_tx.tx_hash();
        info!("交易已发送,哈希: {:?}", tx_hash);

        let receipt = pending_tx
            .await
            .context("Transaction failed")?
            .ok_or_else(|| anyhow::anyhow!("Transaction receipt not found"))?;

        // 检查交易状态
        if receipt.status == Some(1.into()) {
            info!("✅ 市场 {} 结算成功!", market_id);
            info!("区块号: {}", receipt.block_number.unwrap_or_default());
            info!("Gas 使用: {}", receipt.gas_used.unwrap_or_default());
        } else {
            warn!("⚠️ 交易可能失败,状态: {:?}", receipt.status);
        }

        Ok(receipt)
    }

    /// 批量结算多个市场
    pub async fn batch_settle(
        &self,
        settlements: Vec<(U256, SettlementResult)>,
    ) -> Result<Vec<Result<TransactionReceipt>>> {
        info!("批量结算 {} 个市场", settlements.len());

        let mut results = Vec::new();
        for (market_id, result) in settlements {
            let settlement_result = self.settle_market(market_id, result).await;
            results.push(settlement_result);

            // 避免 RPC 请求过快,添加小延迟
            tokio::time::sleep(tokio::time::Duration::from_millis(500)).await;
        }

        Ok(results)
    }
}

/// 市场信息简化结构
#[derive(Debug)]
pub struct MarketInfo {
    pub id: U256,
    pub title: String,
    pub status: u8,
    pub end_time: U256,
    pub total_bets_a: U256,
    pub total_bets_b: U256,
    pub total_amount_a: U256,
    pub total_amount_b: U256,
}

#[tokio::main]
async fn main() -> Result<()> {
    // 初始化日志
    tracing_subscriber::fmt::init();

    info!("🚀 预测市场结算服务启动");

    // 加载配置
    let config = Config::from_env().context("Failed to load config")?;
    info!("配置加载成功");
    info!("合约地址: {:?}", config.contract_address);
    info!("Chain ID: {}", config.chain_id);

    // 创建服务实例
    let service = MarketSettlementService::new(config)
        .await
        .context("Failed to create service")?;
    info!("服务实例创建成功");

    // ========== 使用示例 ==========

    // 示例1: 查询市场信息
    let market_id = U256::from(1);
    match service.get_market(market_id).await {
        Ok(market) => {
            info!("📊 市场信息:");
            info!("  标题: {}", market.title);
            info!("  状态: {}", market.status);
            info!("  选项A投注: {} 个, 金额: {}", market.total_bets_a, market.total_amount_a);
            info!("  选项B投注: {} 个, 金额: {}", market.total_bets_b, market.total_amount_b);
        }
        Err(e) => warn!("获取市场信息失败: {}", e),
    }

    // 示例2: 单个市场结算
    // 注意: 取消注释前请确保:
    // 1. 市场ID存在
    // 2. 市场状态为Active
    // 3. 已到达结束时间
    // 4. 私钥对应的地址是合约owner

    /*
    let market_id = U256::from(1);
    let result = SettlementResult::OptionA; // 或 OptionB, Draw

    match service.settle_market(market_id, result).await {
        Ok(receipt) => {
            info!("✅ 结算成功!");
            info!("交易哈希: {:?}", receipt.transaction_hash);
            info!("区块号: {}", receipt.block_number.unwrap_or_default());
        }
        Err(e) => {
            warn!("❌ 结算失败: {}", e);
        }
    }
    */

    // 示例3: 批量结算
    /*
    let settlements = vec![
        (U256::from(1), SettlementResult::OptionA),
        (U256::from(2), SettlementResult::OptionB),
        (U256::from(3), SettlementResult::Draw),
    ];

    let results = service.batch_settle(settlements).await?;
    for (idx, result) in results.iter().enumerate() {
        match result {
            Ok(receipt) => info!("市场 {} 结算成功: {:?}", idx + 1, receipt.transaction_hash),
            Err(e) => warn!("市场 {} 结算失败: {}", idx + 1, e),
        }
    }
    */

    info!("✅ 演示完成");
    Ok(())
}
