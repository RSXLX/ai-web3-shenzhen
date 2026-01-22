# PredictionMarketV1 合约 API 文档

> **合约类型**: UUPS 可升级预测市场合约 V1  
> **Solidity 版本**: ^0.8.22  
> **继承**: Initializable, OwnableUpgradeable, ReentrancyGuardUpgradeable, UUPSUpgradeable, PredictionMarketStorageV1

## 概述

PredictionMarketV1 是基于 UUPS 代理模式的可升级预测市场合约，继承了基础 PredictionMarket 的所有功能，并增加了可升级能力。

### 核心特性
- ✅ 可升级架构（UUPS 代理模式）
- ✅ 合约地址永久不变
- ✅ 历史数据完全保留
- ✅ 赔率锁定机制
- ✅ 重入攻击防护
- ✅ 批量操作支持
- ✅ 平台费用管理
- ✅ 紧急暂停机制

---

## 升级说明

> [!IMPORTANT]
> 升级前必须完成以下步骤：
> 1. 通过存储布局验证
> 2. 完成安全审计
> 3. 在测试网验证

---

## 初始化函数

### `initialize(address kmarkToken_, address platformFeeWallet_)`

初始化合约（替代构造函数，仅可调用一次）。

| 参数 | 类型 | 说明 |
|------|------|------|
| `kmarkToken_` | address | KMARK 代币合约地址 |
| `platformFeeWallet_` | address | 平台费用接收钱包 |

**修饰符**: `initializer`

**验证条件**:
- 两个地址都不能为零地址

**初始化内容**:
- 默认平台费率: 2.5% (250 基点)
- 最小投注金额: 1 KMARK
- 最大投注金额: 100万 KMARK
- 暂停状态: false

**示例**:
```solidity
// 部署代理合约时调用
proxy.initialize(
    0x123..., // KMARK 代币地址
    0x456...  // 平台费用钱包
);
```

---

## 升级授权

### `_authorizeUpgrade(address newImplementation)` (内部函数)

授权合约升级。

| 参数 | 类型 | 说明 |
|------|------|------|
| `newImplementation` | address | 新实现合约地址 |

**权限**: `onlyOwner`

**事件**: `ContractUpgraded(address indexed newImplementation, string version)`

---

## 公共访问器函数

由于使用了存储分离模式，所有状态变量都有对应的访问器函数：

### `kmarkToken()`
获取 KMARK 代币合约地址。

**返回值**: `address`

---

### `nextMarketId()`
获取下一个市场ID。

**返回值**: `uint256`

---

### `nextOrderId()`
获取下一个订单ID。

**返回值**: `uint256`

---

### `defaultPlatformFeeRate()`
获取默认平台费率。

**返回值**: `uint256` - 基点 (250 = 2.5%)

---

### `platformFeeWallet()`
获取平台费用钱包地址。

**返回值**: `address`

---

### `minBetAmount()`
获取最小投注金额。

**返回值**: `uint256` - wei

---

### `maxBetAmount()`
获取最大投注金额。

**返回值**: `uint256` - wei

---

### `paused()`
获取暂停状态。

**返回值**: `bool`

---

### `markets(uint256 marketId)`
获取指定市场信息。

| 参数 | 类型 | 说明 |
|------|------|------|
| `marketId` | uint256 | 市场ID |

**返回值**: `Market memory`

---

### `orders(uint256 orderId)`
获取指定订单信息。

| 参数 | 类型 | 说明 |
|------|------|------|
| `orderId` | uint256 | 订单ID |

**返回值**: `Order memory`

---

### `userOrders(address user)`
获取用户所有订单ID。

| 参数 | 类型 | 说明 |
|------|------|------|
| `user` | address | 用户地址 |

**返回值**: `uint256[] memory`

---

### `marketOrders(uint256 marketId)`
获取市场所有订单ID。

| 参数 | 类型 | 说明 |
|------|------|------|
| `marketId` | uint256 | 市场ID |

**返回值**: `uint256[] memory`

---

## 市场管理函数

### `createMarket(...)`

创建新的预测市场。

```solidity
function createMarket(
    string memory title,
    string memory description,
    string memory optionA,
    string memory optionB,
    uint256 startTime,
    uint256 endTime
) external onlyOwner whenNotPaused returns (uint256 marketId)
```

| 参数 | 类型 | 说明 |
|------|------|------|
| `title` | string | 市场标题 |
| `description` | string | 市场描述 |
| `optionA` | string | 选项A名称 |
| `optionB` | string | 选项B名称 |
| `startTime` | uint256 | 开始时间 (Unix timestamp) |
| `endTime` | uint256 | 结束时间 (Unix timestamp) |

**返回值**: `uint256 marketId` - 新创建的市场ID

**事件**: `MarketCreated(...)`

---

### `updateMarketStatus(uint256 marketId, MarketStatus newStatus)`

更新市场状态。

| 参数 | 类型 | 说明 |
|------|------|------|
| `marketId` | uint256 | 市场ID |
| `newStatus` | MarketStatus | 新状态 |

**权限**: `onlyOwner`

**事件**: `MarketStatusUpdated(...)`

---

### `cancelMarket(uint256 marketId)`

取消市场。

| 参数 | 类型 | 说明 |
|------|------|------|
| `marketId` | uint256 | 市场ID |

**权限**: `onlyOwner`

---

## 投注函数

### `placeBet(...)`

下注函数（核心功能 - 赔率锁定）。

```solidity
function placeBet(
    uint256 marketId,
    uint256 amount,
    uint8 option,
    uint256 currentOdds,
    uint256 maxSlippage
) public nonReentrant whenNotPaused returns (uint256 orderId)
```

| 参数 | 类型 | 说明 |
|------|------|------|
| `marketId` | uint256 | 市场ID |
| `amount` | uint256 | 投注金额（wei） |
| `option` | uint8 | 投注选项 (0=A, 1=B) |
| `currentOdds` | uint256 | 当前赔率（基点） |
| `maxSlippage` | uint256 | 滑点保护（百分比） |

**返回值**: `uint256 orderId`

**事件**: `BetPlaced(...)`

---

### `placeBatchBets(...)`

批量下注。

```solidity
function placeBatchBets(
    uint256[] calldata marketIds,
    uint256[] calldata amounts,
    uint8[] calldata options,
    uint256[] calldata odds,
    uint256[] calldata maxSlippages
) external returns (uint256[] memory orderIds)
```

**返回值**: `uint256[] orderIds`

**事件**: `BatchBetsPlaced(...)`

---

## 结算函数

### `settleMarket(uint256 marketId, SettlementResult result)`

结算市场。

| 参数 | 类型 | 说明 |
|------|------|------|
| `marketId` | uint256 | 市场ID |
| `result` | SettlementResult | 结算结果 |

**权限**: `onlyOwner`

**事件**: `MarketSettled(...)`

---

### `claimReward(uint256 orderId)`

领取奖励。

| 参数 | 类型 | 说明 |
|------|------|------|
| `orderId` | uint256 | 订单ID |

**修饰符**: `nonReentrant`

**事件**: `RewardClaimed(...)`

---

### `claimBatchRewards(uint256[] calldata orderIds)`

批量领取奖励。

| 参数 | 类型 | 说明 |
|------|------|------|
| `orderIds` | uint256[] | 订单ID数组（最多50个） |

**修饰符**: `nonReentrant`

---

## 查询函数

### `getMarketStats(uint256 marketId)`

获取市场统计信息。

**返回值**: `(totalBetsA, totalBetsB, totalAmountA, totalAmountB, totalOrders)`

---

### `getUserMarketOrders(address user, uint256 marketId)`

获取用户在特定市场的订单。

**返回值**: `uint256[] memory`

---

## 管理函数

### `withdrawPlatformFee(uint256 marketId)`

提取平台费用。

**权限**: `onlyOwner`

---

### `setDefaultPlatformFeeRate(uint256 feeRate)`

设置默认平台费率。

| 参数 | 类型 | 说明 |
|------|------|------|
| `feeRate` | uint256 | 新费率（基点，最大 1000 = 10%） |

**权限**: `onlyOwner`

---

### `setPlatformFeeWallet(address newWallet)`

设置平台费用钱包。

**权限**: `onlyOwner`

---

### `setBetLimits(uint256 minAmount, uint256 maxAmount)`

设置投注金额限制。

**权限**: `onlyOwner`

---

### `setPaused(bool paused_)`

暂停或恢复合约。

**权限**: `onlyOwner`

---

### `emergencyWithdraw(address token, uint256 amount)`

紧急提取代币。

**权限**: `onlyOwner`

**前提条件**: 合约必须处于暂停状态

---

## 版本管理

### `version()`

获取合约版本号。

**返回值**: `string` - "1.0.0"

**注意**: 此函数标记为 `virtual`，允许 V2 版本覆盖

---

## 存储布局

详细存储布局请参考 [UUPS_STORAGE_LAYOUT.md](./UUPS_STORAGE_LAYOUT.md)

| 槽位范围 | 用途 |
|------|------|
| 0-53 | OpenZeppelin 预留 |
| 54-63 | 业务状态变量 |
| 64+ | 动态映射 |
| 114-163 | __gap 预留扩展空间 |

---

## 事件列表

| 事件 | 说明 |
|------|------|
| `MarketCreated` | 市场创建 |
| `MarketStatusUpdated` | 市场状态更新 |
| `MarketSettled` | 市场结算 |
| `BetPlaced` | 下注成功 |
| `BatchBetsPlaced` | 批量下注成功 |
| `RewardClaimed` | 奖励领取 |
| `PlatformFeeWithdrawn` | 平台费提取 |
| `PlatformFeeRateUpdated` | 费率更新 |
| `PlatformFeeWalletUpdated` | 钱包更新 |
| `BetLimitsUpdated` | 限额更新 |
| `PausedStatusChanged` | 暂停状态变更 |
| `EmergencyWithdrawal` | 紧急提取 |
| `ContractUpgraded` | 合约升级 |

---

## 与 PredictionMarket 的区别

| 特性 | PredictionMarket | PredictionMarketV1 |
|------|------|------|
| 可升级性 | ❌ 不可升级 | ✅ UUPS 可升级 |
| 初始化 | constructor | initialize() |
| 状态变量 | public | internal + accessor |
| 存储布局 | 自动 | 显式定义 |
| 继承链 | 简单 | 复杂（分离存储） |

---

## 安全特性

1. **UUPS 代理模式**: 安全的可升级架构
2. **初始化锁定**: 防止实现合约被初始化
3. **ReentrancyGuard**: 防止重入攻击
4. **存储布局验证**: 升级前必须验证
5. **权限控制**: 仅 Owner 可升级
