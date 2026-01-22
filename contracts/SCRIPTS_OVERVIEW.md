# KMarket 智能合约脚本总览

完整的合约操作脚本集合,支持 KMARK 代币和 PredictionMarket 预测市场的全生命周期管理。

---

## 📦 脚本目录

### 🪙 KMARK 代币操作

| 脚本 | 功能 | 命令 |
|------|------|------|
| [mint.js](scripts/mint.js) | Mint KMARK 代币 | `npm run mint:testnet` |
| [mint.js](scripts/mint.js) (批量) | 批量 mint 代币 | `npm run mint:batch:testnet` |

**文档**: [MINT_QUICKSTART.md](MINT_QUICKSTART.md) | [scripts/README_MINT.md](scripts/README_MINT.md)

---

### 🎯 预测市场操作

| 脚本 | 功能 | 命令 |
|------|------|------|
| [create_market.js](scripts/create_market.js) | 创建预测市场 | `npm run create:testnet` |
| [create_market.js](scripts/create_market.js) (批量) | 批量创建市场 | `npm run create:batch:testnet` |

---

### ⚙️ 部署和验证

| 脚本 | 功能 | 命令 |
|------|------|------|
| [deploy.js](scripts/deploy.js) | 部署所有合约 | `npm run deploy:testnet` |
| [verify.js](scripts/verify.js) | 验证合约到 BSCScan | `npm run verify:testnet` |

---

## 🚀 快速开始

### 1. Mint KMARK 代币

```bash
# 交互式 mint
npm run mint:testnet

# 或指定参数
RECIPIENT=0x... AMOUNT=1000 npm run mint:testnet
```

### 2. 创建预测市场

```bash
# 交互式创建
npm run create:testnet

# 按提示输入市场信息
```

---

## 📋 完整命令列表

### KMARK 代币

```bash
# Mint 操作
npm run mint:testnet                    # 交互式 mint (测试网)
npm run mint:mainnet                    # 交互式 mint (主网)
npm run mint:batch:testnet              # 批量 mint (测试网)
npm run mint:batch:mainnet              # 批量 mint (主网)

# 环境变量方式
RECIPIENT=0x... AMOUNT=1000 npm run mint:testnet
```

### 预测市场

```bash
# 创建市场
npm run create:testnet                  # 创建市场 (测试网)
npm run create:mainnet                  # 创建市场 (主网)
npm run create:batch:testnet            # 批量创建 (测试网)
npm run create:batch:mainnet            # 批量创建 (主网)

# 环境变量方式
MARKET_TITLE="比特币预测" OPTION_A="是" OPTION_B="否" START_TIME=... END_TIME=... npm run create:testnet
```

### 部署和验证

```bash
# 部署合约
npm run deploy:testnet                  # 部署到测试网
npm run deploy:mainnet                  # 部署到主网

# 验证合约
npm run verify:testnet                  # 验证测试网合约

# 其他
npm run compile                         # 编译合约
npm run test                            # 运行测试
npm run clean                           # 清理编译文件
npm run node                            # 启动本地节点
```

---

## 🔐 权限要求

| 操作 | 权限要求 | 说明 |
|------|---------|------|
| Mint KMARK | KMARKToken Owner | 只有合约所有者可以 mint |
| 创建市场 | PredictionMarket Owner | 只有合约所有者可以创建市场 |
| 查看市场 | 无 | 任何人都可以查看 |
| 部署合约 | 有 BNB 的账户 | 需要足够 Gas 费用 |

---

## 📝 使用示例

### 完整工作流示例

```bash
# 1. 部署合约 (如果还没部署)
npm run deploy:testnet

# 2. Mint 一些 KMARK 给用户
RECIPIENT=0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610 AMOUNT=10000 npm run mint:testnet

# 3. 创建一个预测市场
npm run create:testnet
# 输入:
#   标题: 比特币价格预测
#   选项A: 超过10万
#   选项B: 不超过10万
#   开始时间: 1 (小时后)
#   持续时间: 24 (小时)
```

---

## 🛠️ 环境配置

### .env 文件配置

```env
# 私钥 (不要 0x 前缀)
PRIVATE_KEY=你的私钥

# BSC 测试网 RPC
BSC_TESTNET_RPC_URL=https://data-seed-prebsc-1-s1.binance.org:8545/

# BSC 主网 RPC
BSC_MAINNET_RPC_URL=https://bsc-dataseed.binance.org/

# BSCScan API Key
BSCSCAN_API_KEY=你的API密钥
```

---

## 📊 合约信息

### BSC 测试网部署

```
KMARKToken:       0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516
PredictionMarket: 0x7F012E07115e0889B271b884eAD0392c3733EF94
```

查看部署信息:
```bash
cat deployments/bscTestnet_*.json
```

---

## 🔗 相关资源

### 文档

- **代币**: [TOKEN_INFO.md](TOKEN_INFO.md) - KMARK 代币完整信息
- **Mint**: [MINT_QUICKSTART.md](MINT_QUICKSTART.md) - Mint 快速指南
- **市场**: [CREATE_MARKET_QUICKSTART.md](CREATE_MARKET_QUICKSTART.md) - 创建市场快速指南

### 合约

- **代币合约**: [contracts/KMARKToken.sol](contracts/KMARKToken.sol)
- **市场合约**: [contracts/PredictionMarket.sol](contracts/PredictionMarket.sol)

### 工具

- **BSCScan 测试网**: https://testnet.bscscan.com/
- **BSC 水龙头**: https://testnet.binance.org/faucet-smart
- **添加代币页面**: [add-token.html](add-token.html)

---

## ⚠️ 注意事项

1. **测试优先**: 总是先在测试网测试,确认无误后再在主网操作
2. **私钥安全**: 永远不要分享或提交私钥到 Git
3. **Gas 费用**: 确保账户有足够 BNB 支付 Gas
4. **权限验证**: 确认使用正确的 owner 账户
5. **参数确认**: 仔细检查所有参数,特别是金额和地址

---

## 🆘 故障排查

### 常见问题

**Q: 提示 "当前账户不是合约所有者"**
A: 确保 `.env` 中的私钥是部署合约时使用的账户

**Q: 提示 "insufficient funds for gas"**
A: 账户 BNB 不足,需要充值

**Q: 合约地址找不到**
A: 检查 `deployments/` 目录中是否有部署文件

**Q: 网络连接失败**
A: 检查 RPC URL 是否正确,网络是否通畅

---

## 📞 技术支持

如果遇到问题:
1. 查看对应的详细文档
2. 检查环境配置和账户余额
3. 查看合约部署信息
4. 检查交易记录和错误日志

---

**祝你使用顺利! 🎉**
