export interface User {
  id: number
  address: string
  status: string
  is_blacklisted: boolean
  is_whitelisted: boolean
  balance: number
  created_at: string
  updated_at: string
}
