/**
 * 订单 API 模块
 * 提供下注、订单查询、奖励领取等功能
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

// ============================================
// 类型定义
// ============================================

/** 创建订单请求参数 */
export interface CreateOrderRequest {
  walletAddress: string;         // 用户钱包地址
  marketId: number;               // 市场 ID
  amount: number;                 // 下注金额
  odds: number;                   // 赔率
  oddsTs?: number;                // 赔率时间戳（毫秒）
  option: 1 | 2;                  // 1=主队, 2=客队
  signature: string;              // 钱包签名
  orderType?: 'market' | 'limit'; // 订单类型，默认 'market'
  limitOdds?: number;             // 限价单目标赔率
}

/** 创建订单响应 */
export interface CreateOrderResponse {
  orderId: number;
  userId: number;
  status: string;
  message: string;
}

/** 签名消息模板响应 */
export interface SignMessageResponse {
  message: string;
  nonce: string;
  expiresAt: number;
}

/** 领取奖励响应 */
export interface ClaimResponse {
  claimId: number;
  status: string;
  message: string;
  estimatedTime?: string;
}

/** 领取状态响应 */
export interface ClaimStatusResponse {
  claimId: number;
  orderId: number;
  status: string;
  txHash?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

/** API 响应包装 */
interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
  timestamp: number;
}

// ============================================
// API 函数
// ============================================

/**
 * 获取下注签名消息模板
 * @param marketId 市场 ID
 * @param amount 下注金额
 * @param option 下注选项 (1=主队, 2=客队)
 * @param walletAddress 钱包地址
 */
export async function getSignMessageTemplate(
  marketId: number,
  amount: number,
  option: 1 | 2,
  walletAddress: string
): Promise<SignMessageResponse> {
  const params = new URLSearchParams({
    market_id: marketId.toString(),
    amount: amount.toString(),
    option: option.toString(),
    wallet_address: walletAddress,
  });

  const response = await fetch(`${API_BASE}/orders/sign-message?${params}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  });

  const result: ApiResponse<SignMessageResponse> = await response.json();

  if (!result.success || !result.data) {
    throw new Error(result.error?.message || '获取签名消息失败');
  }

  return result.data;
}

/**
 * 创建订单（下注）
 * @param data 订单数据
 * @param token JWT token（可选）
 */
export async function createOrder(
  data: CreateOrderRequest,
  token?: string
): Promise<CreateOrderResponse> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}/orders/address`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      wallet_address: data.walletAddress,
      market_id: data.marketId,
      amount: data.amount,
      odds: data.odds,
      odds_ts: data.oddsTs,
      option: data.option,
      signature: data.signature,
      order_type: data.orderType || 'market',
      limit_odds: data.limitOdds,
    }),
  });

  const result: ApiResponse<CreateOrderResponse> = await response.json();

  if (!result.success || !result.data) {
    throw new Error(result.error?.message || '下注失败');
  }

  return result.data;
}

/**
 * 领取订单奖励
 * @param orderId 订单 ID
 * @param walletAddress 钱包地址
 * @param token JWT token（可选）
 */
export async function claimOrder(
  orderId: number,
  walletAddress: string,
  token?: string
): Promise<ClaimResponse> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}/orders/${orderId}/claim`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      wallet_address: walletAddress,
    }),
  });

  const result: ApiResponse<ClaimResponse> = await response.json();

  if (!result.success || !result.data) {
    throw new Error(result.error?.message || '领取奖励失败');
  }

  return result.data;
}

/**
 * 查询领取状态
 * @param orderId 订单 ID
 */
export async function getClaimStatus(orderId: number): Promise<ClaimStatusResponse> {
  const response = await fetch(`${API_BASE}/orders/${orderId}/claim-status`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  });

  const result: ApiResponse<ClaimStatusResponse> = await response.json();

  if (!result.success || !result.data) {
    throw new Error(result.error?.message || '查询状态失败');
  }

  return result.data;
}

// ============================================
// 错误码常量（与后端保持一致）
// ============================================

export const OrderErrorCodes = {
  // 用户相关
  USER_NOT_FOUND: 'USER_NOT_FOUND',
  INVALID_ADDRESS: 'INVALID_ADDRESS',
  NOT_AUTHENTICATED: 'NOT_AUTHENTICATED',
  NOT_ORDER_OWNER: 'NOT_ORDER_OWNER',

  // 订单相关
  ORDER_NOT_FOUND: 'ORDER_NOT_FOUND',
  INVALID_ORDER_STATUS: 'INVALID_ORDER_STATUS',
  ALREADY_CLAIMED: 'ALREADY_CLAIMED',
  NO_PROFIT: 'NO_PROFIT',

  // 资金相关
  INSUFFICIENT_FUNDS: 'INSUFFICIENT_FUNDS',
  INVALID_AMOUNT: 'INVALID_AMOUNT',

  // 赔率相关
  ODDS_VALIDATION_FAILED: 'ODDS_VALIDATION_FAILED',
  ODDS_EXPIRED: 'ODDS_EXPIRED',
  INVALID_ODDS: 'INVALID_ODDS',

  // 签名相关
  INVALID_SIGNATURE: 'INVALID_SIGNATURE',
  SIGNATURE_EXPIRED: 'SIGNATURE_EXPIRED',
  SIGNATURE_MISMATCH: 'SIGNATURE_MISMATCH',
} as const;

/** 错误码对应的用户友好消息 */
export const OrderErrorMessages: Record<string, string> = {
  [OrderErrorCodes.USER_NOT_FOUND]: '用户不存在',
  [OrderErrorCodes.INVALID_ADDRESS]: '无效的钱包地址',
  [OrderErrorCodes.NOT_AUTHENTICATED]: '请先登录',
  [OrderErrorCodes.NOT_ORDER_OWNER]: '您不是该订单的拥有者',
  [OrderErrorCodes.ORDER_NOT_FOUND]: '订单不存在',
  [OrderErrorCodes.INVALID_ORDER_STATUS]: '订单状态无效',
  [OrderErrorCodes.ALREADY_CLAIMED]: '奖励已领取',
  [OrderErrorCodes.NO_PROFIT]: '没有可领取的收益',
  [OrderErrorCodes.INSUFFICIENT_FUNDS]: '余额不足',
  [OrderErrorCodes.INVALID_AMOUNT]: '金额无效',
  [OrderErrorCodes.ODDS_VALIDATION_FAILED]: '赔率验证失败，请刷新后重试',
  [OrderErrorCodes.ODDS_EXPIRED]: '赔率已过期，请刷新后重试',
  [OrderErrorCodes.INVALID_ODDS]: '无效的赔率',
  [OrderErrorCodes.INVALID_SIGNATURE]: '签名无效',
  [OrderErrorCodes.SIGNATURE_EXPIRED]: '签名已过期',
  [OrderErrorCodes.SIGNATURE_MISMATCH]: '签名地址不匹配',
};
