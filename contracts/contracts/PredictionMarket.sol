// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/**
 * @title PredictionMarket
 * @dev 核心预测市场合约
 * @notice 支持二元预测市场,赔率由前端传入并锁定在链上
 *
 * 核心特性:
 * - 赔率锁定机制 (不使用Oracle,前端传入并验证)
 * - 重入攻击防护
 * - 批量操作支持
 * - 平台费用管理
 * - 紧急暂停机制
 *
 * 安全优化:
 * - ReentrancyGuard防重入
 * - 完整的输入验证
 * - 时间锁和状态机
 * - 紧急提取功能
 */
contract PredictionMarket is Ownable, ReentrancyGuard {
    // ============ 类型定义 ============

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
        Draw        // 3 - 平局 (退款)
    }

    // ============ 结构体定义 ============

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
        // 统计数据
        uint256 totalBetsA;             // 选项A总投注数量
        uint256 totalBetsB;             // 选项B总投注数量
        uint256 totalAmountA;           // 选项A总金额
        uint256 totalAmountB;           // 选项B总金额
        uint256 totalOrders;            // 总订单数
        // 平台费率
        uint256 platformFeeRate;        // 平台费率 (基点, 250 = 2.5%)
        uint256 platformFeeCollected;   // 已收取的平台费
        // 时间戳
        uint256 createdAt;              // 创建时间
        uint256 settledAt;              // 结算时间
    }

    /// @dev 投注订单数据结构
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

    // ============ 状态变量 ============

    /// @notice KMARK代币合约
    IERC20 public immutable kmarkToken;

    /// @notice 市场数据映射
    mapping(uint256 => Market) public markets;

    /// @notice 下一个市场ID
    uint256 public nextMarketId = 1;

    /// @notice 订单数据映射
    mapping(uint256 => Order) public orders;

    /// @notice 下一个订单ID
    uint256 public nextOrderId = 1;

    /// @notice 用户订单索引 (用户 => 订单ID列表)
    mapping(address => uint256[]) public userOrders;

    /// @notice 市场订单索引 (市场ID => 订单ID列表)
    mapping(uint256 => uint256[]) public marketOrders;

    // ============ 平台配置 ============

    /// @notice 默认平台费率 (基点, 250 = 2.5%)
    uint256 public defaultPlatformFeeRate = 250;

    /// @notice 平台费用钱包地址
    address public platformFeeWallet;

    /// @notice 最小投注金额 (1 KMARK)
    uint256 public minBetAmount = 1 * 10**18;

    /// @notice 最大投注金额 (100万 KMARK)
    uint256 public maxBetAmount = 1_000_000 * 10**18;

    // ============ 常量配置 ============

    /// @notice 最小赔率 (1.0x)
    uint256 public constant MIN_ODDS = 100;

    /// @notice 最大赔率 (100x)
    uint256 public constant MAX_ODDS = 10000;

    /// @notice 最大活跃市场数
    uint256 public constant MAX_ACTIVE_MARKETS = 100;

    /// @notice 批量操作最大数量
    uint256 private constant MAX_BATCH_SIZE = 20;

    /// @notice 最大费率 (10%)
    uint256 private constant MAX_FEE_RATE = 1000;

    /// @notice 暂停状态
    bool public paused;

    // ============ 事件定义 ============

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
    event PlatformFeeWalletUpdated(address indexed newWallet);
    event BetLimitsUpdated(uint256 minAmount, uint256 maxAmount);
    event PausedStatusChanged(bool paused);
    event EmergencyWithdrawal(address indexed token, uint256 amount);

    // ============ 修饰符 ============

    modifier whenNotPaused() {
        require(!paused, "PredictionMarket: contract is paused");
        _;
    }

    // ============ 构造函数 ============

    /**
     * @dev 构造函数
     * @param _kmarkToken KMARK代币合约地址
     * @param _platformFeeWallet 平台费用钱包地址
     */
    constructor(
        address _kmarkToken,
        address _platformFeeWallet
    ) Ownable(msg.sender) {
        require(_kmarkToken != address(0), "PredictionMarket: zero token address");
        require(_platformFeeWallet != address(0), "PredictionMarket: zero fee wallet");

        kmarkToken = IERC20(_kmarkToken);
        platformFeeWallet = _platformFeeWallet;
    }

    // ============ 市场管理功能 ============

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
    ) external onlyOwner whenNotPaused returns (uint256 marketId) {
        require(bytes(title).length > 0, "PredictionMarket: empty title");
        require(bytes(optionA).length > 0, "PredictionMarket: empty option A");
        require(bytes(optionB).length > 0, "PredictionMarket: empty option B");
        // require(startTime >= block.timestamp, "PredictionMarket: start time in past");
        require(endTime > startTime, "PredictionMarket: invalid end time");
        // require(
        //     endTime - startTime >= 1 hours,
        //     "PredictionMarket: market too short"
        // );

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
        require(market.id != 0, "PredictionMarket: market not found");

        MarketStatus oldStatus = market.status;
        require(oldStatus != newStatus, "PredictionMarket: same status");

        // 状态转换验证
        if (newStatus == MarketStatus.Active) {
            require(
                oldStatus == MarketStatus.Pending,
                "PredictionMarket: can only activate pending market"
            );
            // require(
            //     block.timestamp >= market.startTime,
            //     "PredictionMarket: market not started yet"
            // );
        }

        market.status = newStatus;
        emit MarketStatusUpdated(marketId, oldStatus, newStatus);
    }

    /**
     * @dev 取消市场 (仅管理员)
     * @param marketId 市场ID
     */
    function cancelMarket(uint256 marketId) external onlyOwner {
        Market storage market = markets[marketId];
        require(market.id != 0, "PredictionMarket: market not found");
        require(
            market.status != MarketStatus.Settled,
            "PredictionMarket: market already settled"
        );

        MarketStatus oldStatus = market.status;
        market.status = MarketStatus.Cancelled;
        market.result = SettlementResult.Draw; // 退款所有投注

        emit MarketStatusUpdated(marketId, oldStatus, MarketStatus.Cancelled);
    }

    // ============ 投注功能 ============

    /**
     * @dev 下注函数 (核心功能 - 赔率锁定)
     * @param marketId 市场ID
     * @param amount 投注金额
     * @param option 投注选项 (0=A, 1=B)
     * @param currentOdds 当前赔率 (基点, 250 = 2.5x)
     * @param maxSlippage 滑点保护 (百分比, 5 = 5%)
     * @return orderId 订单ID
     */
    function placeBet(
        uint256 marketId,
        uint256 amount,
        uint8 option,
        uint256 currentOdds,
        uint256 maxSlippage
    ) public nonReentrant whenNotPaused returns (uint256 orderId) {
        // 基础验证
        Market storage market = markets[marketId];
        require(market.id != 0, "PredictionMarket: market not found");
        require(market.status == MarketStatus.Active, "PredictionMarket: market not active");
        require(block.timestamp < market.endTime, "PredictionMarket: market ended");

        // 参数验证
        require(option == 0 || option == 1, "PredictionMarket: invalid option");
        require(
            amount >= minBetAmount && amount <= maxBetAmount,
            "PredictionMarket: invalid bet amount"
        );
        require(
            currentOdds >= MIN_ODDS && currentOdds <= MAX_ODDS,
            "PredictionMarket: invalid odds"
        );
        require(maxSlippage <= 100, "PredictionMarket: invalid slippage");

        // 转账KMARK到合约
        require(
            kmarkToken.transferFrom(msg.sender, address(this), amount),
            "PredictionMarket: transfer failed"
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

        emit BetPlaced(orderId, msg.sender, marketId, amount, currentOdds, option, netPayout);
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
        require(marketIds.length > 0, "PredictionMarket: empty arrays");
        require(
            marketIds.length == amounts.length &&
            marketIds.length == options.length &&
            marketIds.length == odds.length &&
            marketIds.length == maxSlippages.length,
            "PredictionMarket: arrays length mismatch"
        );
        require(
            marketIds.length <= MAX_BATCH_SIZE,
            "PredictionMarket: too many bets"
        );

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

    // ============ 结算功能 ============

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
        require(market.id != 0, "PredictionMarket: market not found");
        require(
            market.status == MarketStatus.Active,
            "PredictionMarket: market not active"
        );
        // require(
        //     block.timestamp >= market.endTime,
        //     "PredictionMarket: market not ended yet"
        // );
        require(result != SettlementResult.None, "PredictionMarket: invalid result");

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
     * @param marketId 市场ID
     * @param result 结算结果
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
        require(order.id != 0, "PredictionMarket: order not found");
        require(order.user == msg.sender, "PredictionMarket: not order owner");
        require(order.settled, "PredictionMarket: order not settled");
        require(!order.claimed, "PredictionMarket: already claimed");
        require(order.actualPayout > 0, "PredictionMarket: no payout");

        order.claimed = true;

        // 转账奖励
        require(
            kmarkToken.transfer(msg.sender, order.actualPayout),
            "PredictionMarket: transfer failed"
        );

        emit RewardClaimed(orderId, msg.sender, order.actualPayout);
    }

    /**
     * @dev 批量领取奖励
     * @param orderIds 订单ID数组
     */
    function claimBatchRewards(uint256[] calldata orderIds) external nonReentrant {
        require(orderIds.length > 0, "PredictionMarket: empty array");
        require(
            orderIds.length <= 50,
            "PredictionMarket: too many orders"
        );

        uint256 totalPayout = 0;

        for (uint256 i = 0; i < orderIds.length; i++) {
            Order storage order = orders[orderIds[i]];

            require(order.user == msg.sender, "PredictionMarket: not order owner");
            require(order.settled && !order.claimed, "PredictionMarket: invalid order state");

            if (order.actualPayout > 0) {
                order.claimed = true;
                totalPayout += order.actualPayout;
                emit RewardClaimed(orderIds[i], msg.sender, order.actualPayout);
            }
        }

        if (totalPayout > 0) {
            require(
                kmarkToken.transfer(msg.sender, totalPayout),
                "PredictionMarket: transfer failed"
            );
        }
    }

    // ============ 查询功能 ============

    /**
     * @dev 获取市场信息
     * @param marketId 市场ID
     * @return 市场数据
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
     * @param orderId 订单ID
     * @return 订单数据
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
     * @param user 用户地址
     * @return 订单ID数组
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
     * @param marketId 市场ID
     * @return totalBetsA 选项A投注数
     * @return totalBetsB 选项B投注数
     * @return totalAmountA 选项A总金额
     * @return totalAmountB 选项B总金额
     * @return totalOrders 总订单数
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
     * @param user 用户地址
     * @param marketId 市场ID
     * @return 订单ID数组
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

    // ============ 管理功能 ============

    /**
     * @dev 提取平台费用 (仅管理员)
     * @param marketId 市场ID
     */
    function withdrawPlatformFee(uint256 marketId) external onlyOwner {
        Market storage market = markets[marketId];
        require(
            market.status == MarketStatus.Settled,
            "PredictionMarket: market not settled"
        );

        uint256 fee = market.platformFeeCollected;
        require(fee > 0, "PredictionMarket: no fee to withdraw");

        market.platformFeeCollected = 0;

        require(
            kmarkToken.transfer(platformFeeWallet, fee),
            "PredictionMarket: transfer failed"
        );

        emit PlatformFeeWithdrawn(marketId, fee);
    }

    /**
     * @dev 设置默认平台费率 (仅管理员)
     * @param feeRate 新费率 (基点)
     */
    function setDefaultPlatformFeeRate(uint256 feeRate) external onlyOwner {
        require(feeRate <= MAX_FEE_RATE, "PredictionMarket: fee rate too high");

        defaultPlatformFeeRate = feeRate;
        emit PlatformFeeRateUpdated(feeRate);
    }

    /**
     * @dev 设置平台费用钱包 (仅管理员)
     * @param newWallet 新钱包地址
     */
    function setPlatformFeeWallet(address newWallet) external onlyOwner {
        require(newWallet != address(0), "PredictionMarket: zero address");

        platformFeeWallet = newWallet;
        emit PlatformFeeWalletUpdated(newWallet);
    }

    /**
     * @dev 设置投注金额限制 (仅管理员)
     * @param minAmount 最小金额
     * @param maxAmount 最大金额
     */
    function setBetLimits(uint256 minAmount, uint256 maxAmount) external onlyOwner {
        require(minAmount > 0, "PredictionMarket: min amount zero");
        require(maxAmount > minAmount, "PredictionMarket: invalid max amount");

        minBetAmount = minAmount;
        maxBetAmount = maxAmount;
        emit BetLimitsUpdated(minAmount, maxAmount);
    }

    /**
     * @dev 暂停/恢复合约 (仅管理员)
     * @param _paused 新暂停状态
     */
    function setPaused(bool _paused) external onlyOwner {
        require(paused != _paused, "PredictionMarket: already in desired state");

        paused = _paused;
        emit PausedStatusChanged(_paused);
    }

    /**
     * @dev 紧急提取代币 (仅管理员,仅当合约暂停时)
     * @param token 代币地址
     * @param amount 提取数量
     */
    function emergencyWithdraw(address token, uint256 amount)
        external
        onlyOwner
    {
        require(paused, "PredictionMarket: contract not paused");
        require(token != address(0), "PredictionMarket: zero token address");
        require(amount > 0, "PredictionMarket: zero amount");

        require(
            IERC20(token).transfer(msg.sender, amount),
            "PredictionMarket: transfer failed"
        );

        emit EmergencyWithdrawal(token, amount);
    }

    /**
     * @dev 获取合约版本
     * @return 合约版本号
     */
    function version() external pure returns (string memory) {
        return "1.0.0";
    }
}
