export interface User {
  id: number
  address: string
  status: 'active' | 'disabled'
  is_blacklisted: boolean
  is_whitelisted: boolean
  balance: number | string
  created_at: string
  updated_at: string
}
