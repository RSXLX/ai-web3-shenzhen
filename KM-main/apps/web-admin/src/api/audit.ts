import { get } from './index'
import type { PaginatedData } from './index'

export interface AuditLog {
  id: number
  actor_id: number
  action: string
  resource: string
  resource_id: number | null
  payload: unknown
  created_at: string
}

interface AuditQuery {
  page?: number
  limit?: number
  actor?: number
  resource?: string
  date_begin?: string
  date_end?: string
}

export function getAuditLogs(query: AuditQuery = {}) {
  return get<PaginatedData<AuditLog>>('/admin/audit', { params: query })
}
