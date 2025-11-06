# KMarket 快速启动指南

本指南帮助您快速部署和测试KMarket智能合约。

## 🚀 5分钟快速开始

### 步骤1: 环境准备(1分钟)

```bash
# 克隆项目(如果需要)
git clone <repository-url>
cd KMarket

# 安装依赖
npm install
```

### 步骤2: 配置环境变量(1分钟)

```bash
# 复制环境变量模板
cp .env.example .env

# 编辑.env文件,填入以下信息:
# PRIVATE_KEY=你的测试网私钥(以0x开头)
# BSCSCAN_API_KEY=你的BSCScan API密钥
```

**获取资源**:
- 测试网BNB: [BSC测试网水龙头](https://testnet.binance.org/faucet-smart)
- BSCScan API Key: [BSCScan](https://bscscan.com/myapikey)

### 步骤3: 编译和测试(2分钟)

```bash
# 编译合约
npm run compile

# 运行测试
npm run test
```

### 步骤4: 部署到测试网(1分钟)

```bash
# 部署到BSC测试网
npm run deploy:testnet

# 记录输出的合约地址
```

### 步骤5: 验证合约(可选)

```bash
# 验证KMARKToken
npx hardhat verify --network bscTestnet <TOKEN_ADDRESS>

# 验证PredictionMarket
npx hardhat verify --network bscTestnet <MARKET_ADDRESS> <TOKEN_ADDRESS>
```

---

## 📋 完整部署流程

### 前置要求

- [x] Node.js >= 16.0.0
- [x] npm 或 yarn
- [x] Git
- [x] 测试网BNB (至少0.1 BNB)
- [x] BSCScan API Key (可选,用于验证)

### 详细步骤

#### 1. 项目初始化

```bash
# 进入项目目录
cd KMarket

# 安装所有依赖
npm install

# 验证安装
npx hardhat --version
```

#### 2. 环境配置

创建`.env`文件:

```env
# 必填: 私钥(用于部署)
PRIVATE_KEY=0x你的私钥

# 可选: 自定义RPC节点
BSC_TESTNET_RPC=https://rpc.ankr.com/bsc_testnet_chapel/...

# 可选: BSCScan验证
BSCSCAN_API_KEY=你的API密钥

# 可选: 初始配置
INITIAL_PLATFORM_FEE_RATE=200  # 2%
INITIAL_MIN_BET_AMOUNT=1000000000000000000  # 1 KMARK
```

#### 3. 合约编译

```bash
# 清理旧的编译文件
npm run clean

# 编译合约
npm run compile

# 查看编译产物
ls -la artifacts/contracts/
```

**预期输出**:
```
✓ Compiled 10 Solidity files successfully
```

#### 4. 运行测试

```bash
# 运行所有测试
npm run test

# 生成Gas报告
REPORT_GAS=true npm run test

# 测试覆盖率(可选)
npx hardhat coverage
```

**预期输出**:
```
  KMARKToken
    部署
      ✓ 应该正确设置代币名称和符号
      ✓ 应该将初始供应量分配给部署者
      ...
  20 passing (2s)
```

#### 5. 部署到测试网

```bash
# 确保有足够的测试网BNB
# 运行部署脚本
npm run deploy:testnet
```

**预期输出**:
```
=========================================
KMarket 合约部署开始
=========================================

部署账户: 0x...
账户余额: 0.5 BNB

1. 部署 KMARKToken 合约...
✅ KMARKToken 部署成功!
   合约地址: 0x...

2. 部署 PredictionMarket 合约...
✅ PredictionMarket 部署成功!
   合约地址: 0x...

=========================================
部署摘要
=========================================
合约地址:
  KMARKToken:        0x...
  PredictionMarket:  0x...

✅ 部署信息已保存: ./contracts/deployments/bscTestnet_xxx.json
```

**重要**: 保存输出的合约地址!

#### 6. 验证合约(可选但推荐)

```bash
# 验证KMARKToken
npx hardhat verify --network bscTestnet <TOKEN_ADDRESS>

# 验证PredictionMarket
npx hardhat verify --network bscTestnet <MARKET_ADDRESS> <TOKEN_ADDRESS>
```

**预期输出**:
```
Successfully verified contract on BSCScan.
https://testnet.bscscan.com/address/0x...#code
```

#### 7. 基本功能测试

在BSCScan测试网查看合约:

1. 访问: `https://testnet.bscscan.com/address/<合约地址>`
2. 点击"Contract" → "Read Contract"查看状态
3. 点击"Write Contract"测试交互

**测试清单**:
- [ ] 查看代币名称和符号
- [ ] 查看初始供应量
- [ ] 查看平台费率
- [ ] 尝试创建一个测试市场(需要所有者权限)

---

## 🔧 常见问题

### Q: 部署时提示"insufficient funds"
**A**: 确保您的钱包有足够的测试网BNB。访问[BSC测试网水龙头](https://testnet.binance.org/faucet-smart)获取。

### Q: 编译时出现版本错误
**A**: 检查Node.js版本:
```bash
node --version  # 应该 >= 16.0.0
npm install     # 重新安装依赖
```

### Q: 无法连接到BSC测试网
**A**: 检查网络配置和RPC节点:
```bash
# 测试RPC连接
curl https://data-seed-prebsc-1-s1.binance.org:8545 \
  -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}'
```

### Q: 验证合约失败
**A**: 常见原因:
- BSCScan API Key错误或未设置
- 合约已经验证过
- 构造函数参数不匹配

### Q: 测试失败
**A**: 尝试:
```bash
npm run clean
rm -rf node_modules
npm install
npm run compile
npm run test
```

---

## 📚 下一步

### 开发环境
- [ ] 阅读[合约详细设计](docs/dev_plans/CONTRACT_DETAILED_DESIGN.md)
- [ ] 查看[安全检查清单](contracts/docs/SECURITY_CHECKLIST.md)
- [ ] 审查[安全分析报告](contracts/docs/CONTRACT_ANALYSIS.md)

### 测试和优化
- [ ] 编写PredictionMarket的单元测试
- [ ] 进行集成测试
- [ ] 压力测试(大量并发下注)
- [ ] Gas优化分析

### 安全审计
- [ ] 内部代码审查
- [ ] 第三方安全审计
- [ ] 修复发现的问题
- [ ] 重新测试

### 主网部署前
- [ ] 实施多签钱包
- [ ] 配置监控和告警
- [ ] 准备应急预案
- [ ] 完成合规检查

---

## 🛠️ 实用命令

### Hardhat命令
```bash
# 查看所有任务
npx hardhat

# 启动本地节点
npx hardhat node

# 在本地节点部署
npx hardhat run contracts/scripts/deploy.js --network localhost

# 清理编译文件
npx hardhat clean

# 生成TypeScript类型(如果使用TS)
npx hardhat typechain
```

### 合约交互(Hardhat Console)
```bash
# 启动控制台
npx hardhat console --network bscTestnet

# 在控制台中
> const Token = await ethers.getContractFactory("KMARKToken")
> const token = await Token.attach("0x合约地址")
> await token.name()
> await token.totalSupply()
```

### Git命令
```bash
# 提交代码(注意不要提交.env!)
git add .
git commit -m "feat: implement smart contracts"
git push

# 查看状态
git status

# 查看差异
git diff
```

---

## 📞 获取帮助

### 文档资源
- [项目README](README.md)
- [合约README](contracts/README.md)
- [安全文档](contracts/docs/)
- [开发计划](docs/dev_plans/)

### 外部资源
- [Hardhat文档](https://hardhat.org/docs)
- [OpenZeppelin文档](https://docs.openzeppelin.com/)
- [BSC文档](https://docs.bnbchain.org/)
- [Solidity文档](https://docs.soliditylang.org/)

### 社区支持
- GitHub Issues
- 开发者论坛
- Telegram/Discord (如有)

---

## ⚠️ 重要提示

1. **私钥安全**
   - 永远不要提交私钥到Git
   - 使用环境变量管理敏感信息
   - 测试网和主网使用不同的钱包

2. **测试优先**
   - 所有功能都在测试网充分测试
   - 编写全面的单元测试
   - 进行压力测试和边界测试

3. **安全审计**
   - 主网部署前必须进行专业审计
   - 修复所有发现的问题
   - 考虑漏洞赏金计划

4. **监控和维护**
   - 部署后持续监控合约状态
   - 设置异常告警
   - 准备应急响应预案

---

**版本**: v1.0.0
**最后更新**: 2025-01-06
**状态**: ✅ 开发完成 | ⏳ 待审计

祝您部署顺利! 🚀
