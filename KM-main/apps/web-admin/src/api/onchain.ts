import { post, put } from './index'

export function createMarketOnchain(payload: {
  title: string
  description?: string
  option_a: string
  option_b: string
  start_time: number // unix timestamp
  end_time: number
}) {
  return post<{
    txHash: string
    marketId: number
    blockNumber: number
    gasUsed: string
    autoActivated: boolean
    status: string
  }>('/admin/onchain/markets/create', payload)
}

export function updateMarketStatusOnchain(marketId: number, status: string) {
  return put<{ tx_hash: string }>(`/admin/onchain/markets/${marketId}/status`, { new_status: status })
}

export function cancelMarketOnchain(marketId: number) {
  return post<{ tx_hash: string }>(`/admin/onchain/markets/${marketId}/cancel`)
}

export function settleMarketOnchain(marketId: number, result: number) {
  // result: 1=OptionA, 2=OptionB, 3=Draw
  return post<{
    txHash: string
    status: string
    result: number
    onchainMarketId: number
  }>(`/admin/onchain/markets/${marketId}/settle`, { result })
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
  return post<{ localId: number; onchainMarketId: number; txHash: string }>(
    '/admin/onchain/markets/create-market',
    payload
  )
}
