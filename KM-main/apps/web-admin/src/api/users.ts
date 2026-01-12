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
