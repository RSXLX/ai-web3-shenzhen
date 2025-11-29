// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./PredictionMarketStorageV1.sol";

/**
 * @title PredictionMarketStorageV2
 * @dev V2存储扩展 - VIP用户功能
 *
 * ✅ 安全扩展示例:
 * 1. 继承V1存储布局
 * 2. 新增变量追加到末尾 (使用V1的__gap)
 * 3. 更新__gap大小 (50 - 新增变量数)
 * 4. 保持所有V1变量不变
 *
 * 新增功能:
 * - VIP用户标记
 * - VIP折扣率
 * - 市场分类
 * - 赔率历史记录
 */
abstract contract PredictionMarketStorageV2 is PredictionMarketStorageV1 {

    // ============================================
    // V2新增状态变量 (使用V1的__gap空间)
    // ============================================

    /// @dev VIP用户标记: user => isVip
    mapping(address => bool) internal _vipUsers;

    /// @dev VIP折扣率: user => discountRate (基点, 500 = 5%)
    mapping(address => uint256) internal _vipDiscountRate;

    /// @dev 市场分类: marketId => category
    mapping(uint256 => string) internal _marketCategories;

    /// @dev 赔率历史: marketId => oddsHistory[]
    mapping(uint256 => uint256[]) internal _oddsHistory;

    // ============================================
    // 更新预留空间
    // ============================================

    /**
     * @dev 使用了4个槽位,剩余46个
     * 计算: 50 (V1的gap) - 4 (新变量) = 46
     */
    uint256[46] private __gap;
}
