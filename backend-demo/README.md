# PredictionMarket 市场结算 Rust Backend Demo

这是一个使用 Rust 调用 PredictionMarket 智能合约进行市场结算的完整示例。

## 📋 功能特性

- ✅ 市场信息查询
- ✅ 市场结算前验证
- ✅ 单个市场结算
- ✅ 批量市场结算
- ✅ 完整的错误处理
- ✅ 交易状态监控
- ✅ Gas 价格控制

## 🛠️ 技术栈

- **ethers-rs**: 以太坊交互库
- **tokio**: 异步运行时
- **tracing**: 日志系统
- **dotenv**: 环境变量管理

## 📦 依赖安装

```bash
# 确保已安装 Rust (https://rustup.rs)
rustup --version

# 克隆或进入项目目录
cd backend-demo

# 构建项目 (自动下载依赖)
cargo build
```

## ⚙️ 配置设置

1. **复制环境变量模板**:
```bash
cp .env.example .env
```

2. **编辑 `.env` 文件**:
```bash
# BSC Testnet RPC (或使用其他节点)
RPC_URL=https://data-seed-prebsc-1-s1.binance.org:8545/
CHAIN_ID=97

# 合约地址 (从部署结果中获取)
PREDICTION_MARKET_ADDRESS=0xYourContractAddressHere

# 管理员私钥 (必须是合约 owner)
# ⚠️ 警告: 生产环境请使用密钥管理服务(AWS KMS/HashiCorp Vault)
ADMIN_PRIVATE_KEY=0xYourPrivateKeyHere

# Gas 配置 (可选)
MAX_GAS_PRICE=20000000000
GAS_LIMIT=500000
```

## 🚀 使用方法

### 1. 查询市场信息

```rust
let market_id = U256::from(1);
let market = service.get_market(market_id).await?;

println!("市场标题: {}", market.title);
println!("选项A投注: {}", market.total_bets_a);
println!("选项B投注: {}", market.total_bets_b);
```

### 2. 单个市场结算

在 `main.rs` 中取消注释示例2代码:

```rust
let market_id = U256::from(1);
let result = SettlementResult::OptionA; // OptionA获胜

match service.settle_market(market_id, result).await {
    Ok(receipt) => {
        println!("✅ 结算成功!");
        println!("交易哈希: {:?}", receipt.transaction_hash);
    }
    Err(e) => println!("❌ 结算失败: {}", e),
}
```

### 3. 批量结算

```rust
let settlements = vec![
    (U256::from(1), SettlementResult::OptionA),
    (U256::from(2), SettlementResult::OptionB),
    (U256::from(3), SettlementResult::Draw),
];

let results = service.batch_settle(settlements).await?;
```

### 4. 运行示例

```bash
# 运行默认示例 (仅查询市场信息)
cargo run

# 运行自定义代码 (需先修改 main.rs)
cargo run

# 启用详细日志
RUST_LOG=info cargo run
```

## 📊 结算结果枚举

```rust
pub enum SettlementResult {
    None = 0,      // 未结算 (不能用于结算)
    OptionA = 1,   // 选项A获胜
    OptionB = 2,   // 选项B获胜
    Draw = 3,      // 平局/取消 (全额退款)
}
```

## ⚠️ 前置条件检查

在调用 `settleMarket` 之前,系统会自动验证:

1. ✅ **市场状态**: 必须为 `Active` (状态码 1)
2. ✅ **时间检查**: 当前时间 >= 市场结束时间
3. ✅ **权限验证**: 调用者必须是合约 owner
4. ✅ **市场存在**: 市场ID必须有效

## 🔍 错误处理

```rust
// 示例: 捕获和处理各种错误
match service.settle_market(market_id, result).await {
    Ok(receipt) => {
        // 成功处理
        if receipt.status == Some(1.into()) {
            println!("交易成功");
        }
    }
    Err(e) => {
        // 错误分类
        if e.to_string().contains("market not active") {
            println!("错误: 市场状态不正确");
        } else if e.to_string().contains("market not ended") {
            println!("错误: 市场尚未结束");
        } else {
            println!("其他错误: {}", e);
        }
    }
}
```

## 📈 Gas 优化建议

1. **批量结算**: 如果需要结算多个市场,使用 `batch_settle` 可以更好地控制速率
2. **Gas 价格**: 根据网络拥堵情况调整 `MAX_GAS_PRICE`
3. **重试逻辑**: 交易失败时实现指数退避重试
4. **监控**: 记录每次交易的 Gas 消耗,优化后续调用

## 🔒 安全建议

### 生产环境清单:

- [ ] **密钥管理**: 使用 AWS KMS / HashiCorp Vault / Azure Key Vault
- [ ] **访问控制**: 限制 API 访问,使用 API Key 认证
- [ ] **审计日志**: 记录所有结算操作,包括操作者、时间、参数
- [ ] **多重签名**: 考虑使用多签钱包作为合约 owner
- [ ] **监控告警**: 设置交易失败、Gas 价格异常等告警
- [ ] **灰度发布**: 先在测试网验证,再部署到主网
- [ ] **错误恢复**: 实现交易失败重试和手动干预机制

### 密钥管理示例 (AWS KMS):

```rust
// 生产环境不要硬编码私钥
// 使用 AWS KMS 示例:
use aws_sdk_kms::Client as KmsClient;

async fn get_signer_from_kms() -> Result<LocalWallet> {
    let kms = KmsClient::new(&aws_config::load_from_env().await);
    // 通过 KMS 签名,不直接暴露私钥
    // ...
}
```

## 🧪 测试建议

1. **测试网测试**: 始终先在 BSC Testnet 测试
2. **模拟各种状态**: 测试市场 Pending/Active/Settled/Cancelled 各状态
3. **时间边界**: 测试在结束时间前后的行为
4. **权限验证**: 使用非 owner 地址测试,确保权限检查生效

## 📚 合约接口参考

### settleMarket 函数

```solidity
function settleMarket(uint256 marketId, SettlementResult result)
    external
    onlyOwner
```

**参数:**
- `marketId`: 市场ID (uint256)
- `result`: 结算结果 (1=OptionA, 2=OptionB, 3=Draw)

**事件:**
```solidity
event MarketSettled(
    uint256 indexed marketId,
    SettlementResult result,
    uint256 timestamp
)
```

## 🐛 常见问题

### 1. "market not active" 错误
**原因**: 市场状态不是 Active
**解决**: 检查市场状态,确保管理员已调用 `updateMarketStatus` 激活市场

### 2. "market not ended yet" 错误
**原因**: 当前时间 < 市场结束时间
**解决**: 等待到结束时间或调整合约的 `endTime`

### 3. "Ownable: caller is not the owner" 错误
**原因**: 调用者不是合约 owner
**解决**: 确保 `.env` 中的私钥对应合约的 owner 地址

### 4. "insufficient funds for gas" 错误
**原因**: 账户 BNB 余额不足
**解决**: 从水龙头获取测试币 https://testnet.bnbchain.org/faucet-smart

## 📖 相关资源

- [ethers-rs 文档](https://docs.rs/ethers/latest/ethers/)
- [BSC Testnet 浏览器](https://testnet.bscscan.com/)
- [BSC Testnet 水龙头](https://testnet.bnbchain.org/faucet-smart)
- [Solidity 合约源码](../contracts/contracts/PredictionMarket.sol)

## 📝 License

MIT
