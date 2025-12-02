// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./PredictionMarketV1.sol";
import "./storage/PredictionMarketStorageV2.sol";

/**
 * @title PredictionMarketV2
 * @dev V2升级示例 - 添加VIP用户功能
 *
 * ✅ 升级特性:
 * - 继承V1所有功能
 * - 添加VIP用户系统
 * - VIP用户享受平台费折扣
 * - 市场分类管理
 * - 赔率历史追踪
 *
 * ✅ 数据兼容性:
 * - 所有V1数据完整保留
 * - 代理地址不变
 * - 用户授权不变
 * - 历史订单可查询
 *
 * @custom:security-contact security@predictionmarket.com
 */
contract PredictionMarketV2 is PredictionMarketV1, PredictionMarketStorageV2 {

    // ============ V2新增事件 ============

    event VipStatusUpdated(
        address indexed user,
        bool status,
        uint256 discountRate
    );

    event VipBetPlaced(
        uint256 indexed orderId,
        address indexed user,
        uint256 discountAmount
    );

    event MarketCategorySet(
        uint256 indexed marketId,
        string category
    );

    event OddsRecorded(
        uint256 indexed marketId,
        uint256 odds,
        uint256 timestamp
    );

    // ============ V2新增功能 - VIP管理 ============

    /**
     * @dev 设置VIP用户
     * @param user 用户地址
     * @param status VIP状态
     * @param discountRate 折扣率 (基点, 500 = 5%)
     *
     * ⚠️ 折扣率限制: 最大10% (1000基点)
     */
    function setVipUser(
        address user,
        bool status,
        uint256 discountRate
    ) external onlyOwner {
        require(user != address(0), "PredictionMarket: zero address");
        require(discountRate <= 1000, "PredictionMarket: discount too high"); // 最大10%

        _vipUsers[user] = status;
        _vipDiscountRate[user] = discountRate;

        emit VipStatusUpdated(user, status, discountRate);
    }

    /**
     * @dev 批量设置VIP用户
     * @param users 用户地址数组
     * @param statuses VIP状态数组
     * @param discountRates 折扣率数组
     */
    function setVipUsersBatch(
        address[] calldata users,
        bool[] calldata statuses,
        uint256[] calldata discountRates
    ) external onlyOwner {
        require(
            users.length == statuses.length && users.length == discountRates.length,
            "PredictionMarket: arrays length mismatch"
        );
        require(users.length <= 50, "PredictionMarket: too many users");

        for (uint256 i = 0; i < users.length; i++) {
            require(users[i] != address(0), "PredictionMarket: zero address");
            require(discountRates[i] <= 1000, "PredictionMarket: discount too high");

            _vipUsers[users[i]] = statuses[i];
            _vipDiscountRate[users[i]] = discountRates[i];

            emit VipStatusUpdated(users[i], statuses[i], discountRates[i]);
        }
    }

    /**
     * @dev 获取VIP状态
     * @param user 用户地址
     * @return isVip VIP状态
     * @return discountRate 折扣率
     */
    function getVipStatus(address user)
        external
        view
        returns (bool isVip, uint256 discountRate)
    {
        return (_vipUsers[user], _vipDiscountRate[user]);
    }

    // ============ V2新增功能 - 市场分类 ============

    /**
     * @dev 设置市场分类
     * @param marketId 市场ID
     * @param category 分类名称 (例如: "体育", "娱乐", "加密货币")
     */
    function setMarketCategory(uint256 marketId, string calldata category)
        external
        onlyOwner
    {
        require(_markets[marketId].id != 0, "PredictionMarket: market not found");
        require(bytes(category).length > 0, "PredictionMarket: empty category");

        _marketCategories[marketId] = category;
        emit MarketCategorySet(marketId, category);
    }

    /**
     * @dev 获取市场分类
     * @param marketId 市场ID
     * @return category 分类名称
     */
    function getMarketCategory(uint256 marketId)
        external
        view
        returns (string memory category)
    {
        return _marketCategories[marketId];
    }

    // ============ V2新增功能 - 赔率历史 ============

    /**
     * @dev 记录赔率历史 (由前端或预言机调用)
     * @param marketId 市场ID
     * @param odds 赔率值
     */
    function recordOdds(uint256 marketId, uint256 odds)
        external
        onlyOwner
    {
        require(_markets[marketId].id != 0, "PredictionMarket: market not found");
        require(odds >= MIN_ODDS && odds <= MAX_ODDS, "PredictionMarket: invalid odds");

        _oddsHistory[marketId].push(odds);
        emit OddsRecorded(marketId, odds, block.timestamp);
    }

    /**
     * @dev 获取赔率历史
     * @param marketId 市场ID
     * @return oddsHistory 赔率历史数组
     */
    function getOddsHistory(uint256 marketId)
        external
        view
        returns (uint256[] memory oddsHistory)
    {
        return _oddsHistory[marketId];
    }

    // ============ V2改进功能 - 带VIP折扣的投注 ============

    /**
     * @dev 覆盖V1的placeBet函数,添加VIP折扣逻辑
     *
     * ✅ 向后兼容: 保持函数签名不变
     * ✅ VIP优惠: VIP用户享受平台费折扣,折扣部分增加到赔付
     */
    function placeBet(
        uint256 marketId,
        uint256 amount,
        uint8 option,
        uint256 currentOdds,
        uint256 maxSlippage
    ) public override nonReentrant whenNotPaused returns (uint256 orderId) {
        // 调用父合约逻辑 (完整的投注流程)
        orderId = super.placeBet(marketId, amount, option, currentOdds, maxSlippage);

        // VIP用户额外逻辑
        if (_vipUsers[msg.sender]) {
            Order storage order = _orders[orderId];
            uint256 discountAmount = (order.platformFee * _vipDiscountRate[msg.sender]) / 10000;

            // 将折扣金额增加到潜在赔付
            // 注意: 平台费仍然按原金额收取,折扣从平台利润中扣除
            order.potentialPayout += discountAmount;

            emit VipBetPlaced(orderId, msg.sender, discountAmount);
        }

        return orderId;
    }

    // ============ V2改进功能 - 增强市场创建 ============

    /**
     * @dev 创建市场(带分类)
     * @param title 市场标题
     * @param description 市场描述
     * @param optionA 选项A名称
     * @param optionB 选项B名称
     * @param startTime 开始时间
     * @param endTime 结束时间
     * @param category 市场分类
     * @return marketId 市场ID
     */
    function createMarketWithCategory(
        string memory title,
        string memory description,
        string memory optionA,
        string memory optionB,
        uint256 startTime,
        uint256 endTime,
        string memory category
    ) external onlyOwner whenNotPaused returns (uint256 marketId) {
        // 调用V1的createMarket
        marketId = this.createMarket(
            title,
            description,
            optionA,
            optionB,
            startTime,
            endTime
        );

        // 设置分类
        if (bytes(category).length > 0) {
            _marketCategories[marketId] = category;
            emit MarketCategorySet(marketId, category);
        }
    }

    // ============ V2版本管理 ============

    /**
     * @dev 覆盖version函数,返回V2版本号
     * @return 合约版本号 "2.0.0"
     */
    function version() public pure override returns (string memory) {
        return "2.0.0";
    }
}
