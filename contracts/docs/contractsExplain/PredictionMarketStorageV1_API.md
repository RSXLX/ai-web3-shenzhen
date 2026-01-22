# PredictionMarketStorageV1 存储布局文档

> **合约类型**: V1 存储布局抽象合约  
> **Solidity 版本**: ^0.8.22  
> **用途**: 定义 UUPS 可升级合约的存储布局

## 概述

PredictionMarketStorageV1 是一个抽象合约，用于定义可升级预测市场合约的存储布局。这是 UUPS 代理模式的核心组件，确保升级时数据安全。

---

## ⚠️ 严格规则

> [!CAUTION]
> 升级时必须遵守以下规则：
> 1. **禁止修改** 此文件中的任何内容
> 2. 新增变量只能通过 V2 继承并追加
> 3. **禁止删除/重排/改类型**
> 4. 严格保持继承顺序

---

## 存储槽分配

| 槽位范围 | 用途 | 说明 |
|------|------|------|
| 0-1 | Initializable | OpenZeppelin 初始化锁 |
| 2-51 | OwnableUpgradeable | 所有权管理 |
| 52 | ReentrancyGuardUpgradeable | 重入锁 |
| 53 | UUPSUpgradeable | UUPS 升级逻辑 |
| 54-63 | 业务状态变量 | 核心业务数据 |
| 64+ | 动态映射 | 市场、订单数据 |
| 114-163 | __gap | 预留扩展空间（50槽） |

---

## 业务状态变量（槽位 54-63）

### Slot 54: `_kmarkToken`

KMARK 代币合约引用。

```solidity
IERC20 internal _kmarkToken;
```

| 属性 | 值 |
|------|------|
| 类型 | IERC20 (address) |
| 可见性 | internal |
| 存储槽 | 54 |

---

### Slot 55-56: `_nextMarketId`

下一个市场ID计数器。

```solidity
uint256 internal _nextMarketId;
```

| 属性 | 值 |
|------|------|
| 类型 | uint256 |
| 初始值 | 1 |
| 存储槽 | 55-56 |

---

### Slot 57-58: `_nextOrderId`

下一个订单ID计数器。

```solidity
uint256 internal _nextOrderId;
```

| 属性 | 值 |
|------|------|
| 类型 | uint256 |
| 初始值 | 1 |
| 存储槽 | 57-58 |

---

### Slot 59: `_defaultPlatformFeeRate`

默认平台费率（基点制，250 = 2.5%）。

```solidity
uint256 internal _defaultPlatformFeeRate;
```

| 属性 | 值 |
|------|------|
| 类型 | uint256 |
| 默认值 | 250 (2.5%) |
| 最大值 | 1000 (10%) |

---

### Slot 60: `_platformFeeWallet`

平台费用接收钱包地址。

```solidity
address internal _platformFeeWallet;
```

---

### Slot 61: `_minBetAmount`

最小投注金额（wei）。

```solidity
uint256 internal _minBetAmount;
```

| 属性 | 值 |
|------|------|
| 默认值 | 1 * 10^18 (1 KMARK) |

---

### Slot 62: `_maxBetAmount`

最大投注金额（wei）。

```solidity
uint256 internal _maxBetAmount;
```

| 属性 | 值 |
|------|------|
| 默认值 | 1,000,000 * 10^18 (100万 KMARK) |

---

### Slot 63: `_paused`

合约暂停状态。

```solidity
bool internal _paused;
```

---

## 动态数据结构（槽位 64+）

### `_markets`

市场数据映射。

```solidity
mapping(uint256 => Market) internal _markets;
```

| 键 | 值 |
|------|------|
| marketId | Market 结构体 |

---

### `_orders`

订单数据映射。

```solidity
mapping(uint256 => Order) internal _orders;
```

| 键 | 值 |
|------|------|
| orderId | Order 结构体 |

---

### `_userOrders`

用户订单索引。

```solidity
mapping(address => uint256[]) internal _userOrders;
```

| 键 | 值 |
|------|------|
| 用户地址 | 订单ID数组 |

---

### `_marketOrders`

市场订单索引。

```solidity
mapping(uint256 => uint256[]) internal _marketOrders;
```

| 键 | 值 |
|------|------|
| marketId | 订单ID数组 |

---

## 枚举定义

### MarketStatus（市场状态）

```solidity
enum MarketStatus {
    Pending,    // 0 - 待开始
    Active,     // 1 - 进行中
    Settled,    // 2 - 已结算
    Cancelled   // 3 - 已取消
}
```

### SettlementResult（结算结果）

```solidity
enum SettlementResult {
    None,       // 0 - 未结算
    OptionA,    // 1 - 选项A获胜
    OptionB,    // 2 - 选项B获胜
    Draw        // 3 - 平局/退款
}
```

---

## 结构体定义

### Market（市场结构体）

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
    uint256 platformFeeRate;        // 平台费率 (基点)
    uint256 platformFeeCollected;   // 已收取的平台费
    uint256 createdAt;              // 创建时间
    uint256 settledAt;              // 结算时间
}
```

### Order（订单结构体）

```solidity
struct Order {
    uint256 id;                     // 订单ID
    address user;                   // 用户地址
    uint256 marketId;               // 市场ID
    uint256 amount;                 // 投注金额
    uint256 odds;                   // 锁定赔率 (基点)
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

## 常量定义

常量不占用存储槽位。

| 常量 | 值 | 说明 |
|------|------|------|
| `MIN_ODDS` | 100 | 最小赔率 (1.0x) |
| `MAX_ODDS` | 10000 | 最大赔率 (100x) |
| `MAX_ACTIVE_MARKETS` | 100 | 最大活跃市场数 |
| `MAX_BATCH_SIZE` | 20 | 批量操作最大数量 |
| `MAX_FEE_RATE` | 1000 | 最大费率 (10%) |

---

## 预留扩展空间

```solidity
uint256[50] private __gap;
```

### 升级规则

> [!WARNING]
> V2 扩展时必须遵守：
> 1. 新增 N 个变量后，必须将 `__gap` 改为 `uint256[50-N]`
> 2. 示例：新增 3 个变量 → `uint256[47] private __gap;`
> 3. 禁止删除 `__gap` 或改变其位置

---

## 升级示例

### V2 继承示例

```solidity
// PredictionMarketStorageV2.sol
abstract contract PredictionMarketStorageV2 is PredictionMarketStorageV1 {
    // 新增变量 (槽位 114)
    address internal _newFeature1;
    
    // 新增变量 (槽位 115)
    uint256 internal _newFeature2;
    
    // 新增变量 (槽位 116)
    bool internal _newFeature3;
    
    // 更新 gap: 50 - 3 = 47
    uint256[47] private __gapV2;
}
```

---

## 相关文档

- [UUPS_UPGRADE_DESIGN.md](./UUPS_UPGRADE_DESIGN.md) - 升级设计文档
- [UUPS_IMPLEMENTATION_GUIDE.md](./UUPS_IMPLEMENTATION_GUIDE.md) - 实现指南
- [UUPS_STORAGE_LAYOUT.md](./UUPS_STORAGE_LAYOUT.md) - 存储布局详解
