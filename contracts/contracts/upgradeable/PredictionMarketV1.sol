// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "./storage/PredictionMarketStorageV1.sol";

/**
 * @title PredictionMarketV1
 * @dev UUPS可升级预测市场合约 V1
 *
 * 核心特性:
 * - ✅ 可升级架构 (UUPS代理模式)
 * - ✅ 赔率锁定机制
 * - ✅ 重入攻击防护
 * - ✅ 批量操作支持
 * - ✅ 平台费用管理
 * - ✅ 紧急暂停机制
 *
 * 升级说明:
 * - 合约地址永久不变
 * - 历史数据完全保留
 * - 只有owner可升级
 * - 升级前必须通过存储布局验证
 *
 * @custom:security-contact security@predictionmarket.com
 */
contract PredictionMarketV1 is
    Initializable,
    OwnableUpgradeable,
    ReentrancyGuardUpgradeable,
    UUPSUpgradeable,
    PredictionMarketStorageV1
{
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
    event ContractUpgraded(address indexed newImplementation, string version);

    // ============ 修饰符 ============

    modifier whenNotPaused() {
        require(!_paused, "PredictionMarket: contract is paused");
        _;
    }

    // ============ 构造函数 (禁用) ============

    /**
     * @dev 构造函数禁用初始化
     * ⚠️ 这是UUPS模式的安全要求,防止实现合约被初始化
     */
    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    // ============ 初始化函数 (替代构造函数) ============

    /**
     * @dev 初始化合约 (仅调用一次)
     * @param kmarkToken_ KMARK代币合约地址
     * @param platformFeeWallet_ 平台费用接收钱包
     */
    function initialize(
        address kmarkToken_,
        address platformFeeWallet_
    ) public initializer {
        require(kmarkToken_ != address(0), "PredictionMarket: zero token address");
        require(platformFeeWallet_ != address(0), "PredictionMarket: zero fee wallet");

        // 初始化继承合约
        __Ownable_init(msg.sender);
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();

        // 初始化业务状态变量
        _kmarkToken = IERC20(kmarkToken_);
        _platformFeeWallet = platformFeeWallet_;
        _defaultPlatformFeeRate = 250; // 2.5%
        _minBetAmount = 1 * 10**18; // 1 KMARK
        _maxBetAmount = 1_000_000 * 10**18; // 100万 KMARK
        _nextMarketId = 1;
        _nextOrderId = 1;
        _paused = false;
    }

    // ============ 升级授权 ============

    /**
     * @dev 授权升级 (仅owner可调用)
     * @param newImplementation 新实现合约地址
     *
     * ⚠️ 升级前必须:
     * 1. 通过存储布局验证
     * 2. 完成安全审计
     * 3. 在测试网验证
     */
    function _authorizeUpgrade(address newImplementation)
        internal
        override
        onlyOwner
    {
        emit ContractUpgraded(newImplementation, version());
    }

    // ============ 公共访问器 (替代public变量) ============

    function kmarkToken() external view returns (address) {
        return address(_kmarkToken);
    }

    function nextMarketId() external view returns (uint256) {
        return _nextMarketId;
    }

    function nextOrderId() external view returns (uint256) {
        return _nextOrderId;
    }

    function defaultPlatformFeeRate() external view returns (uint256) {
        return _defaultPlatformFeeRate;
    }

    function platformFeeWallet() external view returns (address) {
        return _platformFeeWallet;
    }

    function minBetAmount() external view returns (uint256) {
        return _minBetAmount;
    }

    function maxBetAmount() external view returns (uint256) {
        return _maxBetAmount;
    }

    function paused() external view returns (bool) {
        return _paused;
    }

    function markets(uint256 marketId) external view returns (Market memory) {
        return _markets[marketId];
    }

    function orders(uint256 orderId) external view returns (Order memory) {
        return _orders[orderId];
    }

    function userOrders(address user) external view returns (uint256[] memory) {
        return _userOrders[user];
    }

    function marketOrders(uint256 marketId) external view returns (uint256[] memory) {
        return _marketOrders[marketId];
    }

    // ============ 市场管理功能 ============

    /**
     * @dev 创建新市场 (仅管理员)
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
        require(endTime > startTime, "PredictionMarket: invalid end time");

        marketId = _nextMarketId++;

        Market storage market = _markets[marketId];
        market.id = marketId;
        market.title = title;
        market.description = description;
        market.optionA = optionA;
        market.optionB = optionB;
        market.startTime = startTime;
        market.endTime = endTime;
        market.status = MarketStatus.Pending;
        market.platformFeeRate = _defaultPlatformFeeRate;
        market.createdAt = block.timestamp;

        emit MarketCreated(marketId, title, optionA, optionB, startTime, endTime);
    }

    /**
     * @dev 更新市场状态 (仅管理员)
     */
    function updateMarketStatus(uint256 marketId, MarketStatus newStatus)
        external
        onlyOwner
    {
        Market storage market = _markets[marketId];
        require(market.id != 0, "PredictionMarket: market not found");

        MarketStatus oldStatus = market.status;
        require(oldStatus != newStatus, "PredictionMarket: same status");

        // 状态转换验证
        if (newStatus == MarketStatus.Active) {
            require(
                oldStatus == MarketStatus.Pending,
                "PredictionMarket: can only activate pending market"
            );
        }

        market.status = newStatus;
        emit MarketStatusUpdated(marketId, oldStatus, newStatus);
    }

    /**
     * @dev 取消市场 (仅管理员)
     */
    function cancelMarket(uint256 marketId) external onlyOwner {
        Market storage market = _markets[marketId];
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
     */
    function placeBet(
        uint256 marketId,
        uint256 amount,
        uint8 option,
        uint256 currentOdds,
        uint256 maxSlippage
    ) public nonReentrant whenNotPaused returns (uint256 orderId) {
        // 基础验证
        Market storage market = _markets[marketId];
        require(market.id != 0, "PredictionMarket: market not found");
        require(market.status == MarketStatus.Active, "PredictionMarket: market not active");
        require(block.timestamp < market.endTime, "PredictionMarket: market ended");

        // 参数验证
        require(option == 0 || option == 1, "PredictionMarket: invalid option");
        require(
            amount >= _minBetAmount && amount <= _maxBetAmount,
            "PredictionMarket: invalid bet amount"
        );
        require(
            currentOdds >= MIN_ODDS && currentOdds <= MAX_ODDS,
            "PredictionMarket: invalid odds"
        );
        require(maxSlippage <= 100, "PredictionMarket: invalid slippage");

        // 转账KMARK到合约
        require(
            _kmarkToken.transferFrom(msg.sender, address(this), amount),
            "PredictionMarket: transfer failed"
        );

        // 计算潜在赔付和平台费用
        uint256 grossPayout = (amount * currentOdds) / 100;
        uint256 platformFee = (grossPayout * market.platformFeeRate) / 10000;
        uint256 netPayout = grossPayout - platformFee;

        // 创建订单
        orderId = _nextOrderId++;

        Order storage order = _orders[orderId];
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
        _userOrders[msg.sender].push(orderId);
        _marketOrders[marketId].push(orderId);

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
     */
    function settleMarket(uint256 marketId, SettlementResult result)
        external
        onlyOwner
    {
        Market storage market = _markets[marketId];
        require(market.id != 0, "PredictionMarket: market not found");
        require(
            market.status == MarketStatus.Active,
            "PredictionMarket: market not active"
        );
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
     */
    function _settleMarketOrders(uint256 marketId, SettlementResult result)
        internal
    {
        uint256[] storage orderIds = _marketOrders[marketId];
        Market storage market = _markets[marketId];

        for (uint256 i = 0; i < orderIds.length; i++) {
            Order storage order = _orders[orderIds[i]];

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
     */
    function claimReward(uint256 orderId) external nonReentrant {
        Order storage order = _orders[orderId];
        require(order.id != 0, "PredictionMarket: order not found");
        require(order.user == msg.sender, "PredictionMarket: not order owner");
        require(order.settled, "PredictionMarket: order not settled");
        require(!order.claimed, "PredictionMarket: already claimed");
        require(order.actualPayout > 0, "PredictionMarket: no payout");

        order.claimed = true;

        // 转账奖励
        require(
            _kmarkToken.transfer(msg.sender, order.actualPayout),
            "PredictionMarket: transfer failed"
        );

        emit RewardClaimed(orderId, msg.sender, order.actualPayout);
    }

    /**
     * @dev 批量领取奖励
     */
    function claimBatchRewards(uint256[] calldata orderIds) external nonReentrant {
        require(orderIds.length > 0, "PredictionMarket: empty array");
        require(
            orderIds.length <= 50,
            "PredictionMarket: too many orders"
        );

        uint256 totalPayout = 0;

        for (uint256 i = 0; i < orderIds.length; i++) {
            Order storage order = _orders[orderIds[i]];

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
                _kmarkToken.transfer(msg.sender, totalPayout),
                "PredictionMarket: transfer failed"
            );
        }
    }

    // ============ 查询功能 ============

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
        Market storage market = _markets[marketId];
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
        uint256[] memory allUserOrders = _userOrders[user];
        uint256 count = 0;

        // 计数
        for (uint256 i = 0; i < allUserOrders.length; i++) {
            if (_orders[allUserOrders[i]].marketId == marketId) {
                count++;
            }
        }

        // 填充结果
        uint256[] memory result = new uint256[](count);
        uint256 index = 0;

        for (uint256 i = 0; i < allUserOrders.length; i++) {
            if (_orders[allUserOrders[i]].marketId == marketId) {
                result[index++] = allUserOrders[i];
            }
        }

        return result;
    }

    // ============ 管理功能 ============

    /**
     * @dev 提取平台费用 (仅管理员)
     */
    function withdrawPlatformFee(uint256 marketId) external onlyOwner {
        Market storage market = _markets[marketId];
        require(
            market.status == MarketStatus.Settled,
            "PredictionMarket: market not settled"
        );

        uint256 fee = market.platformFeeCollected;
        require(fee > 0, "PredictionMarket: no fee to withdraw");

        market.platformFeeCollected = 0;

        require(
            _kmarkToken.transfer(_platformFeeWallet, fee),
            "PredictionMarket: transfer failed"
        );

        emit PlatformFeeWithdrawn(marketId, fee);
    }

    /**
     * @dev 设置默认平台费率 (仅管理员)
     */
    function setDefaultPlatformFeeRate(uint256 feeRate) external onlyOwner {
        require(feeRate <= MAX_FEE_RATE, "PredictionMarket: fee rate too high");

        _defaultPlatformFeeRate = feeRate;
        emit PlatformFeeRateUpdated(feeRate);
    }

    /**
     * @dev 设置平台费用钱包 (仅管理员)
     */
    function setPlatformFeeWallet(address newWallet) external onlyOwner {
        require(newWallet != address(0), "PredictionMarket: zero address");

        _platformFeeWallet = newWallet;
        emit PlatformFeeWalletUpdated(newWallet);
    }

    /**
     * @dev 设置投注金额限制 (仅管理员)
     */
    function setBetLimits(uint256 minAmount, uint256 maxAmount) external onlyOwner {
        require(minAmount > 0, "PredictionMarket: min amount zero");
        require(maxAmount > minAmount, "PredictionMarket: invalid max amount");

        _minBetAmount = minAmount;
        _maxBetAmount = maxAmount;
        emit BetLimitsUpdated(minAmount, maxAmount);
    }

    /**
     * @dev 暂停/恢复合约 (仅管理员)
     */
    function setPaused(bool paused_) external onlyOwner {
        require(_paused != paused_, "PredictionMarket: already in desired state");

        _paused = paused_;
        emit PausedStatusChanged(paused_);
    }

    /**
     * @dev 紧急提取代币 (仅管理员,仅当合约暂停时)
     */
    function emergencyWithdraw(address token, uint256 amount)
        external
        onlyOwner
    {
        require(_paused, "PredictionMarket: contract not paused");
        require(token != address(0), "PredictionMarket: zero token address");
        require(amount > 0, "PredictionMarket: zero amount");

        require(
            IERC20(token).transfer(msg.sender, amount),
            "PredictionMarket: transfer failed"
        );

        emit EmergencyWithdrawal(token, amount);
    }

    // ============ 版本管理 ============

    /**
     * @dev 获取合约版本
     * @return 合约版本号
     *
     * ⚠️ 标记为virtual,允许V2覆盖
     */
    function version() public pure virtual returns (string memory) {
        return "1.0.0";
    }
}
