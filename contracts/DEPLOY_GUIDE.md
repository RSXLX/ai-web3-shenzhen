# KMarket 交互式部署指南

## 概述

`deploy-interactive.js` 是一个交互式部署工具,支持灵活的部署选项:

- ✅ 只部署 KMARKToken
- ✅ 只部署 PredictionMarket
- ✅ 部署全部合约

## 快速开始

### 1. 准备环境

```bash
cd contracts
npm install
```

### 2. 配置环境变量

编辑 `.env` 文件:

```env
# 部署私钥 (必需)
PRIVATE_KEY=your_private_key_here

# BSC 测试网 RPC (可选)
BSC_TESTNET_RPC=https://rpc.ankr.com/bsc_testnet_chapel/your_api_key

# 初始化参数 (可选)
INITIAL_PLATFORM_FEE_RATE=100  # 1% (100/10000)
INITIAL_MIN_BET_AMOUNT=1000000000000000000  # 1 KMARK (18 decimals)

# BSCScan API Key (用于合约验证)
BSCSCAN_API_KEY=your_bscscan_api_key
```

### 3. 运行交互式部署

```bash
npx hardhat run scripts/deploy-interactive.js --network bscTestnet
```

## 部署场景

### 场景 1: 首次部署 (部署全部)

适用于第一次部署整个系统。

```bash
npx hardhat run scripts/deploy-interactive.js --network bscTestnet

# 选择: [3] 部署全部 (KMARKToken + PredictionMarket)
```

**输出:**
- KMARKToken 合约地址
- PredictionMarket 合约地址
- 部署信息 JSON 文件

### 场景 2: 只部署 Token

适用于只需要部署代币合约的情况。

```bash
npx hardhat run scripts/deploy-interactive.js --network bscTestnet

# 选择: [1] 只部署 KMARKToken
```

**输出:**
- KMARKToken 合约地址
- Token 信息 (名称、符号、供应量)

### 场景 3: 只部署 Market (使用已有 Token)

适用于 Token 已部署,只需要部署或重新部署 Market 合约的情况。

```bash
npx hardhat run scripts/deploy-interactive.js --network bscTestnet

# 选择: [2] 只部署 PredictionMarket
# 输入: 已部署的 KMARKToken 地址
```

**输入验证:**
- ✅ 地址格式验证
- ✅ 合约存在性验证
- ✅ ERC20 合约验证 (可选)

## 交互式流程

### 1. 欢迎界面

```
==================================================
🚀 KMarket 交互式部署工具
==================================================

📡 连接到网络: bscTestnet (Chain ID: 97)
👤 部署账户: 0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610
💰 账户余额: 0.404173537 BNB
```

### 2. 选择部署模式

```
请选择部署模式:

  [1] 只部署 KMARKToken
  [2] 只部署 PredictionMarket
  [3] 部署全部 (KMARKToken + PredictionMarket)

请输入选择 (1/2/3):
```

### 3. 条件输入 (仅选择模式 2 时)

```
需要输入已部署的 KMARKToken 合约地址:
KMARKToken 地址: 0xe742635487b548663578c18D7d4faB31E2bc7A7b
✅ 找到合约: KMarket Token (KMARK)
```

### 4. 配置确认

```
==================================================
📋 部署配置确认
==================================================
网络: bscTestnet
Chain ID: 97
部署账户: 0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610
账户余额: 0.404173537 BNB

部署内容:
  ✓ PredictionMarket
    关联 Token: 0xe742635487b548663578c18D7d4faB31E2bc7A7b

配置参数:
  平台费率: 100 basis points (1%)
  最小下注: 1.0 KMARK
==================================================

确认部署? (y/n):
```

### 5. 执行部署

```
🚀 开始部署...

🎯 部署 PredictionMarket 合约...
✅ PredictionMarket 部署成功!
   合约地址: 0x4E7ba4845a5ec11374F90F67e948C6fc52Bd9957
   关联代币: 0xe742635487b548663578c18D7d4faB31E2bc7A7b
   平台钱包: 0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610
   默认费率: 250 basis points

⚙️  配置初始参数...
   设置平台费率: 100 basis points
   ✅ 平台费率已更新
```

### 6. 部署摘要

```
==================================================
✅ 部署完成!
==================================================
网络: bscTestnet
Chain ID: 97

部署的合约:
  KMARKToken (已存在): 0xe742635487b548663578c18D7d4faB31E2bc7A7b
  PredictionMarket: 0x4E7ba4845a5ec11374F90F67e948C6fc52Bd9957

部署信息已保存: ./deployments/bscTestnet_1763380000000.json
==================================================

📝 后续步骤:

1. 验证合约 (BSCScan):
   npx hardhat verify --network bscTestnet 0x4E7ba4845a5ec11374F90F67e948C6fc52Bd9957 0xe742635487b548663578c18D7d4faB31E2bc7A7b

2. 更新前端配置:
   NEXT_PUBLIC_BSC_MARKET_ADDR=0x4E7ba4845a5ec11374F90F67e948C6fc52Bd9957

==================================================
```

## 输入验证

### 地址格式验证

脚本会自动验证输入的以太坊地址:

```javascript
// ✅ 有效格式
0xe742635487b548663578c18D7d4faB31E2bc7A7b

// ❌ 无效格式
e742635487b548663578c18D7d4faB31E2bc7A7b  // 缺少 0x
0xe742635487b548663578c18D7d4faB31E2bc7A7  // 长度不足
```

### 合约存在性验证

脚本会检查地址是否已部署合约:

```
❌ 该地址没有部署合约,请重新输入
```

### ERC20 合约验证

脚本尝试读取 Token 信息进行验证:

```
✅ 找到合约: KMarket Token (KMARK)
```

如果无法验证,会提示确认:

```
⚠️  警告: 无法验证为 KMARKToken 合约,是否继续?
继续使用此地址? (y/n):
```

## 部署信息保存

每次部署都会生成 JSON 文件保存到 `./deployments/` 目录:

```json
{
  "network": "bscTestnet",
  "chainId": 97,
  "deployer": "0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610",
  "timestamp": "2025-11-17T12:30:00.000Z",
  "deploymentMode": "market-only",
  "contracts": {
    "KMARKToken": {
      "address": "0xe742635487b548663578c18D7d4faB31E2bc7A7b",
      "deployedInThisSession": false
    },
    "PredictionMarket": {
      "address": "0x4E7ba4845a5ec11374F90F67e948C6fc52Bd9957",
      "tokenAddress": "0xe742635487b548663578c18D7d4faB31E2bc7A7b",
      "platformFeeRate": "100",
      "minBetAmount": "1.0",
      "deployedInThisSession": true
    }
  }
}
```

## 常见问题

### Q: 如何取消部署?

在配置确认步骤输入 `n` 即可取消:

```
确认部署? (y/n): n
❌ 部署已取消
```

### Q: 部署失败如何处理?

检查以下几点:
1. 账户余额是否充足
2. 网络连接是否正常
3. 私钥配置是否正确
4. RPC 节点是否可用

### Q: 如何部署到其他网络?

修改 `--network` 参数:

```bash
# BSC 主网
npx hardhat run scripts/deploy-interactive.js --network bscMainnet

# 本地测试网
npx hardhat run scripts/deploy-interactive.js --network localhost
```

### Q: 如何验证合约?

部署完成后,按照提示运行验证命令:

```bash
npx hardhat verify --network bscTestnet <contract_address> [constructor_args]
```

## 对比原始脚本

### 原始脚本 (deploy.js)

- ❌ 只能部署全部合约
- ❌ 无交互式选择
- ❌ 无法单独部署某个合约
- ✅ 自动化程度高

### 交互式脚本 (deploy-interactive.js)

- ✅ 灵活的部署选项
- ✅ 交互式输入和验证
- ✅ 支持单独部署
- ✅ 详细的确认和验证流程
- ⚠️ 需要人工交互

## 建议

### 开发环境

使用交互式脚本,便于测试和调试:

```bash
npx hardhat run scripts/deploy-interactive.js --network bscTestnet
```

### CI/CD 环境

使用原始脚本,适合自动化部署:

```bash
npx hardhat run scripts/deploy.js --network bscTestnet
```

### 生产环境

建议使用交互式脚本并仔细确认配置:

```bash
npx hardhat run scripts/deploy-interactive.js --network bscMainnet
```

## 安全提示

⚠️ **重要提示:**

1. **私钥安全**:
   - 永远不要提交 `.env` 文件到 Git
   - 使用硬件钱包或 Ledger 进行主网部署
   - 定期轮换部署私钥

2. **配置验证**:
   - 仔细检查网络配置
   - 确认部署账户和余额
   - 验证 Token 地址的正确性

3. **Gas 费用**:
   - 测试网部署前确保有足够的测试币
   - 主网部署前评估 Gas 费用
   - 考虑在 Gas 价格较低时部署

4. **合约验证**:
   - 部署后立即验证合约源码
   - 保存部署信息 JSON 文件
   - 记录所有合约地址

## 查看部署记录

使用 `list-deployments.js` 脚本查看所有部署历史:

### 查看所有部署记录

```bash
node scripts/list-deployments.js
```

### 只查看最新部署

```bash
node scripts/list-deployments.js --latest
```

输出示例:
```
📍 最新部署地址:
   NEXT_PUBLIC_KMARK_ADDR=0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516
   NEXT_PUBLIC_BSC_MARKET_ADDR=0xA9EFa7D6d08d8Cd839DBA1662FDcD72b496aD292
```

### 按网络过滤

```bash
node scripts/list-deployments.js --network bscTestnet
node scripts/list-deployments.js --network bscMainnet
node scripts/list-deployments.js --network localhost
```

### 部署记录格式

所有部署信息保存在 `deployments/` 目录下,文件名格式为 `{network}_{timestamp}.json`:

```json
{
  "network": "bscTestnet",
  "chainId": 97,
  "deployer": "0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610",
  "timestamp": "2025-01-17T08:00:00.000Z",
  "deploymentMode": "market-only",
  "contracts": {
    "KMARKToken": {
      "address": "0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516",
      "deployedInThisSession": false
    },
    "PredictionMarket": {
      "address": "0xA9EFa7D6d08d8Cd839DBA1662FDcD72b496aD292",
      "tokenAddress": "0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516",
      "platformFeeRate": "100",
      "minBetAmount": "1.0",
      "deployedInThisSession": true
    }
  }
}
```

## 技术支持

如遇问题,请检查:

1. [Hardhat 文档](https://hardhat.org/docs)
2. [BSC 文档](https://docs.bnbchain.org/)
3. [项目 Issues](https://github.com/your-repo/issues)
