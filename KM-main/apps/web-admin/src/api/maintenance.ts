import { get, post } from './index'

export function dedupeMarkets(marketId: number) {
  return post<{ kept: number | null; deleted: number[] }>('/admin/markets/dedupe', { market_id: marketId })
}

export function inspectMarkets(marketId: number) {
  return get<{ items: unknown[] }>('/admin/markets/inspect', { params: { market_id: marketId } })
}
