# KMarket 智能合约

KMarket预测市场平台的智能合约子项目 - 基于BSC (Binance Smart Chain)。

> 📍 **位置**: 这是contracts子项目的根目录,独立于backend和frontend子项目

## 📁 目录结构

```
contracts/                          # 合约子项目根目录
├── KMARKToken.sol                 # BEP-20代币合约(246行)
├── PredictionMarket.sol           # 预测市场核心合约(876行)
├── hardhat.config.js              # Hardhat配置
├── package.json                   # 项目依赖
├── .env.example                   # 环境变量模板
├── .gitignore                     # Git忽略规则
├── README.md                      # 本文档
├── QUICKSTART.md                  # 快速启动指南
├── scripts/                       # 部署和验证脚本
│   ├── deploy.js                  # 自动化部署脚本
│   └── verify.js                  # BSCScan合约验证脚本
├── test/                          # 单元测试
│   └── KMARKToken.test.js         # 代币合约测试套件
├── docs/                          # 合约相关文档
│   ├── SECURITY_CHECKLIST.md      # 安全检查清单
│   ├── CONTRACT_ANALYSIS.md       # 安全分析报告
│   └── IMPLEMENTATION_SUMMARY.md  # 实施总结
└── deployments/                   # 部署记录(自动生成,git忽略)
```

## 📋 合约概览

### KMARKToken.sol
BEP-20标准代币合约,作为平台的原生代币。

**核心功能:**
- ✅ 符合BEP-20 (ERC-20兼容)标准
- 💰 初始供应:10亿枚,最大供应:100亿枚
- 🔨 铸造与销毁功能(仅管理员)
- ⏸️ 紧急暂停机制
- ⚡ Gas优化的批量转账功能
- 🛡️ OpenZeppelin标准库安全保障

### PredictionMarket.sol
核心预测市场合约,管理市场创建、下注、结算等功能。

**核心功能:**
- 📊 市场生命周期管理(创建 → 激活 → 结算/取消)
- 💵 链下赔率锁定机制(无需Oracle)
- 🎯 批量下注支持
- 💎 自动手续费收取
- 🔒 防重入攻击保护
- ⏸️ 紧急暂停与提现
- 📈 完整的统计查询功能

## 🚀 快速开始

### 环境要求
- Node.js >= 16.0.0
- npm 或 yarn

### 安装依赖
```bash
npm install
```

### 配置环境变量
```bash
cp .env.example .env
# 编辑.env文件,填入私钥和API密钥
```

### 编译合约
```bash
npm run compile
```

### 运行测试
```bash
npm run test
```

### 部署到测试网
```bash
npm run deploy:testnet
```

### 验证合约
```bash
npm run verify:testnet
```

**详细说明**: 查看 [QUICKSTART.md](QUICKSTART.md)

## 🔧 合约配置

### KMARKToken 参数
- **代币名称**: KMarket Token
- **代币符号**: KMARK
- **小数位数**: 18
- **初始供应**: 1,000,000,000 KMARK (10亿)
- **最大供应**: 10,000,000,000 KMARK (100亿)

### PredictionMarket 参数
- **默认平台费率**: 200 basis points (2%)
- **默认最小下注**: 1 KMARK
- **最大滑点**: 可配置 (建议100-500 basis points)

## 🔐 安全特性

### 已实施
- ✅ OpenZeppelin标准库
- ✅ 访问控制(onlyOwner)
- ✅ 防重入保护(ReentrancyGuard)
- ✅ 输入验证(零地址、数值范围)
- ✅ 紧急暂停机制
- ✅ 完整的事件日志

### 待优化(详见[安全分析报告](docs/CONTRACT_ANALYSIS.md))
- ⚠️ 多签钱包管理
- ⚠️ 流动性保护机制
- ⚠️ Oracle去中心化
- ⚠️ 防前运行措施

## 📊 合约统计

| 指标 | KMARKToken | PredictionMarket |
|------|-----------|------------------|
| 代码行数 | 246 | 876 |
| 函数数量 | 10 | 25+ |
| Gas消耗(部署) | ~1.5M | ~3.0M |
| 测试覆盖 | ✅ 完整 | ⚠️ 待补充 |

## 📚 相关文档

- [快速启动指南](QUICKSTART.md) - 5分钟快速部署
- [安全检查清单](docs/SECURITY_CHECKLIST.md) - 完整的安全审查项目
- [安全分析报告](docs/CONTRACT_ANALYSIS.md) - 风险评估和改进建议
- [实施总结](docs/IMPLEMENTATION_SUMMARY.md) - 开发完成情况
- [合约详细设计](../docs/dev_plans/CONTRACT_DETAILED_DESIGN.md) - 完整的技术设计文档

## 🔗 技术栈

- **Solidity**: ^0.8.19
- **OpenZeppelin**: ^5.0.0
- **Hardhat**: ^2.19.0
- **开发网络**: BSC Testnet (Chain ID: 97)
- **生产网络**: BSC Mainnet (Chain ID: 56)
- **RPC节点**: QuickNode/Ankr

## 📝 NPM Scripts

```json
{
  "compile": "编译合约",
  "test": "运行测试",
  "deploy:testnet": "部署到BSC测试网",
  "deploy:mainnet": "部署到BSC主网",
  "verify:testnet": "验证测试网合约",
  "clean": "清理编译文件",
  "node": "启动本地节点"
}
```

## ⚠️ 重要提示

1. **环境配置**: 部署前请正确配置`.env`文件
2. **私钥安全**: 永远不要提交私钥到Git仓库
3. **测试优先**: 主网部署前必须在测试网充分测试
4. **安全审计**: 建议进行专业安全审计
5. **多签管理**: 生产环境使用多签钱包管理合约

## 📞 支持

- [项目主README](../README.md)
- [GitHub Issues](../../issues)
- [BSC官方文档](https://docs.bnbchain.org/)
- [OpenZeppelin文档](https://docs.openzeppelin.com/contracts/)
- [Hardhat文档](https://hardhat.org/docs)

---

**合约版本**: v1.0.0
**最后更新**: 2025-01-06
**审计状态**: ⏳ 待专业审计
