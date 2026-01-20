import { get, post, put } from './index'
import type { PaginatedData } from './index'
import type { Market, CreateMarketPayload, UpdateMarketPayload } from '@/types/market'

interface MarketsQuery {
  page?: number
  limit?: number
  status?: string
  league?: string
  q?: string
}

export function getMarkets(query: MarketsQuery = {}) {
  return get<PaginatedData<Market>>('/admin/markets', { params: query })
}

export function getMarketDetail(id: number) {
  return get<Market>(`/admin/markets/${id}`)
}

export function createMarket(payload: CreateMarketPayload) {
  return post<{ id: number }>('/admin/markets', payload)
}

export function updateMarket(id: number, payload: UpdateMarketPayload) {
  return put<void>(`/admin/markets/${id}`, payload)
}

export function deactivateMarket(id: number) {
  return post<void>(`/admin/markets/${id}/deactivate`)
}

export function settleMarket(id: number, winningOption: number) {
  return post<void>(`/admin/markets/${id}/settle`, { winning_option: winningOption })
}

export function settleMarketAndOrders(id: number, winningOption: number) {
  return post<void>(`/admin/markets/${id}/settle-orders`, { winning_option: winningOption })
}

export function retryOnchainSettle(id: number) {
  return post<void>(`/admin/markets/${id}/onchain-settle-retry`)
}

export function bindOnchain(id: number, onchainMarketId: string) {
  return post<void>(`/admin/markets/${id}/bind_onchain`, { onchain_market_id: onchainMarketId })
}

export function getBindingSuggestions(query?: { sport?: string }) {
  return get<{ suggestions: unknown[] }>('/admin/markets/binding-suggestions', { params: query })
}
