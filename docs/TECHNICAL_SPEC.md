# KMarket BSC预测市场 - 技术方案文档

> **Technical Specification**
> **版本**: v2.0
> **更新日期**: 2025-01-05

---

## 一、架构概览

### 1.1 系统架构

```
┌──────────────────────────────────────────────┐
│          用户层（Web/Mobile DApp）            │
└─────────────────┬────────────────────────────┘
                  │ Web3.js / ethers.js
┌─────────────────┴────────────────────────────┐
│       Rust后端（Axum + Redis + WebSocket）   │
│  - 赔率计算引擎（AMM算法）                    │
│  - 实时赔率推送（WebSocket）                  │
│  - 杠杆清算监控（Cron任务）                   │
└─────────────────┬────────────────────────────┘
                  │ Web3 Provider
┌─────────────────┴────────────────────────────┐
│        BSC智能合约层（Solidity ^0.8.19）     │
│  - PredictionMarket.sol（v2.0核心合约）      │
│  - KMARKToken.sol（BEP-20代币）             │
│  - VirtualLeverageV1.sol（Phase 1）         │
│  - VirtualLeverageV2.sol（Phase 2升级）     │
└──────────────────────────────────────────────┘
```

### 1.2 v2.0核心创新

#### 赔率参数化（Odds as Parameters）

**v1.0问题**：
- 赔率存储在链上Oracle合约
- 每次更新需要链上交易（Gas费$5）
- 延迟5-10秒（区块确认时间）

**v2.0解决方案**：
```solidity
// v1.0: 赔率存储在链上
contract OddsOracle {
    mapping(uint256 => uint256) public currentOdds;
    function updateOdds(uint256 marketId, uint256 newOdds) external;
}

// v2.0: 赔率作为参数传入
function placeBet(
    uint256 marketId,
    uint256 amount,
    uint8 option,
    uint256 currentOdds,    // ⭐ 前端传入当前赔率
    uint256 maxSlippage     // ⭐ 滑点保护
) external returns (uint256 orderId) {
    // 验证赔率在合理范围
    require(currentOdds >= 100 && currentOdds <= 10000, "Invalid odds");

    // 转移代币
    kmarkToken.transferFrom(msg.sender, address(this), amount);

    // 锁定赔率到订单
    orders[orderId] = Order({
        user: msg.sender,
        amount: amount,
        odds: currentOdds,  // ⭐ 永久锁定，不可更改
        option: option
    });
}
```

**技术效果**：
- ✅ Gas费：99.3%节省（$12,960/月 → $90/月）
- ✅ 延迟：50-100倍提升（5-10秒 → <100ms）
- ✅ 合约简化：3个 → 2个

---

## 二、Phase 1：虚拟杠杆实现

### 2.1 核心机制

**虚拟杠杆** = 放大收益计算，无真实借贷

```solidity
contract PredictionMarketVirtualLeverage {
    struct VirtualLeverageOrder {
        uint256 actualAmount;      // 真实投入：100 KMARK
        uint8 leverage;            // 杠杆倍数：5x
        uint256 effectiveAmount;   // 有效金额：500 KMARK
    }

    struct MarketStats {
        uint256 actualPoolA;       // A方真实资金池
        uint256 effectivePoolA;    // A方虚拟有效投注
        uint256 actualPoolB;
        uint256 effectivePoolB;
    }

    function placeLeverageBet(
        uint256 marketId,
        uint256 amount,
        uint8 leverage,  // 1x-5x
        uint8 option
    ) external returns (uint256 orderId) {
        // 1. 只转移真实金额
        kmarkToken.transferFrom(msg.sender, address(this), amount);

        // 2. 计算有效金额（虚拟）
        uint256 effectiveAmount = amount * leverage;

        // 3. 更新统计
        if (option == 0) {
            stats.actualPoolA += amount;
            stats.effectivePoolA += effectiveAmount;
        }
    }

    function claimReward(uint256 orderId) external {
        // 使用有效金额计算收益
        uint256 basePayout = (order.effectiveAmount * actualPoolAfterFee)
                           / totalWinningEffective;

        // ⭐ 最低赔付保证
        uint256 finalPayout = max(basePayout, order.actualAmount);

        kmarkToken.transfer(msg.sender, finalPayout);
    }
}
```

### 2.2 关键技术点

#### 最低赔付保证算法

**问题场景**：
```
市场统计：
  曼城方真实资金：1000 KMARK
  曼城方虚拟有效投注：5000 KMARK（高杠杆）
  利物浦方真实资金：500 KMARK
  利物浦方虚拟有效投注：500 KMARK（无杠杆）

如果利物浦获胜：
  奖池：1500 KMARK（扣费后1455）

  错误计算（用总有效投注5500作分母）：
    利物浦用户收益 = (500 / 5500) × 1455 = 132 KMARK ❌
    用户投入500，却只赚132，亏损368！

  正确计算（只用获胜方有效投注500作分母）：
    利物浦用户收益 = (500 / 500) × 1455 = 1455 KMARK ✅
```

**解决方案**：
```solidity
// 分离统计A方和B方
uint256 totalWinningEffective = (option == 0)
    ? stats.effectivePoolA
    : stats.effectivePoolB;

// 计算基础赔付
uint256 basePayout = (order.effectiveAmount * actualPoolAfterFee)
                   / totalWinningEffective;

// 最低保证（至少返还本金）
uint256 finalPayout = (basePayout > order.actualAmount)
    ? basePayout
    : order.actualAmount;
```

#### 风险监控

```solidity
function checkLeverageImbalance(uint256 marketId) internal {
    uint256 totalEffective = stats.effectivePoolA + stats.effectivePoolB;
    uint256 imbalanceA = (stats.effectivePoolA * 10000) / totalEffective;

    // 一方超过70%触发警告
    if (imbalanceA > 7000 || imbalanceA < 3000) {
        stats.riskWarning = true;
        emit RiskWarning(marketId, imbalanceA);
    }
}
```

### 2.3 合约架构设计

**方案：独立杠杆合约**（推荐）

```
PredictionMarket.sol（已有，不修改）
       ↓ 调用
PredictionMarketVirtualLeverage.sol（新增）
       ↓ 使用
KMARKToken.sol（已有）
```

**优点**：
- ✅ 不修改核心合约（降低风险）
- ✅ 独立部署和升级
- ✅ Phase 2升级无需数据迁移

---

## 三、Phase 2：真实杠杆实现

### 3.1 核心机制

**真实杠杆** = 从流动性池借款，需清算管理

```solidity
contract LeverageLiquidityPool {
    uint256 public totalLiquidity;
    uint256 public totalBorrowed;
    uint256 public baseInterestRate = 500; // 5% APR

    function deposit(uint256 amount) external {
        // LP存入KMARK，赚取利息
        uint256 shares = (amount * getTotalShares()) / totalLiquidity;
        lpPositions[msg.sender].shareTokens += shares;
    }

    function borrow(uint256 amount) external onlyAuthorized {
        // 计算动态利率
        uint256 utilization = (totalBorrowed * 10000) / totalLiquidity;
        uint256 interestRate = baseInterestRate + (utilization * 10 / 10000);

        // 记录借款
        borrows[borrowId] = BorrowRecord({
            amount: amount,
            interestRate: interestRate,
            borrowTime: block.timestamp
        });

        kmarkToken.transfer(msg.sender, amount);
    }
}
```

### 3.2 清算机制

```solidity
contract PredictionMarketVirtualLeverageV2 {
    struct RealLeverageOrder {
        uint256 collateral;        // 抵押品
        uint256 leverage;          // 杠杆倍数
        uint256 borrowAmount;      // 借款金额
        uint256 entryOdds;         // 入场赔率
    }

    function checkLiquidation(
        uint256 orderId,
        uint256 currentOdds
    ) public view returns (bool) {
        // 清算线计算
        uint256 liquidationOdds = (order.collateral * 11000)
                                / (order.positionSize * 100);

        // 示例：2.0x入场，10x杠杆
        // liquidationOdds = (100 × 110%) / 1000 = 1.11x

        return currentOdds <= liquidationOdds;
    }

    function liquidate(uint256 orderId) external {
        require(checkLiquidation(orderId, getCurrentOdds()));

        // 强制平仓
        // 归还借款
        // 清算费给LP池
        // 剩余返还用户
    }
}
```

### 3.3 混合模式设计

```solidity
// V2合约提供两种接口

// 接口1：虚拟杠杆（1x-5x）
function placeLeverageBet(...) external returns (uint256);

// 接口2：真实杠杆（2x-10x）
function placeRealLeverageBet(
    uint256 marketId,
    uint256 collateral,
    uint256 leverage,
    uint8 option
) external returns (uint256 realOrderId) {
    // 从流动性池借款
    uint256 borrowAmount = collateral * (leverage - 1);
    uint256 borrowId = liquidityPool.borrow(borrowAmount);

    // 总投注 = 抵押品 + 借款
    uint256 positionSize = collateral + borrowAmount;

    // 下注
    predictionMarket.placeBet(marketId, positionSize, option);

    // 启动清算监控
    _startLiquidationMonitoring(realOrderId);
}
```

---

## 四、合约升级策略

### 4.1 透明代理模式

**架构**：

```
TransparentUpgradeableProxy（0xABCD...永久不变）
      ↓ delegatecall
VirtualLeverageV1（逻辑合约V1）

升级后：

TransparentUpgradeableProxy（0xABCD...不变）
      ↓ delegatecall
VirtualLeverageV2（逻辑合约V2，新地址）
```

**优势**：
- ✅ 合约地址不变（用户无感知）
- ✅ 历史数据完整保留
- ✅ 用户授权(approve)保留
- ✅ 支持多次升级

### 4.2 存储兼容性规则

```solidity
// V1存储布局
contract VirtualLeverageV1 {
    // 槽位0-2: OpenZeppelin标准
    // 槽位3: predictionMarket
    PredictionMarket public predictionMarket;
    // 槽位4: kmarkToken
    KMARKToken public kmarkToken;
    // 槽位5-10: 其他变量
}

// V2存储布局（升级兼容）
contract VirtualLeverageV2 {
    // 槽位0-10: 完全相同（不能删除/重排）⭐
    PredictionMarket public predictionMarket;
    KMARKToken public kmarkToken;
    // ... 保持V1所有变量

    // 槽位11+: 新增变量（只能在末尾添加）⭐
    LeverageLiquidityPool public liquidityPool;  // 新增
    mapping(uint256 => RealLeverageOrder) public realLeverageOrders;  // 新增
}
```

**关键规则**：
1. ❌ 不能删除已有变量
2. ❌ 不能改变已有变量顺序
3. ✅ 只能在末尾添加新变量

### 4.3 升级流程

```bash
# 1. 部署V2逻辑合约
npx hardhat run scripts/deployV2.js --network bsc

# 2. 测试网演练
npx hardhat run scripts/upgradeTestnet.js --network bscTestnet

# 3. 验证存储兼容性
npx hardhat verify-upgrade ProxyAddress V2Address

# 4. 主网升级（多签批准）
ProxyAdmin.upgradeAndCall(
    proxy: 0xABCD...1234,
    newImplementation: 0x5678...EFGH,
    data: initializeV2()
)

# 5. 验证升级
- 合约地址未变
- 历史订单可查询
- V1功能正常
- V2功能可用
```

---

## 五、开发时间线

### 5.1 Phase 1（10周）

| 周次 | 任务 | 交付物 |
|-----|------|-------|
| W1-2 | 合约开发 | VirtualLeverageV1.sol |
| W2 | 代理集成 | OpenZeppelin代理 |
| W3 | 单元测试 | 覆盖率>90% |
| W4 | 集成测试 | 端到端测试 |
| W5 | 测试网部署 | BSC Testnet |
| W6 | 前端开发 | 杠杆UI |
| W7 | 内部测试 | Bug修复 |
| W8 | 安全审计 | 审计报告 |
| W9 | 审计修复 | 修复高危问题 |
| W10 | 主网部署 | BSC Mainnet |

### 5.2 Phase 2（14周）

| 周次 | 任务 | 交付物 |
|-----|------|-------|
| W1-2 | 流动性池 | LeverageLiquidityPool.sol |
| W3-4 | V2开发 | VirtualLeverageV2.sol |
| W5 | 兼容测试 | 存储布局验证 |
| W6 | 清算系统 | 链下监控服务 |
| W7-8 | 集成测试 | 混合模式测试 |
| W9 | 测试网升级 | Testnet升级演练 |
| W10 | 前端升级 | 双模式UI |
| W11-12 | 安全审计 | 增量审计 |
| W13 | 审计修复 | 修复问题 |
| W14 | 主网升级 | 无感知升级 |

---

## 六、技术风险

### 6.1 风险评估

| 风险 | 概率 | 影响 | 缓解措施 |
|-----|------|------|---------|
| 虚拟杠杆不平衡 | 中 | 中 | 实时监控+动态限制 |
| 合约升级失败 | 低 | 高 | OpenZeppelin插件+演练 |
| Gas费超预算 | 低 | 中 | 批量操作优化 |
| 清算系统故障 | 中 | 高 | 多重备份+告警 |

### 6.2 安全措施

**代码审计**：
- Phase 1: CertiK/PeckShield（$15K）
- Phase 2: 增量审计（$15K）

**测试覆盖**：
- 单元测试覆盖率>90%
- 集成测试覆盖所有用户场景
- Fuzzing测试边界条件

**监控告警**：
- 杠杆不平衡实时监控
- Gas价格异常告警
- 清算系统健康检查

---

## 七、技术栈

### 7.1 智能合约

- **语言**: Solidity ^0.8.19
- **框架**: Hardhat
- **标准**: OpenZeppelin Contracts
- **升级**: OpenZeppelin Upgrades Plugin

### 7.2 后端服务

- **语言**: Rust
- **框架**: Axum
- **数据库**: Redis（赔率缓存）
- **WebSocket**: tokio-tungstenite

### 7.3 前端

- **框架**: Next.js 14
- **Web3**: ethers.js v6
- **状态管理**: Zustand
- **UI**: Tailwind CSS + shadcn/ui

---

## 八、附录

### 8.1 相关文档

- [产品需求文档](./PRD.md) - 需求与功能规划
- [业务决策文档](./BUSINESS_PLAN.md) - 成本与决策框架

### 8.2 OpenZeppelin资源

- [Upgrades Plugins](https://docs.openzeppelin.com/upgrades-plugins/1.x/)
- [Transparent Proxy](https://docs.openzeppelin.com/contracts/4.x/api/proxy)
- [Writing Upgradeable Contracts](https://docs.openzeppelin.com/upgrades-plugins/1.x/writing-upgradeable)

---

**文档版本**: v1.0
**维护者**: 技术团队
**下次审查**: Phase 1 Week 5
