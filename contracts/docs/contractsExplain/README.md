# KMarket 合约文档索引

> 本目录包含 KMarket 平台所有智能合约的 API 文档。

## 合约概览

| 合约名称 | 类型 | 说明 |
|------|------|------|
| [KMARKToken](./KMARKToken_API.md) | ERC20 代币 | 平台原生代币，支持铸造/销毁/批量转账 |
| [PredictionMarket](./PredictionMarket_API.md) | 预测市场 | 核心预测市场合约（不可升级版本） |
| [PredictionMarketV1](./PredictionMarketV1_API.md) | 可升级预测市场 | UUPS 可升级版本 |
| [PredictionMarketStorageV1](./PredictionMarketStorageV1_API.md) | 存储布局 | V1 存储布局定义 |

---

## 目录结构

```
contracts/
├── contracts/
│   ├── KMARKToken.sol              # ERC20 代币合约
│   ├── PredictionMarket.sol        # 预测市场合约（不可升级）
│   ├── legacy/                     # 遗留合约
│   └── upgradeable/
│       ├── PredictionMarketV1.sol  # UUPS 可升级预测市场
│       └── storage/
│           └── PredictionMarketStorageV1.sol  # V1 存储布局
└── docs/
    ├── README.md                   # 本文档
    ├── KMARKToken_API.md           # 代币合约 API
    ├── PredictionMarket_API.md     # 预测市场 API
    ├── PredictionMarketV1_API.md   # 可升级版本 API
    ├── PredictionMarketStorageV1_API.md  # 存储布局文档
    └── UUPS_*.md                   # UUPS 升级相关文档
```

---

## 快速导航

### 用户功能

| 功能 | 合约 | 函数 |
|------|------|------|
| 代币转账 | KMARKToken | `transfer()`, `transferFrom()` |
| 批量转账 | KMARKToken | `batchTransfer()` |
| 下注 | PredictionMarket | `placeBet()` |
| 批量下注 | PredictionMarket | `placeBatchBets()` |
| 领取奖励 | PredictionMarket | `claimReward()`, `claimBatchRewards()` |

### 管理功能

| 功能 | 合约 | 函数 |
|------|------|------|
| 创建市场 | PredictionMarket | `createMarket()` |
| 结算市场 | PredictionMarket | `settleMarket()` |
| 取消市场 | PredictionMarket | `cancelMarket()` |
| 暂停合约 | Both | `setPaused()` |
| 提取费用 | PredictionMarket | `withdrawPlatformFee()` |

### 查询功能

| 功能 | 合约 | 函数 |
|------|------|------|
| 查询市场 | PredictionMarket | `getMarket()`, `getMarketStats()` |
| 查询订单 | PredictionMarket | `getOrder()`, `getUserOrders()` |
| 代币余额 | KMARKToken | `balanceOf()` (ERC20) |

---

## 部署信息

> [!NOTE]
> 请根据实际部署更新以下地址。

| 网络 | 合约 | 地址 |
|------|------|------|
| BSC Testnet | KMARKToken | `待部署` |
| BSC Testnet | PredictionMarket | `待部署` |
| BSC Mainnet | KMARKToken | `待部署` |
| BSC Mainnet | PredictionMarket | `待部署` |

---

## 相关文档

- [UUPS_UPGRADE_DESIGN.md](./UUPS_UPGRADE_DESIGN.md) - 合约升级设计
- [UUPS_IMPLEMENTATION_GUIDE.md](./UUPS_IMPLEMENTATION_GUIDE.md) - 升级实现指南
- [UUPS_STORAGE_LAYOUT.md](./UUPS_STORAGE_LAYOUT.md) - 存储布局详解
- [CONTRACT_ANALYSIS.md](./CONTRACT_ANALYSIS.md) - 合约分析
- [SECURITY_CHECKLIST.md](./SECURITY_CHECKLIST.md) - 安全检查清单
