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
  amount: number;                 // 实际下注金额 (名义价值 = margin × leverage)
  odds: number;                   // 赔率
  oddsTs?: number;                // 赔率时间戳（毫秒）
  option: 1 | 2;                  // 1=主队(Home), 2=客队(Away)
  signature: string;              // 钱包签名
  orderType?: 'market' | 'limit'; // 订单类型，默认 'market'
  limitOdds?: number;             // 限价单目标赔率
  leverage?: number;              // 杠杆倍数 (1-10)
  margin?: number;                // 保证金（用户实际投入的本金）
  takeProfitOdds?: number;        // 止盈目标赔率
  stopLossOdds?: number;          // 止损目标赔率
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
      leverage: Math.floor(Number(data.leverage) || 1),
      margin: data.margin ? Number(data.margin) : undefined,
      take_profit_odds: data.takeProfitOdds,
      stop_loss_odds: data.stopLossOdds,
    }),
  });

  // 增强的JSON解析：先获取text再解析JSON
  let result: ApiResponse<CreateOrderResponse>;
  const responseText = await response.text();
  
  try {
    result = JSON.parse(responseText);
  } catch (parseError) {
    console.error('API响应解析失败:', responseText);
    throw new Error(`下注失败: ${responseText.substring(0, 200) || 'Unknown error'}`);
  }

  if (!result.success || !result.data) {
    throw new Error(result.error?.message || '下注失败');
  }

  return result.data;
}

/**
 * 创建订单（带授权检查）
 * 在下注前检查用户是否授权平台扣款，未授权时自动请求授权
 * @param data 订单数据
 * @param token JWT token（可选）
 * @param onNeedApproval 需要授权时的回调（可选，用于显示UI）
 * @param walletProvider Web3Modal 提供的 provider（必须传入以确保使用正确的钱包）
 */
export async function createOrderWithApproval(
  data: CreateOrderRequest,
  token?: string,
  onNeedApproval?: () => Promise<boolean>,
  walletProvider?: any
): Promise<CreateOrderResponse> {
  // 动态导入授权相关函数
  const { needsApproval, approveKmark, getPlatformAddress } = await import('../utils/wallet');
  
  // 检查是否需要授权
  const requiredAmount = data.amount * (data.leverage || 1);
  const needApprove = await needsApproval(data.walletAddress, requiredAmount).catch(() => true);
  
  if (needApprove) {
    console.log('[createOrderWithApproval] User needs to approve platform');
    
    // 如果有回调，询问用户是否继续
    if (onNeedApproval) {
      const shouldApprove = await onNeedApproval();
      if (!shouldApprove) {
        throw new Error('用户取消授权');
      }
    }
    
    // 执行授权（传入 walletProvider 确保使用正确的钱包）
    try {
      const platformAddress = getPlatformAddress();
      const { status } = await approveKmark(platformAddress, undefined, walletProvider);
      
      if (status !== 'confirmed') {
        throw new Error('授权交易失败');
      }
      
      console.log('[createOrderWithApproval] Approval successful');
    } catch (e: any) {
      if (e.message.includes('取消')) {
        throw new Error('用户取消了授权');
      }
      throw new Error(`授权失败: ${e.message}`);
    }
  }
  
  // 授权成功（或无需授权），继续下单
  return createOrder(data, token);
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

/** 取消订单响应 */
export interface CancelOrderResponse {
  id: number;
  order_id: number;
  status: string;
  close_price?: string;
  close_pnl?: string;
  closed_at?: string;
}

/**
 * 取消订单（平仓）
 * @param orderId 订单 ID
 * @param walletAddress 钱包地址
 * @param token JWT token（可选）
 */
export async function cancelOrder(
  orderId: number,
  walletAddress: string,
  token?: string
): Promise<CancelOrderResponse> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}/compat/positions/close`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      position_id: orderId,
      wallet_address: walletAddress,
    }),
  });

  const result: ApiResponse<CancelOrderResponse> = await response.json();

  if (!result.success || !result.data) {
    throw new Error(result.error?.message || '取消订单失败');
  }

  return result.data;
}

// ============================================
// Cash-Out 平仓 API
// ============================================

/** Cash-Out 报价响应 */
export interface CashOutQuote {
  order_id: number;
  entry_odds: number;
  current_odds: number;
  amount: number;
  margin: number;
  leverage: number;
  cash_out_value: number;
  profit: number;
  profit_rate: number;
  fee_rate: number;
  fee_amount: number;
  valid_until: string;
}

/**
 * 获取 Cash-Out 平仓报价
 * @param orderId 订单 ID
 * @param walletAddress 钱包地址（可选，用于所有权验证）
 */
export async function getCashOutQuote(
  orderId: number,
  walletAddress?: string
): Promise<CashOutQuote> {
  const params = walletAddress
    ? `?wallet_address=${encodeURIComponent(walletAddress)}`
    : '';

  const response = await fetch(`${API_BASE}/orders/${orderId}/cash-out-quote${params}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  });

  const result: ApiResponse<CashOutQuote> = await response.json();

  if (!result.success || !result.data) {
    throw new Error(result.error?.message || '获取平仓报价失败');
  }

  return result.data;
}

/** Cash-Out 执行响应 */
export interface CashOutResponse {
  order_id: number;
  status: string;
  cash_out_value: number;
  entry_odds: number;
  exit_odds: number;
  profit: number;
  fee: number;
  slippage: number;
}

/**
 * 执行 Cash-Out 平仓
 * @param orderId 订单 ID
 * @param walletAddress 钱包地址
 * @param expectedValue 预期平仓价值
 * @param slippageBps 滑点容忍度（基点，100 = 1%）
 * @param token JWT token（可选）
 */
export async function executeCashOut(
  orderId: number,
  walletAddress: string,
  expectedValue: number,
  slippageBps: number = 100, // 默认1%
  token?: string
): Promise<CashOutResponse> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}/orders/${orderId}/cash-out`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      wallet_address: walletAddress,
      expected_value: expectedValue,
      slippage_bps: slippageBps,
    }),
  });

  const result: ApiResponse<CashOutResponse> = await response.json();

  if (!result.success || !result.data) {
    throw new Error(result.error?.message || '平仓失败');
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
