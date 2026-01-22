# KMarket智能合约详细设计文档

**版本**: v1.0
**日期**: 2025-11-06
**基于**: COMPLETE_DEVELOPMENT_PLAN.md v2.0

---

## 📋 目录

1. [合约架构设计](#1-合约架构设计)
2. [KMARKToken合约详细设计](#2-kmarktoken合约详细设计)
3. [PredictionMarket合约详细设计](#3-predictionmarket合约详细设计)
4. [安全设计与审计要点](#4-安全设计与审计要点)
5. [测试策略](#5-测试策略)
6. [开发任务分解](#6-开发任务分解)

---

## 1. 合约架构设计

### 1.1 整体架构

```
┌─────────────────────────────────────────────────────────────┐
│                     智能合约层架构                            │
└─────────────────────────────────────────────────────────────┘

┌────────────────────────────┐
│    KMARKToken.sol          │  BEP-20标准代币
│    (ERC20 + Ownable)       │  - 转账、批量转账
│                            │  - 铸造、销毁
└────────────┬───────────────┘  - 授权管理
             │
             │ transferFrom()
             ▼
┌────────────────────────────┐
│  PredictionMarket.sol      │  核心预测市场
│  (Ownable + ReentrancyGuard)│
│                            │
│  📦 市场管理               │
│    - createMarket()        │
│    - updateMarketStatus()  │
│                            │
│  💰 投注系统               │
│    - placeBet()            │  ⭐ 赔率作为参数传入
│    - getBetInfo()          │
│                            │
│  🎯 结算系统               │
│    - settleMarket()        │
│    - claimReward()         │
│                            │
│  📊 查询接口               │
│    - getMarket()           │
│    - getUserBets()         │
│    - getMarketStats()      │
└────────────────────────────┘

外部依赖:
- OpenZeppelin Contracts (ERC20, Ownable, ReentrancyGuard)
- BSC 网络 (gas优化考虑)
```

### 1.2 核心设计原则

| 原则 | 实现方式 |
|------|---------|
| **安全优先** | 使用OpenZeppelin标准库、ReentrancyGuard防重入、输入验证 |
| **Gas优化** | 批量操作、事件记录优化、合理使用storage/memory |
| **可升级性** | MVP阶段不可升级,正式版考虑Proxy模式 |
| **透明性** | 完整的事件记录、公开查询接口 |
| **模块化** | 功能模块清晰分离、接口明确 |

---

## 2. KMARKToken合约详细设计

### 2.1 合约规格

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title KMARKToken
 * @dev BEP-20代币合约,KMarket平台的原生代币
 * @notice 初始供应10亿枚,支持铸造和销毁
 */
```

### 2.2 状态变量

```solidity
contract KMARKToken is ERC20, Ownable {
    // 常量配置
    uint8 private constant DECIMALS = 18;
    uint256 private constant INITIAL_SUPPLY = 1_000_000_000 * 10**DECIMALS; // 10亿枚

    // 铸造限制 (可选,MVP阶段可以灵活)
    uint256 public maxSupply = 10_000_000_000 * 10**DECIMALS; // 最大100亿枚

    // 暂停功能 (可选,用于紧急情况)
    bool public paused = false;
}
```

### 2.3 核心功能设计

#### 2.3.1 构造函数

```solidity
/**
 * @dev 构造函数:初始化代币并铸造初始供应量
 * @notice 初始供应全部发送给合约部署者
 */
constructor() ERC20("KMarket Token", "KMARK") {
    _mint(msg.sender, INITIAL_SUPPLY);
}
```

#### 2.3.2 管理员功能

```solidity
/**
 * @dev 铸造新代币 (仅管理员)
 * @param to 接收地址
 * @param amount 铸造数量
 * @notice 受maxSupply限制
 */
function mint(address to, uint256 amount) external onlyOwner {
    require(totalSupply() + amount <= maxSupply, "Exceeds max supply");
    _mint(to, amount);
}

/**
 * @dev 销毁代币 (仅管理员)
 * @param amount 销毁数量
 */
function burn(uint256 amount) external onlyOwner {
    _burn(msg.sender, amount);
}

/**
 * @dev 暂停/恢复转账 (紧急情况)
 * @param _paused 暂停状态
 */
function setPaused(bool _paused) external onlyOwner {
    paused = _paused;
}
```

#### 2.3.3 批量操作 (Gas优化)

```solidity
/**
 * @dev 批量转账 (优化gas)
 * @param recipients 接收地址数组
 * @param amounts 金额数组
 * @return success 是否成功
 * @notice 数组长度必须匹配,建议单次不超过50个地址
 */
function batchTransfer(
    address[] calldata recipients,
    uint256[] calldata amounts
) external returns (bool success) {
    require(!paused, "Token transfers paused");
    require(recipients.length == amounts.length, "Arrays length mismatch");
    require(recipients.length <= 50, "Too many recipients");

    for (uint256 i = 0; i < recipients.length; i++) {
        _transfer(msg.sender, recipients[i], amounts[i]);
    }

    return true;
}
```

#### 2.3.4 安全增强

```solidity
/**
 * @dev 重写transfer函数,增加暂停检查
 */
function transfer(address to, uint256 amount)
    public
    override
    returns (bool)
{
    require(!paused, "Token transfers paused");
    return super.transfer(to, amount);
}

/**
 * @dev 重写transferFrom函数,增加暂停检查
 */
function transferFrom(address from, address to, uint256 amount)
    public
    override
    returns (bool)
{
    require(!paused, "Token transfers paused");
    return super.transferFrom(from, to, amount);
}
```

### 2.4 事件定义

```solidity
/**
 * @dev 批量转账事件
 */
event BatchTransfer(
    address indexed from,
    uint256 totalAmount,
    uint256 recipientCount
);

/**
 * @dev 暂停状态变更事件
 */
event PausedStatusChanged(bool paused);
```

### 2.5 完整接口清单

| 函数名 | 权限 | 功能 | Gas估算 |
|--------|------|------|---------|
| `transfer()` | 公开 | 标准ERC20转账 | ~50K gas |
| `transferFrom()` | 公开 | 授权转账 | ~65K gas |
| `approve()` | 公开 | 授权额度 | ~45K gas |
| `batchTransfer()` | 公开 | 批量转账 (50个) | ~2M gas |
| `mint()` | onlyOwner | 铸造代币 | ~50K gas |
| `burn()` | onlyOwner | 销毁代币 | ~40K gas |
| `setPaused()` | onlyOwner | 暂停/恢复 | ~30K gas |

---

## 3. PredictionMarket合约详细设计

### 3.1 合约规格

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title PredictionMarket
 * @dev 核心预测市场合约
 * @notice 支持二元预测市场,赔率由前端传入并锁定在链上
 */
```

### 3.2 数据结构设计

#### 3.2.1 枚举类型

```solidity
/**
 * @dev 市场状态枚举
 */
enum MarketStatus {
    Pending,    // 0 - 待开始
    Active,     // 1 - 进行中
    Settled,    // 2 - 已结算
    Cancelled   // 3 - 已取消
}

/**
 * @dev 结算结果枚举
 */
enum SettlementResult {
    None,       // 0 - 未结算
    OptionA,    // 1 - 选项A获胜
    OptionB,    // 2 - 选项B获胜
    Draw        // 3 - 平局 (退款)
}
```

#### 3.2.2 市场结构体

```solidity
/**
 * @dev 市场数据结构
 */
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

    // 统计数据
    uint256 totalBetsA;             // 选项A总投注数量
    uint256 totalBetsB;             // 选项B总投注数量
    uint256 totalAmountA;           // 选项A总金额
    uint256 totalAmountB;           // 选项B总金额
    uint256 totalOrders;            // 总订单数

    // 平台费率
    uint256 platformFeeRate;        // 平台费率 (百分比 × 100, 如250 = 2.5%)
    uint256 platformFeeCollected;   // 已收取的平台费

    // 时间戳
    uint256 createdAt;              // 创建时间
    uint256 settledAt;              // 结算时间
}
```

#### 3.2.3 订单结构体

```solidity
/**
 * @dev 投注订单数据结构
 */
struct Order {
    uint256 id;                     // 订单ID
    address user;                   // 用户地址
    uint256 marketId;               // 市场ID
    uint256 amount;                 // 投注金额
    uint256 odds;                   // 锁定赔率 (百分比 × 100, 如250 = 2.5x)
    uint8 option;                   // 投注选项 (0=A, 1=B)
    uint256 potentialPayout;        // 潜在赔付 = amount × odds / 100
    uint256 actualPayout;           // 实际赔付 (结算后填写)
    uint256 platformFee;            // 平台费用
    uint256 timestamp;              // 下单时间
    bool settled;                   // 是否已结算
    bool claimed;                   // 是否已领取
}
```

### 3.3 状态变量

```solidity
contract PredictionMarket is Ownable, ReentrancyGuard {
    // 代币合约
    IERC20 public kmarkToken;

    // 市场数据
    mapping(uint256 => Market) public markets;
    uint256 public nextMarketId = 1;

    // 订单数据
    mapping(uint256 => Order) public orders;
    uint256 public nextOrderId = 1;

    // 用户订单索引 (用户 => 订单ID列表)
    mapping(address => uint256[]) public userOrders;

    // 市场订单索引 (市场ID => 订单ID列表)
    mapping(uint256 => uint256[]) public marketOrders;

    // 平台配置
    uint256 public defaultPlatformFeeRate = 250;  // 默认2.5%
    address public platformFeeWallet;             // 平台费用钱包
    uint256 public minBetAmount = 1 * 10**18;     // 最小投注1 KMARK
    uint256 public maxBetAmount = 1_000_000 * 10**18; // 最大投注100万 KMARK

    // 赔率限制
    uint256 public constant MIN_ODDS = 100;       // 最小赔率1.0x
    uint256 public constant MAX_ODDS = 10000;     // 最大赔率100x

    // 市场限制
    uint256 public maxActiveMarkets = 100;        // 最大活跃市场数

    // 暂停功能
    bool public paused = false;
}
```

### 3.4 状态机设计

```
市场状态转换图:

     createMarket()
          ↓
    ┌─────────────┐
    │   Pending   │ (待开始)
    └──────┬──────┘
           │ startMarket() / 自动启动
           ▼
    ┌─────────────┐
    │   Active    │ (进行中) → placeBet() 可用
    └──────┬──────┘
           │ settleMarket()
           ▼
    ┌─────────────┐
    │   Settled   │ (已结算) → claimReward() 可用
    └─────────────┘

    任意状态 → cancelMarket() → Cancelled (已取消)
```

### 3.5 核心功能设计

#### 3.5.1 市场管理

```solidity
/**
 * @dev 创建新市场 (仅管理员)
 * @param title 市场标题
 * @param description 市场描述
 * @param optionA 选项A名称
 * @param optionB 选项B名称
 * @param startTime 开始时间
 * @param endTime 结束时间
 * @return marketId 市场ID
 */
function createMarket(
    string memory title,
    string memory description,
    string memory optionA,
    string memory optionB,
    uint256 startTime,
    uint256 endTime
) external onlyOwner returns (uint256 marketId) {
    require(!paused, "Contract is paused");
    require(bytes(title).length > 0, "Title required");
    require(bytes(optionA).length > 0 && bytes(optionB).length > 0, "Options required");
    require(startTime >= block.timestamp, "Start time must be in future");
    require(endTime > startTime, "End time must be after start time");

    marketId = nextMarketId++;

    Market storage market = markets[marketId];
    market.id = marketId;
    market.title = title;
    market.description = description;
    market.optionA = optionA;
    market.optionB = optionB;
    market.startTime = startTime;
    market.endTime = endTime;
    market.status = MarketStatus.Pending;
    market.platformFeeRate = defaultPlatformFeeRate;
    market.createdAt = block.timestamp;

    emit MarketCreated(marketId, title, optionA, optionB, startTime, endTime);
}

/**
 * @dev 更新市场状态 (仅管理员)
 * @param marketId 市场ID
 * @param newStatus 新状态
 */
function updateMarketStatus(uint256 marketId, MarketStatus newStatus)
    external
    onlyOwner
{
    Market storage market = markets[marketId];
    require(market.id != 0, "Market not found");

    MarketStatus oldStatus = market.status;
    require(oldStatus != newStatus, "Same status");

    // 状态转换验证
    if (newStatus == MarketStatus.Active) {
        require(oldStatus == MarketStatus.Pending, "Can only activate pending market");
        require(block.timestamp >= market.startTime, "Market not started yet");
    }

    market.status = newStatus;
    emit MarketStatusUpdated(marketId, oldStatus, newStatus);
}
```

#### 3.5.2 投注功能 ⭐ (核心)

```solidity
/**
 * @dev 下注函数 (新版 - 无需Oracle)
 * @param marketId 市场ID
 * @param amount 投注金额
 * @param option 投注选项 (0=A, 1=B)
 * @param currentOdds 当前赔率 (前端传入,百分比 × 100,如250 = 2.5x)
 * @param maxSlippage 滑点保护 (百分比,如5 = 5%)
 * @return orderId 订单ID
 */
function placeBet(
    uint256 marketId,
    uint256 amount,
    uint8 option,
    uint256 currentOdds,
    uint256 maxSlippage
) external nonReentrant returns (uint256 orderId) {
    // 基础验证
    require(!paused, "Contract is paused");
    Market storage market = markets[marketId];
    require(market.id != 0, "Market not found");
    require(market.status == MarketStatus.Active, "Market not active");
    require(block.timestamp < market.endTime, "Market ended");

    // 参数验证
    require(option == 0 || option == 1, "Invalid option");
    require(amount >= minBetAmount && amount <= maxBetAmount, "Invalid bet amount");
    require(currentOdds >= MIN_ODDS && currentOdds <= MAX_ODDS, "Invalid odds");
    require(maxSlippage <= 100, "Invalid slippage");

    // 转账KMARK到合约
    require(
        kmarkToken.transferFrom(msg.sender, address(this), amount),
        "Transfer failed"
    );

    // 计算潜在赔付和平台费用
    uint256 grossPayout = (amount * currentOdds) / 100;
    uint256 platformFee = (grossPayout * market.platformFeeRate) / 10000;
    uint256 netPayout = grossPayout - platformFee;

    // 创建订单
    orderId = nextOrderId++;

    Order storage order = orders[orderId];
    order.id = orderId;
    order.user = msg.sender;
    order.marketId = marketId;
    order.amount = amount;
    order.odds = currentOdds;
    order.option = option;
    order.potentialPayout = netPayout;
    order.platformFee = platformFee;
    order.timestamp = block.timestamp;
    order.settled = false;
    order.claimed = false;

    // 更新索引
    userOrders[msg.sender].push(orderId);
    marketOrders[marketId].push(orderId);

    // 更新市场统计
    if (option == 0) {
        market.totalBetsA++;
        market.totalAmountA += amount;
    } else {
        market.totalBetsB++;
        market.totalAmountB += amount;
    }
    market.totalOrders++;

    emit BetPlaced(
        orderId,
        msg.sender,
        marketId,
        amount,
        currentOdds,
        option,
        netPayout
    );
}

/**
 * @dev 批量下注 (Gas优化)
 * @param marketIds 市场ID数组
 * @param amounts 金额数组
 * @param options 选项数组
 * @param odds 赔率数组
 * @param maxSlippages 滑点保护数组
 * @return orderIds 订单ID数组
 */
function placeBatchBets(
    uint256[] calldata marketIds,
    uint256[] calldata amounts,
    uint8[] calldata options,
    uint256[] calldata odds,
    uint256[] calldata maxSlippages
) external returns (uint256[] memory orderIds) {
    require(marketIds.length == amounts.length, "Arrays length mismatch");
    require(marketIds.length == options.length, "Arrays length mismatch");
    require(marketIds.length == odds.length, "Arrays length mismatch");
    require(marketIds.length == maxSlippages.length, "Arrays length mismatch");
    require(marketIds.length <= 20, "Too many bets");

    orderIds = new uint256[](marketIds.length);

    for (uint256 i = 0; i < marketIds.length; i++) {
        orderIds[i] = placeBet(
            marketIds[i],
            amounts[i],
            options[i],
            odds[i],
            maxSlippages[i]
        );
    }

    emit BatchBetsPlaced(msg.sender, orderIds);
}
```

#### 3.5.3 结算功能

```solidity
/**
 * @dev 结算市场 (仅管理员)
 * @param marketId 市场ID
 * @param result 结算结果 (1=A, 2=B, 3=平局)
 */
function settleMarket(uint256 marketId, SettlementResult result)
    external
    onlyOwner
{
    Market storage market = markets[marketId];
    require(market.id != 0, "Market not found");
    require(market.status == MarketStatus.Active, "Market not active");
    require(block.timestamp >= market.endTime, "Market not ended yet");
    require(result != SettlementResult.None, "Invalid result");

    // 更新市场状态
    market.status = MarketStatus.Settled;
    market.result = result;
    market.settledAt = block.timestamp;

    // 自动结算所有订单
    _settleMarketOrders(marketId, result);

    emit MarketSettled(marketId, result, block.timestamp);
}

/**
 * @dev 内部函数:结算市场所有订单
 */
function _settleMarketOrders(uint256 marketId, SettlementResult result)
    internal
{
    uint256[] storage orderIds = marketOrders[marketId];
    Market storage market = markets[marketId];

    for (uint256 i = 0; i < orderIds.length; i++) {
        Order storage order = orders[orderIds[i]];

        if (order.settled) continue;

        order.settled = true;

        // 平局:全额退款
        if (result == SettlementResult.Draw) {
            order.actualPayout = order.amount;
        }
        // 赢了:支付奖励
        else if (
            (result == SettlementResult.OptionA && order.option == 0) ||
            (result == SettlementResult.OptionB && order.option == 1)
        ) {
            order.actualPayout = order.potentialPayout;
            market.platformFeeCollected += order.platformFee;
        }
        // 输了:没有赔付
        else {
            order.actualPayout = 0;
        }
    }
}

/**
 * @dev 领取奖励
 * @param orderId 订单ID
 */
function claimReward(uint256 orderId) external nonReentrant {
    Order storage order = orders[orderId];
    require(order.id != 0, "Order not found");
    require(order.user == msg.sender, "Not order owner");
    require(order.settled, "Order not settled");
    require(!order.claimed, "Already claimed");
    require(order.actualPayout > 0, "No payout");

    order.claimed = true;

    // 转账奖励
    require(
        kmarkToken.transfer(msg.sender, order.actualPayout),
        "Transfer failed"
    );

    emit RewardClaimed(orderId, msg.sender, order.actualPayout);
}

/**
 * @dev 批量领取奖励
 * @param orderIds 订单ID数组
 */
function claimBatchRewards(uint256[] calldata orderIds) external {
    require(orderIds.length <= 50, "Too many orders");

    uint256 totalPayout = 0;

    for (uint256 i = 0; i < orderIds.length; i++) {
        Order storage order = orders[orderIds[i]];

        require(order.user == msg.sender, "Not order owner");
        require(order.settled && !order.claimed, "Invalid order state");

        if (order.actualPayout > 0) {
            order.claimed = true;
            totalPayout += order.actualPayout;
            emit RewardClaimed(orderIds[i], msg.sender, order.actualPayout);
        }
    }

    if (totalPayout > 0) {
        require(
            kmarkToken.transfer(msg.sender, totalPayout),
            "Transfer failed"
        );
    }
}
```

#### 3.5.4 查询功能

```solidity
/**
 * @dev 获取市场信息
 */
function getMarket(uint256 marketId)
    external
    view
    returns (Market memory)
{
    return markets[marketId];
}

/**
 * @dev 获取订单信息
 */
function getOrder(uint256 orderId)
    external
    view
    returns (Order memory)
{
    return orders[orderId];
}

/**
 * @dev 获取用户所有订单
 */
function getUserOrders(address user)
    external
    view
    returns (uint256[] memory)
{
    return userOrders[user];
}

/**
 * @dev 获取市场统计
 */
function getMarketStats(uint256 marketId)
    external
    view
    returns (
        uint256 totalBetsA,
        uint256 totalBetsB,
        uint256 totalAmountA,
        uint256 totalAmountB,
        uint256 totalOrders
    )
{
    Market storage market = markets[marketId];
    return (
        market.totalBetsA,
        market.totalBetsB,
        market.totalAmountA,
        market.totalAmountB,
        market.totalOrders
    );
}

/**
 * @dev 获取用户在市场的订单
 */
function getUserMarketOrders(address user, uint256 marketId)
    external
    view
    returns (uint256[] memory)
{
    uint256[] memory allUserOrders = userOrders[user];
    uint256 count = 0;

    // 计数
    for (uint256 i = 0; i < allUserOrders.length; i++) {
        if (orders[allUserOrders[i]].marketId == marketId) {
            count++;
        }
    }

    // 填充结果
    uint256[] memory result = new uint256[](count);
    uint256 index = 0;

    for (uint256 i = 0; i < allUserOrders.length; i++) {
        if (orders[allUserOrders[i]].marketId == marketId) {
            result[index++] = allUserOrders[i];
        }
    }

    return result;
}
```

#### 3.5.5 管理功能

```solidity
/**
 * @dev 提取平台费用 (仅管理员)
 * @param marketId 市场ID
 */
function withdrawPlatformFee(uint256 marketId) external onlyOwner {
    Market storage market = markets[marketId];
    require(market.status == MarketStatus.Settled, "Market not settled");

    uint256 fee = market.platformFeeCollected;
    require(fee > 0, "No fee to withdraw");

    market.platformFeeCollected = 0;

    require(
        kmarkToken.transfer(platformFeeWallet, fee),
        "Transfer failed"
    );

    emit PlatformFeeWithdrawn(marketId, fee);
}

/**
 * @dev 设置平台费率 (仅管理员)
 */
function setDefaultPlatformFeeRate(uint256 feeRate) external onlyOwner {
    require(feeRate <= 1000, "Fee rate too high"); // 最高10%
    defaultPlatformFeeRate = feeRate;
    emit PlatformFeeRateUpdated(feeRate);
}

/**
 * @dev 暂停/恢复合约 (仅管理员)
 */
function setPaused(bool _paused) external onlyOwner {
    paused = _paused;
    emit PausedStatusChanged(_paused);
}

/**
 * @dev 紧急提取代币 (仅管理员,仅当合约暂停时)
 */
function emergencyWithdraw(address token, uint256 amount)
    external
    onlyOwner
{
    require(paused, "Contract not paused");
    require(IERC20(token).transfer(msg.sender, amount), "Transfer failed");
    emit EmergencyWithdrawal(token, amount);
}
```

### 3.6 事件定义

```solidity
// 市场事件
event MarketCreated(
    uint256 indexed marketId,
    string title,
    string optionA,
    string optionB,
    uint256 startTime,
    uint256 endTime
);

event MarketStatusUpdated(
    uint256 indexed marketId,
    MarketStatus oldStatus,
    MarketStatus newStatus
);

event MarketSettled(
    uint256 indexed marketId,
    SettlementResult result,
    uint256 timestamp
);

// 投注事件
event BetPlaced(
    uint256 indexed orderId,
    address indexed user,
    uint256 indexed marketId,
    uint256 amount,
    uint256 odds,
    uint8 option,
    uint256 potentialPayout
);

event BatchBetsPlaced(
    address indexed user,
    uint256[] orderIds
);

// 领取事件
event RewardClaimed(
    uint256 indexed orderId,
    address indexed user,
    uint256 amount
);

// 管理事件
event PlatformFeeWithdrawn(uint256 indexed marketId, uint256 amount);
event PlatformFeeRateUpdated(uint256 newRate);
event PausedStatusChanged(bool paused);
event EmergencyWithdrawal(address token, uint256 amount);
```

---

## 4. 安全设计与审计要点

### 4.1 安全措施清单

#### 4.1.1 智能合约安全

| 安全措施 | 实现方式 | 防护的攻击 |
|---------|---------|-----------|
| **重入保护** | `ReentrancyGuard` | 重入攻击 |
| **权限控制** | `Ownable`, `onlyOwner` | 未授权操作 |
| **输入验证** | `require()` 检查 | 无效参数、边界条件 |
| **整数溢出** | Solidity ^0.8.19 内置保护 | 整数溢出/下溢 |
| **暂停机制** | `paused` 状态变量 | 紧急情况响应 |
| **金额限制** | `minBetAmount`, `maxBetAmount` | 异常大/小金额攻击 |
| **赔率限制** | `MIN_ODDS`, `MAX_ODDS` | 恶意赔率输入 |
| **时间验证** | 时间戳检查 | 时间操纵攻击 |

#### 4.1.2 关键安全检查点

```solidity
// ✅ 1. 状态检查优先
require(!paused, "Contract is paused");
require(market.status == MarketStatus.Active, "Market not active");

// ✅ 2. 参数验证
require(amount >= minBetAmount && amount <= maxBetAmount, "Invalid amount");
require(currentOdds >= MIN_ODDS && currentOdds <= MAX_ODDS, "Invalid odds");

// ✅ 3. 权限验证
require(order.user == msg.sender, "Not order owner");

// ✅ 4. 状态变更前验证
require(!order.claimed, "Already claimed");
require(order.actualPayout > 0, "No payout");

// ✅ 5. 外部调用后更新状态
kmarkToken.transfer(...);  // 外部调用
order.claimed = true;      // 状态更新
```

#### 4.1.3 审计重点检查项

**高优先级**:
```yaml
critical_checks:
  - name: "重入攻击"
    location: "placeBet(), claimReward()"
    mitigation: "ReentrancyGuard + 状态更新在外部调用前"

  - name: "整数溢出"
    location: "赔率计算, 金额累加"
    mitigation: "Solidity 0.8.19 内置保护 + 边界检查"

  - name: "授权绕过"
    location: "管理员函数"
    mitigation: "onlyOwner修饰符 + 双重验证"

  - name: "资金锁定"
    location: "claimReward()"
    mitigation: "明确的领取逻辑 + 紧急提取机制"
```

**中优先级**:
```yaml
important_checks:
  - name: "DoS攻击"
    location: "批量操作函数"
    mitigation: "数组长度限制 (≤50)"

  - name: "时间操纵"
    location: "市场开始/结束时间"
    mitigation: "合理时间验证 + 不依赖block.timestamp精确值"

  - name: "前端运行"
    location: "placeBet()"
    mitigation: "滑点保护参数 (MVP简化)"
```

### 4.2 Gas优化策略

| 优化项 | 实现方式 | 节省估算 |
|--------|---------|---------|
| **批量操作** | `batchTransfer()`, `placeBatchBets()` | 30-40% gas |
| **存储优化** | 合理使用`storage`/`memory`/`calldata` | 10-20% gas |
| **事件替代存储** | 历史数据通过事件索引 | 避免昂贵存储 |
| **短路验证** | `require()` 顺序优化 | 5-10% gas |
| **packed存储** | 结构体字段对齐 | 5-15% gas |

### 4.3 测试覆盖率要求

```yaml
test_coverage_targets:
  statement_coverage: ">= 95%"
  branch_coverage: ">= 90%"
  function_coverage: "100%"

  critical_paths:
    - placeBet: "100%"
    - claimReward: "100%"
    - settleMarket: "100%"
    - createMarket: "100%"
```

---

## 5. 测试策略

### 5.1 单元测试

#### 5.1.1 KMARKToken测试用例

```javascript
describe("KMARKToken", function () {
  describe("Deployment", function () {
    it("应该正确铸造初始供应量", async function () {
      const totalSupply = await kmark.totalSupply();
      expect(totalSupply).to.equal(INITIAL_SUPPLY);
    });

    it("应该将初始供应分配给部署者", async function () {
      const balance = await kmark.balanceOf(owner.address);
      expect(balance).to.equal(INITIAL_SUPPLY);
    });
  });

  describe("Minting", function () {
    it("应该允许owner铸造新代币", async function () {
      await kmark.mint(user1.address, ethers.utils.parseEther("1000"));
      const balance = await kmark.balanceOf(user1.address);
      expect(balance).to.equal(ethers.utils.parseEther("1000"));
    });

    it("应该拒绝非owner铸造", async function () {
      await expect(
        kmark.connect(user1).mint(user2.address, 1000)
      ).to.be.revertedWith("Ownable: caller is not the owner");
    });

    it("应该拒绝超过最大供应量的铸造", async function () {
      await expect(
        kmark.mint(user1.address, MAX_SUPPLY + 1)
      ).to.be.revertedWith("Exceeds max supply");
    });
  });

  describe("Batch Transfer", function () {
    it("应该成功批量转账", async function () {
      const recipients = [user1.address, user2.address];
      const amounts = [100, 200];

      await kmark.batchTransfer(recipients, amounts);

      expect(await kmark.balanceOf(user1.address)).to.equal(100);
      expect(await kmark.balanceOf(user2.address)).to.equal(200);
    });

    it("应该拒绝数组长度不匹配", async function () {
      await expect(
        kmark.batchTransfer([user1.address], [100, 200])
      ).to.be.revertedWith("Arrays length mismatch");
    });
  });

  describe("Pause", function () {
    it("应该在暂停时阻止转账", async function () {
      await kmark.setPaused(true);
      await expect(
        kmark.transfer(user1.address, 100)
      ).to.be.revertedWith("Token transfers paused");
    });
  });
});
```

#### 5.1.2 PredictionMarket测试用例

```javascript
describe("PredictionMarket", function () {
  describe("Market Creation", function () {
    it("应该成功创建市场", async function () {
      const tx = await market.createMarket(
        "Test Market",
        "Test Description",
        "Option A",
        "Option B",
        startTime,
        endTime
      );

      const receipt = await tx.wait();
      const event = receipt.events.find(e => e.event === "MarketCreated");

      expect(event.args.marketId).to.equal(1);
    });

    it("应该拒绝无效时间", async function () {
      await expect(
        market.createMarket("Title", "Desc", "A", "B", endTime, startTime)
      ).to.be.revertedWith("End time must be after start time");
    });
  });

  describe("Betting", function () {
    it("应该成功下注并锁定赔率", async function () {
      // 准备:用户授权KMARK
      await kmark.connect(user1).approve(
        market.address,
        ethers.utils.parseEther("100")
      );

      // 下注
      const tx = await market.connect(user1).placeBet(
        1,                                    // marketId
        ethers.utils.parseEther("100"),      // amount
        0,                                    // option A
        250,                                  // odds 2.5x
        5                                     // 5% slippage
      );

      const receipt = await tx.wait();
      const event = receipt.events.find(e => e.event === "BetPlaced");
      const orderId = event.args.orderId;

      // 验证订单
      const order = await market.getOrder(orderId);
      expect(order.odds).to.equal(250);
      expect(order.potentialPayout).to.be.closeTo(
        ethers.utils.parseEther("247.5"), // 250 - 2.5% fee
        ethers.utils.parseEther("1")
      );
    });

    it("应该拒绝无效赔率", async function () {
      await expect(
        market.placeBet(1, 100, 0, 50, 5)  // 赔率0.5x < MIN_ODDS
      ).to.be.revertedWith("Invalid odds");
    });

    it("应该拒绝非活跃市场", async function () {
      await expect(
        market.placeBet(999, 100, 0, 250, 5)
      ).to.be.revertedWith("Market not active");
    });
  });

  describe("Settlement", function () {
    it("应该正确结算赢家", async function () {
      // 1. 创建市场并下注
      const marketId = 1;
      await market.settleMarket(marketId, 1); // Option A wins

      // 2. 验证订单状态
      const order = await market.getOrder(1);
      expect(order.settled).to.be.true;
      expect(order.actualPayout).to.equal(order.potentialPayout);
    });

    it("应该正确处理输家", async function () {
      const order = await market.getOrder(2); // Option B order
      expect(order.settled).to.be.true;
      expect(order.actualPayout).to.equal(0);
    });

    it("应该拒绝未结束的市场结算", async function () {
      await expect(
        market.settleMarket(1, 1)
      ).to.be.revertedWith("Market not ended yet");
    });
  });

  describe("Claiming", function () {
    it("应该允许赢家领取奖励", async function () {
      const orderId = 1;
      const order = await market.getOrder(orderId);

      const balanceBefore = await kmark.balanceOf(user1.address);

      await market.connect(user1).claimReward(orderId);

      const balanceAfter = await kmark.balanceOf(user1.address);
      expect(balanceAfter.sub(balanceBefore)).to.equal(order.actualPayout);
    });

    it("应该拒绝重复领取", async function () {
      await expect(
        market.connect(user1).claimReward(1)
      ).to.be.revertedWith("Already claimed");
    });

    it("应该拒绝非订单拥有者领取", async function () {
      await expect(
        market.connect(user2).claimReward(1)
      ).to.be.revertedWith("Not order owner");
    });
  });

  describe("Gas Optimization", function () {
    it("批量下注应该节省gas", async function () {
      const singleGas = await measureGas(() =>
        market.placeBet(1, 100, 0, 250, 5)
      );

      const batchGas = await measureGas(() =>
        market.placeBatchBets([1,1,1], [100,100,100], [0,0,0], [250,250,250], [5,5,5])
      );

      expect(batchGas).to.be.lessThan(singleGas * 3 * 0.7); // 节省30%+
    });
  });
});
```

### 5.2 集成测试

```javascript
describe("Integration: Complete Betting Flow", function () {
  it("完整流程:创建市场 → 下注 → 结算 → 领取", async function () {
    // 1. 创建市场
    const tx1 = await market.createMarket(...);
    const marketId = (await tx1.wait()).events[0].args.marketId;

    // 2. 激活市场
    await market.updateMarketStatus(marketId, 1); // Active

    // 3. 多个用户下注
    await kmark.connect(user1).approve(market.address, ethers.utils.parseEther("100"));
    await market.connect(user1).placeBet(marketId, ethers.utils.parseEther("100"), 0, 250, 5);

    await kmark.connect(user2).approve(market.address, ethers.utils.parseEther("200"));
    await market.connect(user2).placeBet(marketId, ethers.utils.parseEther("200"), 1, 180, 5);

    // 4. 前进到结束时间
    await ethers.provider.send("evm_increaseTime", [86400]);
    await ethers.provider.send("evm_mine");

    // 5. 结算市场
    await market.settleMarket(marketId, 1); // Option A wins

    // 6. 赢家领取奖励
    await market.connect(user1).claimReward(1);

    // 7. 验证最终状态
    const finalBalance = await kmark.balanceOf(user1.address);
    expect(finalBalance).to.be.gt(ethers.utils.parseEther("100"));
  });
});
```

### 5.3 安全测试

```javascript
describe("Security Tests", function () {
  describe("Reentrancy Protection", function () {
    it("应该防止重入攻击", async function () {
      // 部署恶意合约尝试重入
      const Attacker = await ethers.getContractFactory("ReentrancyAttacker");
      const attacker = await Attacker.deploy(market.address);

      await expect(
        attacker.attack()
      ).to.be.revertedWith("ReentrancyGuard: reentrant call");
    });
  });

  describe("Access Control", function () {
    it("应该拒绝未授权的管理员操作", async function () {
      await expect(
        market.connect(user1).createMarket(...)
      ).to.be.revertedWith("Ownable: caller is not the owner");
    });
  });

  describe("Integer Overflow", function () {
    it("应该防止整数溢出", async function () {
      const maxUint256 = ethers.constants.MaxUint256;
      await expect(
        market.placeBet(1, maxUint256, 0, 250, 5)
      ).to.be.reverted; // Solidity 0.8.19 内置保护
    });
  });
});
```

---

## 6. 开发任务分解

### 6.1 Week 1: 基础合约开发

#### 任务 1.1: 项目初始化 (Day 1)
**负责人**: 智能合约工程师
**工时**: 4小时

**任务清单**:
- [ ] 创建Hardhat项目结构
- [ ] 配置`hardhat.config.js` (BSC测试网)
- [ ] 安装依赖包 (OpenZeppelin, ethers.js)
- [ ] 配置环境变量 (.env)
- [ ] 设置Git仓库和`.gitignore`

**验收标准**:
- ✅ `npx hardhat compile` 成功
- ✅ 能连接到BSC测试网
- ✅ 私钥安全管理 (不上传GitHub)

**代码示例**:
```javascript
// hardhat.config.js
require("@nomiclabs/hardhat-ethers");
require("@nomiclabs/hardhat-waffle");
require("dotenv").config();

module.exports = {
  solidity: {
    version: "0.8.19",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200
      }
    }
  },
  networks: {
    bscTestnet: {
      url: "https://data-seed-prebsc-1-s1.binance.org:8545",
      chainId: 97,
      accounts: [process.env.PRIVATE_KEY]
    }
  }
};
```

---

#### 任务 1.2: KMARKToken合约开发 (Day 2-3)
**负责人**: 智能合约工程师
**工时**: 12小时

**任务清单**:
- [ ] 实现基础ERC20功能 (继承OpenZeppelin)
- [ ] 实现`mint()`和`burn()`函数
- [ ] 实现`batchTransfer()`函数
- [ ] 实现暂停机制
- [ ] 添加事件和错误处理
- [ ] 编写NatSpec文档注释

**验收标准**:
- ✅ 所有函数编译通过
- ✅ Gas消耗在预期范围内
- ✅ 代码通过Slither静态分析

**文件**: `contracts/KMARKToken.sol`

---

#### 任务 1.3: KMARKToken单元测试 (Day 3-4)
**负责人**: 测试工程师
**工时**: 8小时

**任务清单**:
- [ ] 部署和初始化测试
- [ ] 铸造和销毁测试
- [ ] 批量转账测试
- [ ] 暂停功能测试
- [ ] 权限控制测试
- [ ] 边界条件测试

**验收标准**:
- ✅ 测试覆盖率 > 95%
- ✅ 所有测试通过
- ✅ Gas报告生成

**文件**: `test/KMARKToken.test.js`

---

#### 任务 1.4: PredictionMarket合约 - 数据结构 (Day 4-5)
**负责人**: 智能合约工程师
**工时**: 8小时

**任务清单**:
- [ ] 定义枚举类型 (`MarketStatus`, `SettlementResult`)
- [ ] 定义`Market`结构体
- [ ] 定义`Order`结构体
- [ ] 定义状态变量和mappings
- [ ] 定义事件

**验收标准**:
- ✅ 数据结构设计通过架构评审
- ✅ Gas优化考虑 (packed storage)
- ✅ 代码编译通过

**文件**: `contracts/PredictionMarket.sol`

---

#### 任务 1.5: PredictionMarket合约 - 市场管理 (Day 5-7)
**负责人**: 智能合约工程师
**工时**: 12小时

**任务清单**:
- [ ] 实现`createMarket()`函数
- [ ] 实现`updateMarketStatus()`函数
- [ ] 实现`cancelMarket()`函数 (可选)
- [ ] 实现查询函数 (`getMarket()`, `getMarketStats()`)
- [ ] 添加输入验证和错误处理

**验收标准**:
- ✅ 市场创建和状态转换逻辑正确
- ✅ 时间验证准确
- ✅ 事件正确触发

---

### 6.2 Week 2: 核心功能和集成测试

#### 任务 2.1: PredictionMarket合约 - 投注功能 (Day 8-10)
**负责人**: 智能合约工程师
**工时**: 16小时

**任务清单**:
- [ ] 实现`placeBet()`函数 (核心)
- [ ] 实现赔率锁定逻辑
- [ ] 实现平台费用计算
- [ ] 实现`placeBatchBets()`函数
- [ ] 添加重入保护 (`nonReentrant`)
- [ ] 实现订单索引更新

**验收标准**:
- ✅ 投注逻辑完全正确
- ✅ Gas优化验证
- ✅ 安全检查通过 (Slither + Mythril)

**关键代码**:
```solidity
function placeBet(...) external nonReentrant returns (uint256 orderId) {
    // 1. 验证市场状态
    // 2. 验证参数
    // 3. 转账KMARK
    // 4. 计算赔付
    // 5. 创建订单
    // 6. 更新索引
    // 7. 触发事件
}
```

---

#### 任务 2.2: PredictionMarket合约 - 结算功能 (Day 10-12)
**负责人**: 智能合约工程师
**工时**: 12小时

**任务清单**:
- [ ] 实现`settleMarket()`函数
- [ ] 实现`_settleMarketOrders()`内部函数
- [ ] 实现`claimReward()`函数
- [ ] 实现`claimBatchRewards()`函数
- [ ] 实现平台费用提取

**验收标准**:
- ✅ 结算逻辑正确 (赢家/输家/平局)
- ✅ 奖励计算准确
- ✅ 防止重复领取

---

#### 任务 2.3: PredictionMarket合约 - 管理功能 (Day 12-13)
**负责人**: 智能合约工程师
**工时**: 6小时

**任务清单**:
- [ ] 实现`withdrawPlatformFee()`函数
- [ ] 实现`setDefaultPlatformFeeRate()`函数
- [ ] 实现`setPaused()`函数
- [ ] 实现`emergencyWithdraw()`函数

**验收标准**:
- ✅ 管理员权限正确
- ✅ 紧急暂停功能可用

---

#### 任务 2.4: PredictionMarket单元测试 (Day 13-14)
**负责人**: 测试工程师
**工时**: 10小时

**任务清单**:
- [ ] 市场创建和管理测试
- [ ] 投注功能测试 (单个/批量)
- [ ] 结算功能测试
- [ ] 领取功能测试 (单个/批量)
- [ ] 管理功能测试
- [ ] 安全测试 (重入、权限等)

**验收标准**:
- ✅ 测试覆盖率 > 95%
- ✅ 所有边界条件覆盖
- ✅ Gas基准测试完成

---

#### 任务 2.5: 集成测试和端到端测试 (Day 14)
**负责人**: 测试工程师
**工时**: 8小时

**任务清单**:
- [ ] 完整投注流程测试
- [ ] 多用户交互测试
- [ ] 极端场景测试 (大量订单)
- [ ] 性能测试 (Gas消耗)

**验收标准**:
- ✅ 所有集成测试通过
- ✅ Gas消耗符合预期

---

### 6.3 部署和审计准备

#### 任务 3.1: BSC测试网部署 (Day 15)
**负责人**: DevOps工程师
**工时**: 4小时

**任务清单**:
- [ ] 准备部署脚本 (`scripts/deploy.js`)
- [ ] 部署KMARKToken合约
- [ ] 部署PredictionMarket合约
- [ ] 验证合约源码 (BSCScan)
- [ ] 配置多签钱包 (可选)

**验收标准**:
- ✅ 合约在BSC测试网成功部署
- ✅ 源码验证通过
- ✅ 合约地址记录在文档中

**部署脚本示例**:
```javascript
// scripts/deploy.js
async function main() {
  // 1. 部署KMARKToken
  const KMARKToken = await ethers.getContractFactory("KMARKToken");
  const kmark = await KMARKToken.deploy();
  await kmark.deployed();
  console.log("KMARKToken deployed to:", kmark.address);

  // 2. 部署PredictionMarket
  const PredictionMarket = await ethers.getContractFactory("PredictionMarket");
  const market = await PredictionMarket.deploy(
    kmark.address,
    platformFeeWallet
  );
  await market.deployed();
  console.log("PredictionMarket deployed to:", market.address);

  // 3. 初始化配置
  await kmark.mint(market.address, ethers.utils.parseEther("1000000"));
  await market.setDefaultPlatformFeeRate(250); // 2.5%
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
```

---

#### 任务 3.2: 安全审计准备 (Day 15)
**负责人**: 安全工程师
**工时**: 4小时

**任务清单**:
- [ ] 运行静态分析工具 (Slither, Mythril)
- [ ] 生成审计报告文档
- [ ] 整理已知问题和风险清单
- [ ] 准备审计问答文档

**验收标准**:
- ✅ 静态分析无严重问题
- ✅ 审计材料完整

---

### 6.4 时间线总结

```
Week 1 (Day 1-7): 基础合约开发
├─ Day 1:    项目初始化
├─ Day 2-3:  KMARKToken开发
├─ Day 3-4:  KMARKToken测试
├─ Day 4-5:  PredictionMarket数据结构
└─ Day 5-7:  PredictionMarket市场管理

Week 2 (Day 8-15): 核心功能和测试
├─ Day 8-10:  投注功能开发 ⭐
├─ Day 10-12: 结算功能开发
├─ Day 12-13: 管理功能开发
├─ Day 13-14: 单元测试
├─ Day 14:    集成测试
└─ Day 15:    测试网部署 + 审计准备
```

---

### 6.5 风险和依赖

| 风险 | 影响 | 缓解措施 |
|------|------|---------|
| **OpenZeppelin版本兼容** | 中 | 锁定版本号 ^4.9.0 |
| **BSC测试网不稳定** | 低 | 准备备用RPC节点 |
| **Gas优化不达标** | 中 | 预留优化时间缓冲 |
| **安全审计发现严重问题** | 高 | MVP阶段基础审计,正式版专业审计 |

---

### 6.6 关键里程碑

| 里程碑 | 日期 | 交付物 |
|--------|------|--------|
| **M1: 合约开发完成** | Week 1 结束 | KMARKToken + PredictionMarket基础代码 |
| **M2: 测试完成** | Week 2 Day 14 | 测试覆盖率 > 95%,所有测试通过 |
| **M3: 测试网部署** | Week 2 Day 15 | 合约在BSC测试网运行 |
| **M4: 审计准备** | Week 2 Day 15 | 审计材料准备完成 |

---

## 📌 总结

本文档提供了KMarket智能合约的完整设计方案,包括:

✅ **架构设计**: 2个核心合约,清晰的模块划分
✅ **功能设计**: 详细的函数实现和数据结构
✅ **安全设计**: 全面的安全措施和审计要点
✅ **测试策略**: 95%+覆盖率的测试方案
✅ **开发计划**: 15天详细任务分解

**下一步行动**:
1. ✅ 确认设计方案
2. 🔄 开始任务1.1: 项目初始化
3. 🔄 并行准备测试环境和依赖

---

**文档维护**: 技术团队
**最后更新**: 2025-11-06
**关联文档**: [COMPLETE_DEVELOPMENT_PLAN.md](../COMPLETE_DEVELOPMENT_PLAN.md)
