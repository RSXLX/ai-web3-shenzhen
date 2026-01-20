export interface Order {
  id: number
  user_id: number
  market_id: number
  side: 'home' | 'away'
  amount: number
  odds: number
  status: 'pending' | 'matched' | 'settled' | 'cancelled'
  result: 'win' | 'lose' | null
  payout: number | null
  created_at: string
  updated_at: string
}
