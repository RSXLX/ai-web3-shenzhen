import { get, put, post } from './index'
import type { PaginatedData } from './index'
import type { User } from '@/types/user'

interface UsersQuery {
  page?: number
  limit?: number
  search?: string
  status?: string
}

export function getUsers(query: UsersQuery = {}) {
  // Backend expects 'q' for search query
  const params: any = { ...query }
  if (query.search) {
    params.q = query.search
    delete params.search
  }
  return get<PaginatedData<User>>('/admin/users', { params })
}

export function getUserDetail(id: number) {
  return get<User>(`/admin/users/${id}`)
}

export function updateUserStatus(id: number, status: string) {
  return put<void>(`/admin/users/${id}/status`, { status })
}

export function setBlacklist(id: number, flag: boolean) {
  return post<void>(`/admin/users/${id}/blacklist`, { value: flag })
}

export function setWhitelist(id: number, flag: boolean) {
  return post<void>(`/admin/users/${id}/whitelist`, { value: flag })
}

export function getUserStats(id: number) {
  return get<{
    total_orders: number
    total_volume: number
    win_rate: number
  }>(`/admin/users/${id}/stats`)
}

// ============================================
// 批量操作 API
// ============================================

interface BatchUpdateStatusResponse {
  total: number
  updated: number
  failed: number
  errors: string[]
}

export function batchUpdateStatus(userIds: number[], status: string) {
  return put<BatchUpdateStatusResponse>('/admin/users/batch/status', {
    user_ids: userIds,
    status
  })
}

// ============================================
// 用户订单历史 API
// ============================================

interface UserOrder {
  id: number
  order_id: number
  market_id: number
  market_title: string | null
  amount: string
  odds: string
  option: number
  status: string
  order_type: string | null
  leverage: number | null
  close_pnl: string | null
  created_at: string
  updated_at: string
}

interface UserOrdersQuery {
  page?: number
  limit?: number
  status?: string
}

export function getUserOrders(userId: number, query: UserOrdersQuery = {}) {
  return get<PaginatedData<UserOrder>>(`/admin/users/${userId}/orders`, { params: query })
}

// ============================================
// 导出用户 CSV
// ============================================

export function exportUsersCSV(query: UsersQuery = {}) {
  const params: any = { ...query }
  if (query.search) {
    params.q = query.search
    delete params.search
  }
  
  // 构建 URL
  const baseUrl = import.meta.env.VITE_API_BASE || '/api/v1'
  const searchParams = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      searchParams.append(key, String(value))
    }
  })
  
  const url = `${baseUrl}/admin/users/export${searchParams.toString() ? '?' + searchParams.toString() : ''}`
  
  // 直接打开下载链接
  window.open(url, '_blank')
}
