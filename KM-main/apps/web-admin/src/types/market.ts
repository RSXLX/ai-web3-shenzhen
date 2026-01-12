export interface Market {
  id: number
  market_id: number
  title: string
  sport?: string
  description?: string
  league?: string
  option_a: string
  option_b: string
  home_name: string
  away_name: string
  home_score?: number
  away_score?: number
  odds_home_bps: number
  odds_away_bps: number
  status: 'pending' | 'active' | 'settled' | 'cancelled'
  start_time: string
  end_time: string
  onchain_market_id: string | null
  market_address?: string
  total_bets?: number
  total_volume?: number
}

export interface CreateMarketPayload {
  market_id?: number
  title: string
  description?: string
  option_a: string
  option_b: string
  start_time: string
  end_time?: string
  status: string
  league?: string
  home_name?: string
  away_name?: string
  home_code?: number
  away_code?: number
  odds_home_bps?: number
  odds_away_bps?: number
  note?: string
}

export interface UpdateMarketPayload {
  title?: string
  description?: string
  option_a?: string
  option_b?: string
  start_time?: string
  end_time?: string
  status?: string
  odds_home_bps?: number
  odds_away_bps?: number
  league?: string
  home_name?: string
  away_name?: string
}
