# PredictionMarket 合约 API 文档

> **合约类型**: 预测市场核心合约  
> **Solidity 版本**: ^0.8.20  
> **继承**: Ownable, ReentrancyGuard

## 概述

PredictionMarket 是 KMarket 平台的核心预测市场合约，支持二元预测市场，赔率由前端传入并锁定在链上。

### 核心特性
- ✅ 赔率锁定机制（不使用 Oracle，前端传入并验证）
- ✅ 重入攻击防护
- ✅ 批量操作支持
- ✅ 平台费用管理
- ✅ 紧急暂停机制

---

## 类型定义

### MarketStatus（市场状态枚举）

| 值 | 名称 | 说明 |
|------|------|------|
| 0 | Pending | 待开始 |
| 1 | Active | 进行中 |
| 2 | Settled | 已结算 |
| 3 | Cancelled | 已取消 |

### SettlementResult（结算结果枚举）

| 值 | 名称 | 说明 |
|------|------|------|
| 0 | None | 未结算 |
| 1 | OptionA | 选项A获胜 |
| 2 | OptionB | 选项B获胜 |
| 3 | Draw | 平局（退款） |

---

## 数据结构

### Market（市场结构）

```solidity
struct Market {
    uint256 id;                     // 市场ID
    string title;                   // 市场标题
    string description;             // 市场描述
    string optionA;                 // 选项A名称
    string optionB;                 // 选项B名称
    uint256 startTime;              // 开始时间 (Unix timestamp)
    uint256 endTime;                // 结束时间
    MarketStatus status;            // 市场状态
    SettlementResult result;        // 结算结果
    uint256 totalBetsA;             // 选项A总投注数量
    uint256 totalBetsB;             // 选项B总投注数量
    uint256 totalAmountA;           // 选项A总金额
    uint256 totalAmountB;           // 选项B总金额
    uint256 totalOrders;            // 总订单数
    uint256 platformFeeRate;        // 平台费率 (基点, 250 = 2.5%)
    uint256 platformFeeCollected;   // 已收取的平台费
    uint256 createdAt;              // 创建时间
    uint256 settledAt;              // 结算时间
}
```

### Order（订单结构）

```solidity
struct Order {
    uint256 id;                     // 订单ID
    address user;                   // 用户地址
    uint256 marketId;               // 市场ID
    uint256 amount;                 // 投注金额
    uint256 odds;                   // 锁定赔率 (基点, 250 = 2.5x)
    uint8 option;                   // 投注选项 (0=A, 1=B)
    uint256 potentialPayout;        // 潜在赔付
    uint256 actualPayout;           // 实际赔付
    uint256 platformFee;            // 平台费用
    uint256 timestamp;              // 下单时间
    bool settled;                   // 是否已结算
    bool claimed;                   // 是否已领取
}
```

---

## 常量配置

| 常量 | 值 | 说明 |
|------|------|------|
| `MIN_ODDS` | 100 | 最小赔率 (1.0x) |
| `MAX_ODDS` | 10000 | 最大赔率 (100x) |
| `MAX_ACTIVE_MARKETS` | 100 | 最大活跃市场数 |
| `MAX_BATCH_SIZE` | 20 | 批量操作最大数量 |
| `MAX_FEE_RATE` | 1000 | 最大费率 (10%) |

---

## 构造函数

### `constructor(address _kmarkToken, address _platformFeeWallet)`

初始化预测市场合约。

| 参数 | 类型 | 说明 |
|------|------|------|
| `_kmarkToken` | address | KMARK 代币合约地址 |
| `_platformFeeWallet` | address | 平台费用钱包地址 |

**验证条件**:
- 两个地址都不能为零地址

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

**权限**: `onlyOwner`

**事件**: `MarketCreated(uint256 indexed marketId, string title, string optionA, string optionB, uint256 startTime, uint256 endTime)`

---

### `updateMarketStatus(uint256 marketId, MarketStatus newStatus)`

更新市场状态。

| 参数 | 类型 | 说明 |
|------|------|------|
| `marketId` | uint256 | 市场ID |
| `newStatus` | MarketStatus | 新状态 |

**权限**: `onlyOwner`

**状态转换规则**:
- Pending → Active（仅允许此转换）

**事件**: `MarketStatusUpdated(uint256 indexed marketId, MarketStatus oldStatus, MarketStatus newStatus)`

---

### `cancelMarket(uint256 marketId)`

取消市场，所有投注将被标记为退款。

| 参数 | 类型 | 说明 |
|------|------|------|
| `marketId` | uint256 | 市场ID |

**权限**: `onlyOwner`

**验证条件**:
- 市场必须存在
- 市场未结算

**行为**:
- 设置状态为 Cancelled
- 设置结果为 Draw（退款）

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
| `currentOdds` | uint256 | 当前赔率（基点, 250 = 2.5x） |
| `maxSlippage` | uint256 | 滑点保护（百分比, 5 = 5%） |

**返回值**: `uint256 orderId` - 新创建的订单ID

**修饰符**: `nonReentrant`, `whenNotPaused`

**验证条件**:
- 市场必须存在且状态为 Active
- 当前时间小于市场结束时间
- option 必须为 0 或 1
- 金额在 `minBetAmount` 和 `maxBetAmount` 之间
- 赔率在 `MIN_ODDS` 和 `MAX_ODDS` 之间
- 滑点不超过 100%

**计算公式**:
```
grossPayout = amount * currentOdds / 100
platformFee = grossPayout * platformFeeRate / 10000
netPayout = grossPayout - platformFee
```

**事件**: `BetPlaced(uint256 indexed orderId, address indexed user, uint256 indexed marketId, uint256 amount, uint256 odds, uint8 option, uint256 potentialPayout)`

---

### `placeBatchBets(...)`

批量下注，Gas 优化版本。

```solidity
function placeBatchBets(
    uint256[] calldata marketIds,
    uint256[] calldata amounts,
    uint8[] calldata options,
    uint256[] calldata odds,
    uint256[] calldata maxSlippages
) external returns (uint256[] memory orderIds)
```

| 参数 | 类型 | 说明 |
|------|------|------|
| `marketIds` | uint256[] | 市场ID数组 |
| `amounts` | uint256[] | 金额数组 |
| `options` | uint8[] | 选项数组 |
| `odds` | uint256[] | 赔率数组 |
| `maxSlippages` | uint256[] | 滑点保护数组 |

**返回值**: `uint256[] orderIds` - 订单ID数组

**验证条件**:
- 所有数组长度必须相等
- 数组不能为空
- 数组长度不能超过 20

**事件**: `BatchBetsPlaced(address indexed user, uint256[] orderIds)`

---

## 结算函数

### `settleMarket(uint256 marketId, SettlementResult result)`

结算市场。

| 参数 | 类型 | 说明 |
|------|------|------|
| `marketId` | uint256 | 市场ID |
| `result` | SettlementResult | 结算结果 (1=OptionA, 2=OptionB, 3=Draw) |

**权限**: `onlyOwner`

**验证条件**:
- 市场必须存在
- 市场状态必须为 Active
- result 不能为 None

**行为**:
- 更新市场状态为 Settled
- 自动结算所有订单

**结算逻辑**:
- **平局 (Draw)**: 全额退款
- **胜利**: 支付潜在赔付金额，收取平台费
- **失败**: 无赔付

**事件**: `MarketSettled(uint256 indexed marketId, SettlementResult result, uint256 timestamp)`

---

### `claimReward(uint256 orderId)`

领取奖励。

| 参数 | 类型 | 说明 |
|------|------|------|
| `orderId` | uint256 | 订单ID |

**修饰符**: `nonReentrant`

**验证条件**:
- 订单必须存在
- 调用者必须是订单所有者
- 订单必须已结算
- 订单未被领取
- 实际赔付金额大于 0

**事件**: `RewardClaimed(uint256 indexed orderId, address indexed user, uint256 amount)`

---

### `claimBatchRewards(uint256[] calldata orderIds)`

批量领取奖励。

| 参数 | 类型 | 说明 |
|------|------|------|
| `orderIds` | uint256[] | 订单ID数组 |

**修饰符**: `nonReentrant`

**验证条件**:
- 数组不能为空
- 数组长度不能超过 50
- 所有订单必须属于调用者

---

## 查询函数

### `getMarket(uint256 marketId)`

获取市场信息。

| 参数 | 类型 | 说明 |
|------|------|------|
| `marketId` | uint256 | 市场ID |

**返回值**: `Market memory` - 市场数据结构

---

### `getOrder(uint256 orderId)`

获取订单信息。

| 参数 | 类型 | 说明 |
|------|------|------|
| `orderId` | uint256 | 订单ID |

**返回值**: `Order memory` - 订单数据结构

---

### `getUserOrders(address user)`

获取用户所有订单。

| 参数 | 类型 | 说明 |
|------|------|------|
| `user` | address | 用户地址 |

**返回值**: `uint256[] memory` - 订单ID数组

---

### `getMarketStats(uint256 marketId)`

获取市场统计信息。

| 参数 | 类型 | 说明 |
|------|------|------|
| `marketId` | uint256 | 市场ID |

**返回值**:
| 名称 | 类型 | 说明 |
|------|------|------|
| `totalBetsA` | uint256 | 选项A投注数 |
| `totalBetsB` | uint256 | 选项B投注数 |
| `totalAmountA` | uint256 | 选项A总金额 |
| `totalAmountB` | uint256 | 选项B总金额 |
| `totalOrders` | uint256 | 总订单数 |

---

### `getUserMarketOrders(address user, uint256 marketId)`

获取用户在特定市场的订单。

| 参数 | 类型 | 说明 |
|------|------|------|
| `user` | address | 用户地址 |
| `marketId` | uint256 | 市场ID |

**返回值**: `uint256[] memory` - 订单ID数组

---

## 管理函数

### `withdrawPlatformFee(uint256 marketId)`

提取平台费用。

| 参数 | 类型 | 说明 |
|------|------|------|
| `marketId` | uint256 | 市场ID |

**权限**: `onlyOwner`

**验证条件**:
- 市场必须已结算
- 有可提取的费用

**事件**: `PlatformFeeWithdrawn(uint256 indexed marketId, uint256 amount)`

---

### `setDefaultPlatformFeeRate(uint256 feeRate)`

设置默认平台费率。

| 参数 | 类型 | 说明 |
|------|------|------|
| `feeRate` | uint256 | 新费率（基点, 250 = 2.5%） |

**权限**: `onlyOwner`

**验证条件**: 费率不能超过 10%（1000 基点）

**事件**: `PlatformFeeRateUpdated(uint256 newRate)`

---

### `setPlatformFeeWallet(address newWallet)`

设置平台费用钱包。

| 参数 | 类型 | 说明 |
|------|------|------|
| `newWallet` | address | 新钱包地址 |

**权限**: `onlyOwner`

**事件**: `PlatformFeeWalletUpdated(address indexed newWallet)`

---

### `setBetLimits(uint256 minAmount, uint256 maxAmount)`

设置投注金额限制。

| 参数 | 类型 | 说明 |
|------|------|------|
| `minAmount` | uint256 | 最小金额（wei） |
| `maxAmount` | uint256 | 最大金额（wei） |

**权限**: `onlyOwner`

**事件**: `BetLimitsUpdated(uint256 minAmount, uint256 maxAmount)`

---

### `setPaused(bool _paused)`

暂停或恢复合约。

| 参数 | 类型 | 说明 |
|------|------|------|
| `_paused` | bool | true=暂停, false=恢复 |

**权限**: `onlyOwner`

**事件**: `PausedStatusChanged(bool paused)`

---

### `emergencyWithdraw(address token, uint256 amount)`

紧急提取代币（仅当合约暂停时可用）。

| 参数 | 类型 | 说明 |
|------|------|------|
| `token` | address | 代币地址 |
| `amount` | uint256 | 提取数量 |

**权限**: `onlyOwner`

**验证条件**: 合约必须处于暂停状态

**事件**: `EmergencyWithdrawal(address indexed token, uint256 amount)`

---

### `version()`

获取合约版本号。

**返回值**: `string` - "1.0.0"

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

---

## 安全特性

1. **ReentrancyGuard**: 防止重入攻击
2. **输入验证**: 完整的参数校验
3. **状态机**: 严格的市场状态转换
4. **紧急暂停**: 可随时暂停合约
5. **权限控制**: 管理函数仅限 Owner
