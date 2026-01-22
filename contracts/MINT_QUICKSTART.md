# KMARKToken Mint 快速开始指南

## 🚀 最快方式 (推荐)

### 1. 交互式 Mint

```bash
cd contracts
npm run mint:testnet
```

然后按提示输入:
- 接收地址
- mint 数量

**优点**: 最简单,有提示,不容易出错

---

## 📦 其他方式

### 2. 环境变量 Mint

```bash
cd contracts
set RECIPIENT=0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610
set AMOUNT=1000
npm run mint:testnet
```

**优点**: 适合脚本自动化

### 3. 批量 Mint

1. 编辑 `scripts/mint.js`

```javascript
const BATCH_RECIPIENTS = [
  { address: "0x1111...", amount: "1000" },
  { address: "0x2222...", amount: "2000" },
];
```

2. 运行

```bash
npm run mint:batch:testnet
```

**优点**: 一次处理多个地址

---

## 📝 可用命令

### 测试网 (BSC Testnet)

```bash
npm run mint:testnet              # 交互式 mint
npm run mint:batch:testnet        # 批量 mint
```

### 主网 (BSC Mainnet) ⚠️ 谨慎使用

```bash
npm run mint:mainnet              # 交互式 mint
npm run mint:batch:mainnet        # 批量 mint
```

---

## ⚙️ 配置检查

### 1. 确保 .env 文件配置正确

```env
PRIVATE_KEY=你的私钥(不要0x前缀)
BSC_TESTNET_RPC_URL=https://data-seed-prebsc-1-s1.binance.org:8545/
BSC_MAINNET_RPC_URL=https://bsc-dataseed.binance.org/
BSCSCAN_API_KEY=你的BSCScan API密钥
```

### 2. 确保账户有足够余额

- 测试网: 需要测试网 BNB (可从水龙头获取)
- 主网: 需要真实 BNB

### 3. 确保你是合约 owner

只有部署合约的账户才能 mint

---

## 🔍 查看合约信息

**Windows:**
```bash
scripts\mint-example.bat
```

**Linux/Mac:**
```bash
./scripts/mint-example.sh
```

---

## 💡 常见问题

### Q: 如何获取测试网 BNB?

A: 访问 BSC 测试网水龙头:
- https://testnet.binance.org/faucet-smart

### Q: 提示 "不是合约 owner" 怎么办?

A: 确保 `.env` 中的私钥是部署合约时使用的账户

### Q: 可以 mint 多少代币?

A:
- 单次 mint: 任意数量
- 总供应限制: 最大 100 亿 KMARK (10,000,000,000)
- 当前供应: 运行脚本时会显示

### Q: 如何查看我 mint 了多少?

A: 脚本执行成功后会显示:
- 接收者余额
- 当前总供应
- 剩余可 mint 数量

---

## ⚠️ 重要提示

1. **测试优先**: 总是先在测试网测试
2. **确认地址**: 仔细检查接收地址是否正确
3. **确认数量**: 注意 AMOUNT 是不含精度的 (1000 = 1000 KMARK)
4. **Gas 费用**: 确保账户有足够 BNB 支付 Gas
5. **私钥安全**: 永远不要分享或提交私钥

---

## 📊 示例输出

```
=========================================
KMARKToken Mint 脚本
=========================================

🌐 当前网络: bscTestnet
🆔 Chain ID: 97
🏦 合约地址: 0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516
👤 执行账户: 0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610
💰 账户余额: 0.5 BNB
🔑 合约所有者: 0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610

=========================================
执行单次 Mint
=========================================

📊 当前状态:
  当前总供应: 1000000000.0 KMARK
  最大供应: 10000000000.0 KMARK
  mint 后总供应: 1000001000.0 KMARK
  剩余可 mint: 8999999000.0 KMARK

💰 Mint 信息:
  接收地址: 0x30aeDa79cB31ec7B01d5D1B9C44660A6DaeE8610
  mint 数量: 1000.0 KMARK

⏳ 正在执行 mint 交易...
  交易哈希: 0xabcd1234...
  等待确认...

✅ Mint 成功!
  区块号: 12345678
  Gas 消耗: 54321
  接收者余额: 1000001000.0 KMARK

=========================================
✅ 所有操作完成
=========================================
```

---

## 📚 更多信息

- 详细文档: [README_MINT.md](scripts/README_MINT.md)
- 合约代码: [KMARKToken.sol](contracts/KMARKToken.sol)
- 部署信息: `deployments/bscTestnet_*.json`

---

**祝你 mint 顺利! 🎉**
