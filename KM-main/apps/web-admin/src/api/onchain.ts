import { post, put } from './index'

export function createMarketOnchain(marketId: number, params: { bet_amount?: string }) {
  return post<{ tx_hash: string }>('/admin/onchain/markets/create', { market_id: marketId, ...params })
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
  // Map frontend params to backend CreateNbaMarketAndBindPayload
  const payload = {
    home_name: params.home_team,
    away_name: params.away_team,
    // Backend ignores odds and time currently, but we send what we can map if needed.
    // Backend expects home_name/away_name. 
  }
  return post<{ market_id: number; onchain_market_id: string; tx_hash: string }>(
    '/admin/onchain/markets/create-market',
    payload
  )
}
