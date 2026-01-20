/**
 * 管理端API封装
 *
 * 提供类型安全的管理端API调用接口
 * 所有管理端合约操作现在通过后端API,使用后端的ADMIN_PRIVATE_KEY签名
 */

import { client, API_CONFIG } from './client';
import type {
  // 合约操作
  CreateMarketOnchainRequest,
  CreateMarketOnchainResponse,
  UpdateMarketStatusOnchainRequest,
  UpdateMarketStatusOnchainResponse,
  CancelMarketOnchainRequest,
  CancelMarketOnchainResponse,
  WithdrawPlatformFeeRequest,
  WithdrawPlatformFeeResponse,
  // 认证
  AdminLoginRequest,
  AdminLoginResponse,
  // 市场
  Market,
  MarketStatus,
  // 通用
  ApiResponse,
  PaginatedResponse,
  PaginationParams,
  FilterParams,
  SortParams,
} from './types';

// ============ 认证相关 ============

/**
 * 管理员登录
 */
export async function login(data: AdminLoginRequest): Promise<AdminLoginResponse> {
  const response = await client.post<AdminLoginResponse>('/admin/auth/login', data, {
    skipAuth: true, // 登录接口不需要认证
  });

  // 登录成功后保存token
  if (response.token && typeof window !== 'undefined') {
    // 优先使用cookie(后端可能已设置)
    // 同时保存到localStorage作为备份
    localStorage.setItem('admin_token', response.token);
  }

  return response;
}

/**
 * 管理员登出
 */
export async function logout(): Promise<void> {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('admin_token');
    sessionStorage.removeItem('admin_token');
    // 清除cookie
    document.cookie = 'admin_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
  }
}

// ============ 链上合约操作 ============

/**
 * 创建链上市场
 *
 * @description 使用后端管理员私钥在链上创建市场
 * @security 需要JWT认证,后端使用ADMIN_PRIVATE_KEY签名交易
 */
export async function createMarketOnchain(
  data: CreateMarketOnchainRequest
): Promise<CreateMarketOnchainResponse> {
  return client.post<CreateMarketOnchainResponse>(
    '/admin/onchain/markets/create',
    data,
    {
      timeout: API_CONFIG.TIMEOUT.ONCHAIN, // 链上操作需要更长超时时间
    }
  );
}

/**
 * 创建NBA市场并上链绑定 (统一接口)
 *
 * @description 三步合一: 1) 创建本地市场 2) 创建链上市场 3) 绑定
 * @security 需要JWT认证,后端使用ADMIN_PRIVATE_KEY签名交易
 */
export async function createNbaMarketAndBindOnchain(
  data: {
    home_name?: string;
    away_name?: string;
    duration_secs?: number;
    home_team_id?: number;
    away_team_id?: number;
    title?: string;
  }
): Promise<{
  localId: number;
  marketId: number;
  txHash: string;
  blockNumber: number;
  gasUsed: number;
  title: string;
  optionA: string;
  optionB: string;
  contractAddress: string;
}> {
  return client.post(
    '/admin/onchain/markets/create-market',
    data,
    {
      timeout: API_CONFIG.TIMEOUT.ONCHAIN * 2, // 三步操作需要更长超时时间
    }
  );
}

/**
 * 更新链上市场状态
 *
 * @param marketId - 市场ID
 * @param data - 更新状态请求数据
 * @security 需要JWT认证,后端使用ADMIN_PRIVATE_KEY签名交易
 */
export async function updateMarketStatusOnchain(
  marketId: number,
  data: UpdateMarketStatusOnchainRequest
): Promise<UpdateMarketStatusOnchainResponse> {
  return client.put<UpdateMarketStatusOnchainResponse>(
    `/admin/onchain/markets/${marketId}/status`,
    data,
    {
      timeout: API_CONFIG.TIMEOUT.ONCHAIN,
    }
  );
}

/**
 * 结算链上市场
 *
 * @param marketId - 市场ID
 * @param data - 结算请求数据 (result: 1=OptionA, 2=OptionB, 3=Draw)
 * @security 需要JWT认证,后端使用ADMIN_PRIVATE_KEY签名交易
 */
export async function settleMarketOnchain(
  marketId: number,
  data: { result: number; contract_address: string }
): Promise<{ success: boolean; tx_hash: string; block_number: number; gas_used: number }> {
  return client.post(
    `/admin/onchain/markets/${marketId}/settle`,
    data,
    {
      timeout: API_CONFIG.TIMEOUT.ONCHAIN,
    }
  );
}

/**
 * 取消链上市场
 *
 * @param marketId - 市场ID
 * @param data - 取消市场请求数据
 * @security 需要JWT认证,后端使用ADMIN_PRIVATE_KEY签名交易
 */
export async function cancelMarketOnchain(
  marketId: number,
  data: CancelMarketOnchainRequest
): Promise<CancelMarketOnchainResponse> {
  return client.post<CancelMarketOnchainResponse>(
    `/admin/onchain/markets/${marketId}/cancel`,
    data,
    {
      timeout: API_CONFIG.TIMEOUT.ONCHAIN,
    }
  );
}

/**
 * 提取链上市场的平台费用
 *
 * @param marketId - 市场ID
 * @param data - 提取费用请求数据
 * @security 需要JWT认证,后端使用ADMIN_PRIVATE_KEY签名交易
 */
export async function withdrawPlatformFee(
  marketId: number,
  data: WithdrawPlatformFeeRequest
): Promise<WithdrawPlatformFeeResponse> {
  return client.post<WithdrawPlatformFeeResponse>(
    `/admin/onchain/markets/${marketId}/withdraw-fee`,
    data,
    {
      timeout: API_CONFIG.TIMEOUT.ONCHAIN,
    }
  );
}

// ============ 市场管理 (数据库操作,非链上) ============

/**
 * 获取市场列表
 */
export async function getMarkets(
  params?: PaginationParams & FilterParams & SortParams
): Promise<ApiResponse<PaginatedResponse<Market>>> {
  return client.get<ApiResponse<PaginatedResponse<Market>>>('/admin/markets', params);
}

/**
 * 创建市场(仅数据库)
 *
 * @description 创建市场数据库记录,不上链
 */
export async function createMarket(data: Partial<Market>): Promise<Market> {
  return client.post<Market>('/admin/markets', data);
}

/**
 * 管理员手动创建NBA市场（含扩展字段并可触发上链）
 */
export async function createNbaMarketManual(data: {
  market_id?: number;
  title: string;
  description?: string;
  option_a: string;
  option_b: string;
  start_time: string; // ISO UTC
  end_time?: string; // ISO UTC
  status?: string;
  league?: string;
  home_name?: string;
  away_name?: string;
  home_code?: number;
  away_code?: number;
  home_tricode?: string;
  away_tricode?: string;
  is_neutral?: boolean;
  game_status_text?: string;
  period?: number;
  clock_seconds?: number;
  leaders?: any;
  periods?: any;
  pre_odds_home?: number;
  pre_odds_away?: number;
  live_odds_home?: number;
  live_odds_away?: number;
  onchain?: boolean;
  note?: string;
}): Promise<ApiResponse<{ internal_id: number; market_id: number; onchain?: any }>> {
  return client.post<ApiResponse<{ internal_id: number; market_id: number; onchain?: any }>>(
    '/admin/markets/create-nba',
    data,
    { timeout: API_CONFIG.TIMEOUT.DEFAULT }
  );
}

/**
 * 更新市场(仅数据库)
 */
export async function updateMarket(marketId: number, data: Partial<Market>): Promise<Market> {
  return client.put<Market>(`/admin/markets/${marketId}`, data);
}

/**
 * 停用市场
 */
export async function deactivateMarket(marketId: number): Promise<{ success: boolean }> {
  return client.post<{ success: boolean }>(`/admin/markets/${marketId}/deactivate`);
}

/**
 * 结算市场(数据库)
 */
export async function settleMarket(
  marketId: number,
  data: { winning_option: number; resolved_at?: string }
): Promise<{ success: boolean }> {
  return client.post<{ success: boolean }>(`/admin/markets/${marketId}/settle`, data);
}

/**
 * 结算市场和订单
 */
export async function settleMarketAndOrders(
  marketId: number,
  data: { winning_option?: number; resolved_at?: string }
): Promise<{ success: boolean; settled_orders: number }> {
  return client.post<{ success: boolean; settled_orders: number }>(
    `/admin/markets/${marketId}/settle-and-orders`,
    data
  );
}

/**
 * 绑定链上市场
 *
 * @description 将数据库中的市场与链上市场ID关联
 */
export async function bindOnchainMarket(
  marketId: number,
  data: { onchain_market_id: number; contract_address: string }
): Promise<{ success: boolean }> {
  return client.post<{ success: boolean }>(`/admin/markets/${marketId}/bind_onchain`, data);
}

/**
 * 获取绑定建议
 */
export async function getBindingSuggestions(): Promise<any[]> {
  return client.get<any[]>('/admin/markets/binding-suggestions');
}

/**
 * 重试链上结算
 */
export async function retryOnchainSettle(
  marketId: number,
  data: { contract_address: string }
): Promise<{ success: boolean }> {
  return client.post<{ success: boolean }>(
    `/admin/markets/${marketId}/onchain-settle-retry`,
    data
  );
}

// ============ 订单管理 ============

/**
 * 获取订单列表
 */
export async function getOrders(params?: PaginationParams & any): Promise<PaginatedResponse<any>> {
  return client.get<PaginatedResponse<any>>('/admin/orders', params);
}

/**
 * 获取订单详情
 */
export async function getOrderDetail(orderId: number): Promise<any> {
  return client.get<any>(`/admin/orders/${orderId}`);
}

/**
 * 取消订单
 */
export async function cancelOrder(orderId: number): Promise<{ success: boolean }> {
  return client.post<{ success: boolean }>(`/admin/orders/${orderId}/cancel`);
}

/**
 * 结算订单
 */
export async function settleOrder(orderId: number, data: any): Promise<{ success: boolean }> {
  return client.post<{ success: boolean }>(`/admin/orders/${orderId}/settle`, data);
}

// ============ 用户管理 ============

/**
 * 获取用户列表
 */
export async function getUsers(params?: PaginationParams & any): Promise<PaginatedResponse<any>> {
  return client.get<PaginatedResponse<any>>('/admin/users', params);
}

/**
 * 获取用户详情
 */
export async function getUserDetail(userId: number): Promise<any> {
  return client.get<any>(`/admin/users/${userId}`);
}

/**
 * 更新用户状态
 */
export async function updateUserStatus(
  userId: number,
  data: { status: string }
): Promise<{ success: boolean }> {
  return client.put<{ success: boolean }>(`/admin/users/${userId}/status`, data);
}

/**
 * 设置黑名单
 */
export async function setBlacklist(
  userId: number,
  data: { blacklisted: boolean; reason?: string }
): Promise<{ success: boolean }> {
  return client.post<{ success: boolean }>(`/admin/users/${userId}/blacklist`, data);
}

/**
 * 设置白名单
 */
export async function setWhitelist(
  userId: number,
  data: { whitelisted: boolean }
): Promise<{ success: boolean }> {
  return client.post<{ success: boolean }>(`/admin/users/${userId}/whitelist`, data);
}

/**
 * 获取用户统计
 */
export async function getUserStats(userId: number): Promise<any> {
  return client.get<any>(`/admin/users/${userId}/stats`);
}

// ============ 审计日志 ============

/**
 * 获取审计日志
 */
export async function getAuditLogs(params?: PaginationParams & any): Promise<PaginatedResponse<any>> {
  return client.get<PaginatedResponse<any>>('/admin/audit', params);
}

// ============ 轮播图管理 ============

/**
 * 获取轮播图列表
 */
export async function getCarouselItems(): Promise<any[]> {
  return client.get<any[]>('/admin/carousel');
}

/**
 * 创建轮播图
 */
export async function createCarouselItem(data: any): Promise<{ success: boolean; id: number }> {
  return client.post<{ success: boolean; id: number }>('/admin/carousel', data);
}

/**
 * 更新轮播图
 */
export async function updateCarouselItem(
  itemId: number,
  data: any
): Promise<{ success: boolean }> {
  return client.put<{ success: boolean }>(`/admin/carousel/${itemId}`, data);
}

/**
 * 删除轮播图
 */
export async function deleteCarouselItem(itemId: number): Promise<{ success: boolean }> {
  return client.delete<{ success: boolean }>(`/admin/carousel/${itemId}`);
}

// ============ 导出所有API ============

export const adminApi = {
  // 认证
  auth: {
    login,
    logout,
  },

  // 链上合约操作
  onchain: {
    createMarket: createMarketOnchain,
    createNbaMarketAndBind: createNbaMarketAndBindOnchain,
    updateMarketStatus: updateMarketStatusOnchain,
    settleMarket: settleMarketOnchain,
    cancelMarket: cancelMarketOnchain,
    withdrawPlatformFee,
  },

  // 市场管理
  markets: {
    list: getMarkets,
    create: createMarket,
    createNbaMarketManual,
    update: updateMarket,
    deactivate: deactivateMarket,
    settle: settleMarket,
    settleAndOrders: settleMarketAndOrders,
    bindOnchain: bindOnchainMarket,
    getBindingSuggestions,
    retryOnchainSettle,
  },

  // 订单管理
  orders: {
    list: getOrders,
    getDetail: getOrderDetail,
    cancel: cancelOrder,
    settle: settleOrder,
  },

  // 用户管理
  users: {
    list: getUsers,
    getDetail: getUserDetail,
    updateStatus: updateUserStatus,
    setBlacklist,
    setWhitelist,
    getStats: getUserStats,
  },

  // 审计日志
  audit: {
    list: getAuditLogs,
  },

  // 轮播图
  carousel: {
    list: getCarouselItems,
    create: createCarouselItem,
    update: updateCarouselItem,
    delete: deleteCarouselItem,
  },
};

export default adminApi;
