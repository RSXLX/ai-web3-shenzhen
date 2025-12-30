export interface Market {
  id: number
  market_id: number
  sport: string
  home_team: string
  away_team: string
  home_score: number
  away_score: number
  odds_home_bps: number
  odds_away_bps: number
  live_odds_home_bps: number
  live_odds_away_bps: number
  status: 'pending' | 'active' | 'settled' | 'cancelled'
  game_time: string
  onchain_market_id: string | null
  created_at: string
  updated_at: string
}

export interface CreateMarketPayload {
  sport: string
  home_team: string
  away_team: string
  game_time: string
  odds_home_bps: number
  odds_away_bps: number
}

export interface UpdateMarketPayload {
  home_team?: string
  away_team?: string
  game_time?: string
  odds_home_bps?: number
  odds_away_bps?: number
  status?: string
}
