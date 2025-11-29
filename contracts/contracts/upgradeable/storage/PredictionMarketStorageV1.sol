// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/token/ERC20/IERC20Upgradeable.sol";

/**
 * @title PredictionMarketStorageV1
 * @dev V1存储布局抽象合约
 *
 * ⚠️ 严格规则:
 * 1. 升级时禁止修改此文件中的任何内容
 * 2. 新增变量只能通过V2继承并追加
 * 3. 禁止删除/重排/改类型
 * 4. 严格保持继承顺序
 *
 * 存储槽分配:
 * - Slot 0-53:   OpenZeppelin预留 (Initializable, Ownable, ReentrancyGuard, UUPS)
 * - Slot 54-63:  业务状态变量
 * - Slot 64+:    动态映射
 * - Slot 114-163: __gap预留扩展空间 (50个槽位)
 */
abstract contract PredictionMarketStorageV1 {

    // ============================================
    // 槽位 0-53: OpenZeppelin继承链自动占用
    // ============================================
    // - Initializable:           slots 0-1
    // - OwnableUpgradeable:      slots 2-51
    // - ReentrancyGuardUpgradeable: slot 52
    // - UUPSUpgradeable:         slot 53

    // ============================================
    // 槽位 54-63: 业务状态变量
    // ============================================

    /// @custom:storage-location erc7201:prediction.market.storage.v1

    // Slot 54: KMARK代币合约
    IERC20Upgradeable internal _kmarkToken;

    // Slot 55-56: 下一个市场ID
    uint256 internal _nextMarketId;

    // Slot 57-58: 下一个订单ID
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
    // 槽位 64+: 动态数据结构 (映射)
    // ============================================

    /// @dev 市场数据: marketId => Market
    mapping(uint256 => Market) internal _markets;

    /// @dev 订单数据: orderId => Order
    mapping(uint256 => Order) internal _orders;

    /// @dev 用户订单索引: user => orderIds[]
    mapping(address => uint256[]) internal _userOrders;

    /// @dev 市场订单索引: marketId => orderIds[]
    mapping(uint256 => uint256[]) internal _marketOrders;

    // ============================================
    // 枚举定义 (不占用存储槽)
    // ============================================

    /// @dev 市场状态枚举
    enum MarketStatus {
        Pending,    // 0 - 待开始
        Active,     // 1 - 进行中
        Settled,    // 2 - 已结算
        Cancelled   // 3 - 已取消
    }

    /// @dev 结算结果枚举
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

    /// @dev 订单数据结构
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
    // 预留扩展空间 (槽位 114-163, 共50个槽位)
    // ============================================

    /**
     * @dev 预留50个存储槽位用于未来升级
     *
     * ⚠️ 升级规则:
     * 1. V2新增N个变量后,必须将__gap改为 uint256[50-N]
     * 2. 示例: 新增3个变量 → uint256[47] private __gap;
     * 3. 禁止删除__gap或改变其位置
     */
    uint256[50] private __gap;
}
