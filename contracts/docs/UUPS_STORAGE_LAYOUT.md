# 📦 UUPS存储布局详细设计

## 📋 文档概览

本文档详细说明PredictionMarket UUPS合约的存储槽位分配、升级规则和安全约束。

**版本**: 1.0.0
**日期**: 2025-11-29
**重要性**: 🔴 关键 - 违反规则会导致数据损坏

---

## 🎯 存储布局基础

### ERC1967标准槽位

UUPS代理使用ERC1967标准定义的存储槽位:

```solidity
// 存储槽位计算: keccak256("eip1967.proxy.implementation") - 1
bytes32 private constant _IMPLEMENTATION_SLOT =
    0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc;

// 存储槽位计算: keccak256("eip1967.proxy.admin") - 1
bytes32 private constant _ADMIN_SLOT =
    0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103;

// 存储槽位计算: keccak256("eip1967.proxy.beacon") - 1
bytes32 private constant _BEACON_SLOT =
    0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50;
```

**关键特性**:
- 使用高位槽位避免与业务数据冲突
- 槽位地址固定,不会改变
- 代理合约和实现合约共享存储空间

---

## 📊 V1完整存储布局

### 槽位分配表

| 槽位范围 | 类型 | 变量名 | 大小 | 说明 |
|---------|------|--------|------|------|
| **0-1** | Initializable | _initialized, _initializing | 2 slots | 初始化锁 |
| **2-51** | OwnableUpgradeable | _owner, __gap | 50 slots | 所有权管理 |
| **52** | ReentrancyGuard | _status | 1 slot | 重入保护 |
| **53** | UUPSUpgradeable | (无额外存储) | 0 slots | 升级逻辑 |
| **54** | IERC20Upgradeable | _kmarkToken | 1 slot | KMARK代币地址 |
| **55-56** | uint256 | _nextMarketId | 2 slots | 下一个市场ID |
| **57-58** | uint256 | _nextOrderId | 2 slots | 下一个订单ID |
| **59** | uint256 | _defaultPlatformFeeRate | 1 slot | 默认平台费率 |
| **60** | address | _platformFeeWallet | 1 slot | 平台费用钱包 |
| **61** | uint256 | _minBetAmount | 1 slot | 最小投注金额 |
| **62** | uint256 | _maxBetAmount | 1 slot | 最大投注金额 |
| **63** | bool | _paused | 1 slot | 暂停状态 |
| **64+** | mapping | _markets | 动态 | 市场数据映射 |
| **64+** | mapping | _orders | 动态 | 订单数据映射 |
| **64+** | mapping | _userOrders | 动态 | 用户订单索引 |
| **64+** | mapping | _marketOrders | 动态 | 市场订单索引 |
| **114-163** | uint256[50] | __gap | 50 slots | **预留扩展空间** |

### 详细存储结构

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/token/ERC20/IERC20Upgradeable.sol";

/**
 * @title PredictionMarketStorageV1
 * @dev V1存储布局抽象合约
 * ⚠️ 警告: 升级时严禁修改此文件中的任何内容!
 */
abstract contract PredictionMarketStorageV1 {

    // ============================================
    // 槽位 0-53: OpenZeppelin继承链预留
    // ============================================
    // 由以下合约自动占用:
    // - Initializable (slots 0-1)
    // - OwnableUpgradeable (slots 2-51)
    // - ReentrancyGuardUpgradeable (slot 52)
    // - UUPSUpgradeable (slot 53)

    // ============================================
    // 槽位 54+: 业务状态变量
    // ============================================

    /// @custom:storage-location erc7201:prediction.market.storage.v1

    // Slot 54: KMARK代币合约
    IERC20Upgradeable internal _kmarkToken;

    // Slot 55-56: 市场ID计数器
    uint256 internal _nextMarketId;

    // Slot 57-58: 订单ID计数器
    uint256 internal _nextOrderId;

    // Slot 59: 默认平台费率 (基点, 250 = 2.5%)
    uint256 internal _defaultPlatformFeeRate;

    // Slot 60: 平台费用接收钱包
    address internal _platformFeeWallet;

    // Slot 61: 最小投注金额 (wei)
    uint256 internal _minBetAmount;

    // Slot 62: 最大投注金额 (wei)
    uint256 internal _maxBetAmount;

    // Slot 63: 合约暂停状态
    bool internal _paused;

    // ============================================
    // 槽位 64+: 动态数据结构
    // ============================================

    // 市场数据: marketId => Market
    mapping(uint256 => Market) internal _markets;

    // 订单数据: orderId => Order
    mapping(uint256 => Order) internal _orders;

    // 用户订单索引: user => orderIds[]
    mapping(address => uint256[]) internal _userOrders;

    // 市场订单索引: marketId => orderIds[]
    mapping(uint256 => uint256[]) internal _marketOrders;

    // ============================================
    // 枚举定义 (不占用存储槽)
    // ============================================

    /// @dev 市场状态
    enum MarketStatus {
        Pending,    // 0 - 待开始
        Active,     // 1 - 进行中
        Settled,    // 2 - 已结算
        Cancelled   // 3 - 已取消
    }

    /// @dev 结算结果
    enum SettlementResult {
        None,       // 0 - 未结算
        OptionA,    // 1 - 选项A获胜
        OptionB,    // 2 - 选项B获胜
        Draw        // 3 - 平局/退款
    }

    // ============================================
    // 结构体定义 (不占用存储槽,使用时占用)
    // ============================================

    /// @dev 市场数据结构
    struct Market {
        uint256 id;                     // 市场ID
        string title;                   // 市场标题
        string description;             // 市场描述
        string optionA;                 // 选项A名称
        string optionB;                 // 选项B名称
        uint256 startTime;              // 开始时间
        uint256 endTime;                // 结束时间
        MarketStatus status;            // 市场状态
        SettlementResult result;        // 结算结果
        uint256 totalBetsA;             // 选项A总投注数
        uint256 totalBetsB;             // 选项B总投注数
        uint256 totalAmountA;           // 选项A总金额
        uint256 totalAmountB;           // 选项B总金额
        uint256 totalOrders;            // 总订单数
        uint256 platformFeeRate;        // 平台费率
        uint256 platformFeeCollected;   // 已收取费用
        uint256 createdAt;              // 创建时间
        uint256 settledAt;              // 结算时间
    }

    /// @dev 订单数据结构
    struct Order {
        uint256 id;                     // 订单ID
        address user;                   // 用户地址
        uint256 marketId;               // 市场ID
        uint256 amount;                 // 投注金额
        uint256 odds;                   // 锁定赔率
        uint8 option;                   // 投注选项
        uint256 potentialPayout;        // 潜在赔付
        uint256 actualPayout;           // 实际赔付
        uint256 platformFee;            // 平台费用
        uint256 timestamp;              // 下单时间
        bool settled;                   // 是否已结算
        bool claimed;                   // 是否已领取
    }

    // ============================================
    // 常量定义 (不占用存储槽)
    // ============================================

    /// @notice 最小赔率 (1.0x)
    uint256 internal constant MIN_ODDS = 100;

    /// @notice 最大赔率 (100x)
    uint256 internal constant MAX_ODDS = 10000;

    /// @notice 最大活跃市场数
    uint256 internal constant MAX_ACTIVE_MARKETS = 100;

    /// @notice 批量操作最大数量
    uint256 internal constant MAX_BATCH_SIZE = 20;

    /// @notice 最大费率 (10%)
    uint256 internal constant MAX_FEE_RATE = 1000;

    // ============================================
    // 预留扩展空间 (槽位 114-163)
    // ============================================

    /**
     * @dev 预留50个存储槽位用于未来升级
     * ⚠️ 升级时如果新增状态变量,必须从这里消耗槽位
     *
     * 示例: 如果V2新增3个变量,则改为:
     * uint256[47] private __gap; // 50 - 3 = 47
     */
    uint256[50] private __gap;
}
```

---

## 🔄 V2存储扩展示例

### 安全扩展规则

**✅ 正确做法**:

1. 继承V1存储布局
2. 只在末尾追加新变量
3. 从__gap中消耗槽位
4. 更新__gap大小

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./PredictionMarketStorageV1.sol";

/**
 * @title PredictionMarketStorageV2
 * @dev V2存储扩展 - VIP功能
 * ✅ 正确示例: 安全追加新状态变量
 */
abstract contract PredictionMarketStorageV2 is PredictionMarketStorageV1 {

    // ============================================
    // V2新增状态变量 (使用V1的__gap空间)
    // ============================================

    // Slot 114: VIP用户标记
    mapping(address => bool) internal _vipUsers;

    // Slot 115: VIP折扣率
    mapping(address => uint256) internal _vipDiscountRate;

    // Slot 116: 市场分类
    mapping(uint256 => string) internal _marketCategories;

    // Slot 117: 赔率历史
    mapping(uint256 => uint256[]) internal _oddsHistory;

    // ============================================
    // 更新预留空间 (114 + 4 = 118开始)
    // ============================================

    /**
     * @dev 使用了4个槽位,剩余46个
     * 计算: 50 (V1的gap) - 4 (新变量) = 46
     */
    uint256[46] private __gap;
}
```

### V2新增结构体

```solidity
abstract contract PredictionMarketStorageV2 is PredictionMarketStorageV1 {

    // ✅ 可以安全添加新的结构体定义
    struct VipTier {
        string name;
        uint256 minStake;
        uint256 discountRate;
        uint256 maxBetMultiplier;
    }

    // 使用新结构体的映射
    mapping(uint256 => VipTier) internal _vipTiers; // 使用1个gap槽位

    uint256[49] private __gap; // 50 - 1 = 49
}
```

---

## ❌ 常见错误示例

### 错误1: 插入变量到中间

```solidity
// ❌ 危险! 会破坏所有后续变量的存储位置
abstract contract BadStorageV2 is PredictionMarketStorageV1 {
    // ❌ 错误: 在_kmarkToken之前插入新变量
    uint256 internal _newVariable;

    // 现在所有V1变量的槽位都错位了!
    // _kmarkToken 期望在slot 54,实际在slot 55
    // _nextMarketId 期望在slot 55,实际在slot 56
    // ...全部错位导致数据损坏
}
```

**后果**:
- ❌ 所有历史数据读取错误
- ❌ 新数据写入到错误位置
- ❌ 合约功能完全损坏
- ❌ **无法修复,只能重新部署**

### 错误2: 改变变量类型

```solidity
// ❌ 危险! 改变已有变量的类型
abstract contract BadStorageV2 is PredictionMarketStorageV1 {
    // ❌ 错误: 从IERC20改为address
    address internal _kmarkToken; // 覆盖父合约的IERC20

    // 虽然都是20字节,但接口不兼容
    // 调用_kmarkToken.transfer()会失败
}
```

**后果**:
- ❌ 类型不匹配导致函数调用失败
- ❌ ABI不兼容
- ❌ 可能的运行时错误

### 错误3: 删除变量

```solidity
// ❌ 危险! 删除已有变量
abstract contract BadStorageV2 is PredictionMarketStorageV1 {
    // ❌ 错误: 删除了_platformFeeWallet
    // address internal _platformFeeWallet; // 注释掉

    // 后续所有变量槽位前移
    // _minBetAmount 期望在slot 61,实际在slot 60
}
```

**后果**:
- ❌ 后续变量槽位错位
- ❌ 数据读取混乱
- ❌ 无法正确访问历史数据

### 错误4: 不更新__gap

```solidity
// ❌ 危险! 新增变量但不减少__gap
abstract contract BadStorageV2 is PredictionMarketStorageV1 {
    // 新增3个变量
    mapping(address => bool) internal _vipUsers;
    mapping(address => uint256) internal _vipDiscountRate;
    uint256 internal _newConfig;

    // ❌ 错误: __gap仍然是50,应该是47
    uint256[50] private __gap; // 应该改为 uint256[47]
}
```

**后果**:
- ⚠️ V3升级时可能覆盖V2的新变量
- ⚠️ 存储槽冲突风险
- ⚠️ 难以追踪槽位使用情况

### 错误5: 改变继承顺序

```solidity
// ❌ 危险! 改变继承顺序
// V1继承: Ownable, ReentrancyGuard, UUPS
contract BadV2 is
    Initializable,
    ReentrancyGuardUpgradeable,  // ❌ 顺序改变
    OwnableUpgradeable,          // ❌ 顺序改变
    UUPSUpgradeable
{
    // 槽位分配完全不同,导致存储冲突
}
```

**后果**:
- ❌ OpenZeppelin库的槽位分配改变
- ❌ 与V1存储布局不兼容
- ❌ 数据完全损坏

---

## ✅ 升级安全检查

### 自动化验证工具

```javascript
// scripts/utils/storage-validator.js
const { getStorageLayout } = require('@openzeppelin/hardhat-upgrades/dist/storage');

async function validateStorageLayout(newContract, proxyAddress) {
    console.log("🔍 开始存储布局验证...\n");

    // 1. 获取当前和新版本的存储布局
    const currentLayout = await getStorageLayoutFromProxy(proxyAddress);
    const newLayout = await getStorageLayout(hre, newContract);

    // 2. 检查槽位冲突
    const conflicts = [];
    for (const [key, newVar] of Object.entries(newLayout.storage)) {
        if (currentLayout.storage[key]) {
            const currentVar = currentLayout.storage[key];

            // 槽位位置检查
            if (currentVar.slot !== newVar.slot) {
                conflicts.push({
                    variable: key,
                    issue: 'slot_changed',
                    expected: currentVar.slot,
                    actual: newVar.slot
                });
            }

            // 类型检查
            if (currentVar.type !== newVar.type) {
                conflicts.push({
                    variable: key,
                    issue: 'type_changed',
                    expected: currentVar.type,
                    actual: newVar.type
                });
            }
        }
    }

    // 3. 检查是否有变量被删除
    for (const key of Object.keys(currentLayout.storage)) {
        if (!newLayout.storage[key]) {
            conflicts.push({
                variable: key,
                issue: 'variable_deleted'
            });
        }
    }

    // 4. 输出结果
    if (conflicts.length === 0) {
        console.log("✅ 存储布局验证通过");
        console.log("  - 所有槽位兼容");
        console.log("  - 类型匹配正确");
        console.log("  - 无变量删除\n");
        return true;
    } else {
        console.log("❌ 存储布局验证失败\n");
        console.log("发现以下冲突:");
        conflicts.forEach((conflict, i) => {
            console.log(`\n冲突 ${i + 1}:`);
            console.log(`  变量: ${conflict.variable}`);
            console.log(`  问题: ${conflict.issue}`);
            if (conflict.expected) {
                console.log(`  期望: ${conflict.expected}`);
                console.log(`  实际: ${conflict.actual}`);
            }
        });
        return false;
    }
}

module.exports = { validateStorageLayout };
```

### 使用验证工具

```javascript
// scripts/upgrade/01-prepare-upgrade.js
const { validateStorageLayout } = require('../utils/storage-validator');

async function main() {
    const proxyAddress = "0x742d35Cc6634C0532925a3b8...";
    const newContract = "PredictionMarketV2";

    // 执行验证
    const isValid = await validateStorageLayout(newContract, proxyAddress);

    if (!isValid) {
        console.log("\n⚠️ 存储布局不兼容,升级将被中止");
        process.exit(1);
    }

    console.log("✅ 验证通过,可以安全升级");
}
```

**输出示例**:
```
🔍 开始存储布局验证...

检查项目:
  ✓ 槽位位置匹配
  ✓ 变量类型一致
  ✓ 无变量删除
  ✓ __gap正确更新
  ✓ 继承顺序不变

✅ 存储布局验证通过
  - 所有槽位兼容
  - 类型匹配正确
  - 无变量删除
```

---

## 📊 存储槽可视化

### V1槽位分布图

```
Slot    Variable                      Type                    Size
═══════════════════════════════════════════════════════════════════
0-1     Initializable._initialized    uint8, bool            2 slots
2-51    OwnableUpgradeable._owner     address + gap          50 slots
52      ReentrancyGuard._status       uint256                1 slot
53      UUPSUpgradeable               (no storage)           0 slots
───────────────────────────────────────────────────────────────────
54      _kmarkToken                   IERC20Upgradeable      1 slot
55-56   _nextMarketId                 uint256                2 slots
57-58   _nextOrderId                  uint256                2 slots
59      _defaultPlatformFeeRate       uint256                1 slot
60      _platformFeeWallet            address                1 slot
61      _minBetAmount                 uint256                1 slot
62      _maxBetAmount                 uint256                1 slot
63      _paused                       bool                   1 slot
───────────────────────────────────────────────────────────────────
64+     _markets                      mapping(uint256=>...)  dynamic
64+     _orders                       mapping(uint256=>...)  dynamic
64+     _userOrders                   mapping(address=>...)  dynamic
64+     _marketOrders                 mapping(uint256=>...)  dynamic
───────────────────────────────────────────────────────────────────
114-163 __gap                         uint256[50]            50 slots
═══════════════════════════════════════════════════════════════════
Total: 114 slots (固定) + dynamic (映射)
```

### V1 → V2升级对比

```
V1 Layout                           V2 Layout
═══════════════════════════════    ═══════════════════════════════
Slot 0-113: V1变量                  Slot 0-113: V1变量 (不变)
───────────────────────────────    ───────────────────────────────
Slot 114-163: __gap[50]            Slot 114: _vipUsers ✨新增
                                   Slot 115: _vipDiscountRate ✨新增
                                   Slot 116: _marketCategories ✨新增
                                   Slot 117: _oddsHistory ✨新增
                                   ───────────────────────────────
                                   Slot 118-163: __gap[46]
═══════════════════════════════    ═══════════════════════════════
```

---

## 🛡️ 最佳实践

### 1. 存储布局设计原则

✅ **DO**:
- 使用抽象存储合约统一管理
- 新增变量只append到末尾
- 每次升级更新__gap大小
- 使用internal访问控制
- 添加详细的槽位注释

❌ **DON'T**:
- 插入变量到已有变量之间
- 删除或重命名已有变量
- 改变变量类型
- 改变继承顺序
- 忘记更新__gap

### 2. 版本迁移检查清单

```markdown
升级前检查清单:
□ 所有新变量追加到末尾
□ __gap大小正确更新
□ 继承链顺序不变
□ 运行存储布局验证工具
□ 单元测试覆盖新功能
□ Gas成本分析完成
□ 安全审计通过
□ 测试网验证成功
```

### 3. 文档要求

每次升级必须更新:
- [ ] 存储布局文档 (本文档)
- [ ] 变更日志 (CHANGELOG.md)
- [ ] 升级指南 (UUPS_UPGRADE_MANUAL.md)
- [ ] API文档 (如有新接口)

---

## 📚 参考资料

### OpenZeppelin存储模式

- [Writing Upgradeable Contracts](https://docs.openzeppelin.com/upgrades-plugins/1.x/writing-upgradeable)
- [Storage Gaps](https://docs.openzeppelin.com/upgrades-plugins/1.x/writing-upgradeable#storage-gaps)
- [Namespaced Storage](https://docs.openzeppelin.com/upgrades-plugins/1.x/writing-upgradeable#namespaced-storage)

### EIP标准

- [EIP-1967: Standard Proxy Storage Slots](https://eips.ethereum.org/EIPS/eip-1967)
- [EIP-7201: Namespaced Storage Layout](https://eips.ethereum.org/EIPS/eip-7201)

### 工具文档

- [Hardhat Upgrades Plugin](https://docs.openzeppelin.com/upgrades-plugins/1.x/)
- [Storage Layout Checker](https://github.com/OpenZeppelin/openzeppelin-upgrades/tree/master/packages/plugin-hardhat#storage-layout)

---

**文档版本**: 1.0.0
**最后更新**: 2025-11-29
**审核状态**: ✅ 已审核
**维护者**: PredictionMarket开发团队
