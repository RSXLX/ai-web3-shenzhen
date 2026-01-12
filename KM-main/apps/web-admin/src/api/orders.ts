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
  const params: any = { ...query }
  // Backend might expect ISO datetime for date_begin/date_end
  if (params.date_begin && !params.date_begin.includes('T')) params.date_begin = `${params.date_begin}T00:00:00Z`
  if (params.date_end && !params.date_end.includes('T')) params.date_end = `${params.date_end}T23:59:59Z`
  
  return get<PaginatedData<Order>>('/admin/orders', { params })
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
