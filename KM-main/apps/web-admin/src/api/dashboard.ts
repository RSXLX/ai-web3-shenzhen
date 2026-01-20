import { get } from './index'

export interface DashboardStats {
  total_users: number
  total_orders: number
  active_markets: number
  total_volume: number
  pending_orders: number
  pending_markets: number
}

export interface PendingOrder {
  id: number
  user_id: number
  amount: number
  created_at: string
}

export interface PendingMarket {
  id: number
  home_team: string
  away_team: string
  game_time: string
}

export interface OrderTrend {
  date: string
  count: number
  volume: number
}

export interface MarketDistribution {
  sport: string
  count: number
}

export function getDashboardStats() {
  return get<DashboardStats>('/admin/dashboard/stats')
}

export function getPendingOrders() {
  return get<PendingOrder[]>('/admin/dashboard/pending-orders')
}

export function getPendingMarkets() {
  return get<PendingMarket[]>('/admin/dashboard/pending-markets')
}

export function getOrderTrends(days: number = 7) {
  return get<OrderTrend[]>('/admin/dashboard/order-trends', { params: { days } })
}

export function getMarketDistribution() {
  return get<MarketDistribution[]>('/admin/dashboard/market-distribution')
}
