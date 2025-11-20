/**
 * 后端API类型定义
 *
 * 对应后端Rust结构体的TypeScript类型映射
 */

// ============ 合约操作相关类型 ============

/**
 * 市场状态枚举
 * 对应: kmarket-backend/src/onchain/eth.rs MarketStatus
 */
export enum MarketStatus {
  Pending = 0,
  Active = 1,
  Cancelled = 2,
  Settled = 3,
}

/**
 * 结算结果枚举
 * 对应: kmarket-backend/src/onchain/eth.rs SettlementResult
 */
export enum SettlementResult {
  OptionA = 1,
  OptionB = 2,
  Draw = 3,
}

// ============ 管理端合约操作请求/响应类型 ============

/**
 * 创建链上市场请求
 */
export interface CreateMarketOnchainRequest {
  title: string;
  description?: string;
  option_a: string;
  option_b: string;
  start_time: number; // Unix timestamp
  end_time: number; // Unix timestamp
  contract_address?: string; // 合约地址(可选,后端可从环境变量获取)
}

/**
 * 创建链上市场响应
 */
export interface CreateMarketOnchainResponse {
  success: boolean;
  tx_hash: string;
  market_id: number;
  block_number: number;
  gas_used: number;
  message?: string;
}

/**
 * 更新市场状态请求
 */
export interface UpdateMarketStatusOnchainRequest {
  new_status: string; // 'pending' | 'active' | 'settled' | 'cancelled'
  contract_address: string;
}

/**
 * 更新市场状态响应
 */
export interface UpdateMarketStatusOnchainResponse {
  success: boolean;
  tx_hash: string;
  block_number: number;
  gas_used: number;
  message?: string;
}

/**
 * 取消市场请求
 */
export interface CancelMarketOnchainRequest {
  contract_address: string;
}

/**
 * 取消市场响应
 */
export interface CancelMarketOnchainResponse {
  success: boolean;
  tx_hash: string;
  block_number: number;
  gas_used: number;
  message?: string;
}

/**
 * 提取平台费用请求
 */
export interface WithdrawPlatformFeeRequest {
  contract_address: string;
}

/**
 * 提取平台费用响应
 */
export interface WithdrawPlatformFeeResponse {
  success: boolean;
  tx_hash: string;
  block_number: number;
  gas_used: number;
  amount?: string; // 提取的金额
  message?: string;
}

// ============ API响应通用类型 ============

/**
 * API通用响应包装
 */
export interface ApiResponse<T = any> {
  success?: boolean;
  data?: T;
  error?: string;
  message?: string;
}

/**
 * API错误响应
 */
export interface ApiError {
  error: string;
  message?: string;
  status?: number;
  details?: any;
}

// ============ 管理端认证相关 ============

/**
 * 管理员登录请求
 */
export interface AdminLoginRequest {
  username: string;
  password: string;
}

/**
 * 管理员登录响应
 */
export interface AdminLoginResponse {
  success: boolean;
  token: string;
  admin_id: number;
  username: string;
  expires_at: number;
}

// ============ 市场数据类型 ============

/**
 * 市场基本信息
 */
export interface Market {
  id: number;
  market_id?: number; // 业务ID
  title: string;
  description: string;
  option_a: string;
  option_b: string;
  start_time: string | number; // ISO string from DB or Unix timestamp
  end_time: string | number;
  status: string; // 'pending' | 'active' | 'settled' | 'cancelled'
  odds_home_bps?: number; // 主队赔率(基点)
  odds_away_bps?: number; // 客队赔率(基点)
  result?: SettlementResult;
  total_bets_a?: number;
  total_bets_b?: number;
  total_amount_a?: string;
  total_amount_b?: string;
  total_orders?: number;
  platform_fee_rate?: number;
  platform_fee_collected?: string;
  created_at: number;
  settled_at?: number;
  contract_address?: string;
  onchain_market_id?: number;
}

/**
 * Gas配置
 */
export interface GasConfig {
  gas_limit?: string;
  gas_price?: string;
}

// ============ 工具类型 ============

/**
 * 分页请求参数
 */
export interface PaginationParams {
  page?: number;
  page_size?: number;
  offset?: number;
  limit?: number;
}

/**
 * 分页信息
 */
export interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/**
 * 分页响应（实际后端返回格式）
 */
export interface PaginatedResponse<T> {
  items: T[];
  pagination: PaginationInfo;
}

/**
 * 旧版分页响应（保留兼容性）
 * @deprecated 使用 PaginatedResponse 代替
 */
export interface LegacyPaginatedResponse<T> {
  data: T[];
  total: number;
  page?: number;
  page_size?: number;
  has_more?: boolean;
}

/**
 * 排序参数
 */
export interface SortParams {
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
}

/**
 * 过滤参数
 */
export interface FilterParams {
  status?: string; // 'pending' | 'active' | 'settled' | 'cancelled'
  start_time_from?: number;
  start_time_to?: number;
  end_time_from?: number;
  end_time_to?: number;
  search?: string;
  q?: string; // 关键词搜索
}
