import { get, post } from './index'
import type { PaginatedData } from './index'
import type { Order } from '@/types/order'

interface OrdersQuery {
  page?: number
  limit?: number
  status?: string
  market_id?: number
  user_id?: number
  date_begin?: string
  date_end?: string
}

export function getOrders(query: OrdersQuery = {}) {
  return get<PaginatedData<Order>>('/admin/orders', { params: query })
}

export function getOrderDetail(id: number) {
  return get<Order>(`/admin/orders/${id}`)
}

export function cancelOrder(id: number, reason: string) {
  return post<void>(`/admin/orders/${id}/cancel`, { reason })
}

export function settleOrder(id: number, result: string) {
  return post<void>(`/admin/orders/${id}/settle`, { result })
}
