import { client, API_CONFIG } from './client'
import type { CreateMarketOnchainRequest, CreateMarketOnchainResponse, UpdateMarketStatusOnchainRequest, UpdateMarketStatusOnchainResponse, CancelMarketOnchainRequest, CancelMarketOnchainResponse, WithdrawPlatformFeeRequest, WithdrawPlatformFeeResponse, AdminLoginRequest, AdminLoginResponse, Market, ApiResponse, PaginatedResponse, PaginationParams, FilterParams, SortParams } from './types'

export async function login(data: AdminLoginRequest): Promise<AdminLoginResponse> { const response = await client.post<AdminLoginResponse>('/admin/auth/login', data, { skipAuth: true }); if (response && typeof window !== 'undefined') { try { const token = (response as any)?.token || (response as any)?.data?.token; if (token) localStorage.setItem('admin_token', token) } catch {} } return response }
export async function logout(): Promise<void> { if (typeof window !== 'undefined') { localStorage.removeItem('admin_token'); sessionStorage.removeItem('admin_token'); document.cookie = 'admin_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;' } }

export async function createMarketOnchain(data: CreateMarketOnchainRequest): Promise<CreateMarketOnchainResponse> { return client.post<CreateMarketOnchainResponse>('/admin/onchain/markets/create', data, { timeout: API_CONFIG.TIMEOUT.ONCHAIN }) }
export async function createNbaMarketAndBindOnchain(data: { home_name?: string; away_name?: string; duration_secs?: number; home_team_id?: number; away_team_id?: number; title?: string; }): Promise<any> { return client.post('/admin/onchain/markets/create-market', data, { timeout: API_CONFIG.TIMEOUT.ONCHAIN * 2 }) }
export async function updateMarketStatusOnchain(marketId: number, data: UpdateMarketStatusOnchainRequest): Promise<UpdateMarketStatusOnchainResponse> { return client.put<UpdateMarketStatusOnchainResponse>(`/admin/onchain/markets/${marketId}/status`, data, { timeout: API_CONFIG.TIMEOUT.ONCHAIN }) }
export async function settleMarketOnchain(marketId: number, data: { result: number; contract_address: string }): Promise<{ success: boolean; tx_hash: string; block_number: number; gas_used: number }> { return client.post(`/admin/onchain/markets/${marketId}/settle`, data, { timeout: API_CONFIG.TIMEOUT.ONCHAIN }) }
export async function cancelMarketOnchain(marketId: number, data: CancelMarketOnchainRequest): Promise<CancelMarketOnchainResponse> { return client.post<CancelMarketOnchainResponse>(`/admin/onchain/markets/${marketId}/cancel`, data, { timeout: API_CONFIG.TIMEOUT.ONCHAIN }) }
export async function withdrawPlatformFee(marketId: number, data: WithdrawPlatformFeeRequest): Promise<WithdrawPlatformFeeResponse> { return client.post<WithdrawPlatformFeeResponse>(`/admin/onchain/markets/${marketId}/withdraw-fee`, data, { timeout: API_CONFIG.TIMEOUT.ONCHAIN }) }

export async function getMarkets(params?: PaginationParams & FilterParams & SortParams): Promise<ApiResponse<PaginatedResponse<Market>>> { return client.get<ApiResponse<PaginatedResponse<Market>>>('/admin/markets', params) }
export async function createMarket(data: Partial<Market>): Promise<Market> { return client.post<Market>('/admin/markets', data) }
export async function createNbaMarketManual(data: any): Promise<ApiResponse<{ internal_id: number; market_id: number; onchain?: any }>> { return client.post<ApiResponse<{ internal_id: number; market_id: number; onchain?: any }>>('/admin/markets/create-nba', data, { timeout: API_CONFIG.TIMEOUT.DEFAULT }) }
export async function updateMarket(marketId: number, data: Partial<Market>): Promise<Market> { return client.put<Market>(`/admin/markets/${marketId}`, data) }
export async function deactivateMarket(marketId: number): Promise<{ success: boolean }> { return client.post<{ success: boolean }>(`/admin/markets/${marketId}/deactivate`) }
export async function settleMarket(marketId: number, data: { winning_option: number; resolved_at?: string }): Promise<{ success: boolean }> { return client.post<{ success: boolean }>(`/admin/markets/${marketId}/settle`, data) }
export async function settleMarketAndOrders(marketId: number, data: { winning_option?: number; resolved_at?: string }): Promise<{ success: boolean; settled_orders: number }> { return client.post<{ success: boolean; settled_orders: number }>(`/admin/markets/${marketId}/settle-and-orders`, data) }
export async function bindOnchainMarket(marketId: number, data: { onchain_market_id: number; contract_address: string }): Promise<{ success: boolean }> { return client.post<{ success: boolean }>(`/admin/markets/${marketId}/bind_onchain`, data) }
export async function getBindingSuggestions(): Promise<any[]> { return client.get<any[]>('/admin/markets/binding-suggestions') }
export async function retryOnchainSettle(marketId: number, data: { contract_address: string }): Promise<{ success: boolean }> { return client.post<{ success: boolean }>(`/admin/markets/${marketId}/onchain-settle-retry`, data) }

export async function getOrders(params?: PaginationParams & any): Promise<PaginatedResponse<any>> { return client.get<PaginatedResponse<any>>('/admin/orders', params) }
export async function getOrderDetail(orderId: number): Promise<any> { return client.get<any>(`/admin/orders/${orderId}`) }
export async function cancelOrder(orderId: number): Promise<{ success: boolean }> { return client.post<{ success: boolean }>(`/admin/orders/${orderId}/cancel`) }
export async function settleOrder(orderId: number, data: any): Promise<{ success: boolean }> { return client.post<{ success: boolean }>(`/admin/orders/${orderId}/settle`, data) }

export async function getUsers(params?: PaginationParams & any): Promise<PaginatedResponse<any>> { return client.get<PaginatedResponse<any>>('/admin/users', params) }
export async function getUserDetail(userId: number): Promise<any> { return client.get<any>(`/admin/users/${userId}`) }
export async function updateUserStatus(userId: number, data: { status: string }): Promise<{ success: boolean }> { return client.put<{ success: boolean }>(`/admin/users/${userId}/status`, data) }
export async function setBlacklist(userId: number, data: { blacklisted: boolean; reason?: string }): Promise<{ success: boolean }> { return client.post<{ success: boolean }>(`/admin/users/${userId}/blacklist`, data) }
export async function setWhitelist(userId: number, data: { whitelisted: boolean }): Promise<{ success: boolean }> { return client.post<{ success: boolean }>(`/admin/users/${userId}/whitelist`, data) }
export async function getUserStats(userId: number): Promise<any> { return client.get<any>(`/admin/users/${userId}/stats`) }

export async function getAuditLogs(params?: PaginationParams & any): Promise<PaginatedResponse<any>> { return client.get<PaginatedResponse<any>>('/admin/audit', params) }
export async function getCarouselItems(): Promise<any[]> { return client.get<any[]>('/admin/carousel') }
export async function createCarouselItem(data: any): Promise<{ success: boolean; id: number }> { return client.post<{ success: boolean; id: number }>('/admin/carousel', data) }
export async function updateCarouselItem(itemId: number, data: any): Promise<{ success: boolean }> { return client.put<{ success: boolean }>(`/admin/carousel/${itemId}`, data) }
export async function deleteCarouselItem(itemId: number): Promise<{ success: boolean }> { return client.delete<{ success: boolean }>(`/admin/carousel/${itemId}`) }

export const adminApi = {
  auth: { login, logout },
  onchain: { createMarket: createMarketOnchain, createNbaMarketAndBind: createNbaMarketAndBindOnchain, updateMarketStatus: updateMarketStatusOnchain, settleMarket: settleMarketOnchain, cancelMarket: cancelMarketOnchain, withdrawPlatformFee },
  markets: { list: getMarkets, create: createMarket, createNbaMarketManual, update: updateMarket, deactivate: deactivateMarket, settle: settleMarket, settleAndOrders: settleMarketAndOrders, bindOnchain: bindOnchainMarket, getBindingSuggestions, retryOnchainSettle },
  orders: { list: getOrders, getDetail: getOrderDetail, cancel: cancelOrder, settle: settleOrder },
  users: { list: getUsers, getDetail: getUserDetail, updateStatus: updateUserStatus, setBlacklist, setWhitelist, getStats: getUserStats },
  audit: { list: getAuditLogs },
  carousel: { list: getCarouselItems, create: createCarouselItem, update: updateCarouselItem, delete: deleteCarouselItem }
}
export default adminApi
