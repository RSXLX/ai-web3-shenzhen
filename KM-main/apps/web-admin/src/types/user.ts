export interface User {
  id: number
  address: string
  username?: string
  email?: string
  status: 'active' | 'disabled' | 'suspended'
  blacklisted: boolean
  whitelisted: boolean
  balance: number | string
  total_pnl?: number | string
  created_at: string
  updated_at: string
}
