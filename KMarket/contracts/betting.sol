// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title PredictionMarket - 核心投注与结算逻辑 (精简版)
 * @notice 完整代码见 apps/contracts/contracts/PredictionMarket.sol
 */

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract PredictionMarket is Ownable, ReentrancyGuard {
    
    // ============ 类型定义 ============
    
    enum MarketStatus { Pending, Active, Settled, Cancelled }
    enum SettlementResult { None, OptionA, OptionB, Draw }

    struct Order {
        uint256 id;
        address user;
        uint256 marketId;
        uint256 amount;           // 投注金额
        uint256 odds;             // 锁定赔率 (×100, e.g. 185 = 1.85x)
        uint8 option;             // 0=主队, 1=客队
        uint256 potentialPayout;  // 潜在收益
        bool settled;
        bool claimed;
    }

    // ============ 核心状态变量 ============
    
    IERC20 public immutable kmarkToken;
    mapping(uint256 => Order) public orders;
    uint256 public nextOrderId = 1;

    // ============ 核心事件 ============
    
    event BetPlaced(
        uint256 indexed orderId,
        address indexed user,
        uint256 indexed marketId,
        uint256 amount,
        uint256 odds,
        uint8 option,
        uint256 potentialPayout
    );

    event RewardClaimed(
        uint256 indexed orderId,
        address indexed user,
        uint256 amount
    );

    // ============ 核心功能：下注 ============
    
    /**
     * @dev 用户下注 - 锁定当前赔率
     * @param marketId 市场ID
     * @param amount 投注金额 (KMARK)
     * @param option 投注选项 (0=主队, 1=客队)
     * @param currentOdds 前端传入的当前赔率 (×100)
     * @param maxSlippage 滑点保护 (百分比)
     */
    function placeBet(
        uint256 marketId,
        uint256 amount,
        uint8 option,
        uint256 currentOdds,
        uint256 maxSlippage
    ) public nonReentrant whenNotPaused returns (uint256 orderId) {
        
        // 1. 基础校验
        require(option == 0 || option == 1, "Invalid option");
        require(amount >= minBetAmount, "Amount too small");
        require(currentOdds >= 100 && currentOdds <= 10000, "Invalid odds");
        
        // 2. 转移 KMARK 代币到合约
        require(
            kmarkToken.transferFrom(msg.sender, address(this), amount),
            "Transfer failed"
        );
        
        // 3. 计算潜在收益 (扣除平台费)
        uint256 grossPayout = (amount * currentOdds) / 100;
        uint256 platformFee = (grossPayout * platformFeeRate) / 10000;
        uint256 netPayout = grossPayout - platformFee;
        
        // 4. 创建订单
        orderId = nextOrderId++;
        orders[orderId] = Order({
            id: orderId,
            user: msg.sender,
            marketId: marketId,
            amount: amount,
            odds: currentOdds,      // 🔒 锁定下单时赔率
            option: option,
            potentialPayout: netPayout,
            settled: false,
            claimed: false
        });
        
        emit BetPlaced(orderId, msg.sender, marketId, amount, currentOdds, option, netPayout);
    }

    // ============ 核心功能：结算与领取 ============
    
    /**
     * @dev 管理员结算市场
     */
    function settleMarket(uint256 marketId, SettlementResult result) external onlyOwner {
        // 遍历市场所有订单，根据结果计算实际收益
        // 胜利者：actualPayout = potentialPayout
        // 失败者：actualPayout = 0
        // 平局：actualPayout = amount (退还本金)
    }

    /**
     * @dev 用户领取奖励
     */
    function claimReward(uint256 orderId) external nonReentrant {
        Order storage order = orders[orderId];
        
        require(order.user == msg.sender, "Not order owner");
        require(order.settled, "Not settled");
        require(!order.claimed, "Already claimed");
        require(order.actualPayout > 0, "No payout");
        
        order.claimed = true;
        
        // 转移 KMARK 奖励给用户
        require(
            kmarkToken.transfer(msg.sender, order.actualPayout),
            "Transfer failed"
        );
        
        emit RewardClaimed(orderId, msg.sender, order.actualPayout);
    }
}
