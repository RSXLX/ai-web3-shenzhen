import { post, put } from './index'

export function createMarketOnchain(marketId: number, params: { bet_amount?: string }) {
  return post<{ tx_hash: string }>('/admin/onchain/markets', { market_id: marketId, ...params })
}

export function updateMarketStatusOnchain(marketId: number, status: string) {
  return put<{ tx_hash: string }>(`/admin/onchain/markets/${marketId}/status`, { status })
}

export function cancelMarketOnchain(marketId: number) {
  return post<{ tx_hash: string }>(`/admin/onchain/markets/${marketId}/cancel`)
}

export function settleMarketOnchain(marketId: number, winningOption: number) {
  return post<{ tx_hash: string }>(`/admin/onchain/markets/${marketId}/settle`, { winning_option: winningOption })
}

export function withdrawPlatformFeeOnchain(marketId: number) {
  return post<{ tx_hash: string }>(`/admin/onchain/markets/${marketId}/withdraw-fee`)
}

export function createNbaMarketAndBind(params: {
  fixture_id: string
  home_team: string
  away_team: string
  game_time: string
  odds_home_bps: number
  odds_away_bps: number
}) {
  return post<{ market_id: number; onchain_market_id: string; tx_hash: string }>(
    '/admin/onchain/nba/create-bind',
    params
  )
}
