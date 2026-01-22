import type { NextRequest } from 'next/server'
import { cookies } from 'next/headers'
import { apiClient } from '@/lib/apiClient'

export const runtime = 'nodejs'

function getBackendBase(): string {
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1'
  const trimmed = raw.replace(/\/+$/, '')
  return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`
}

function buildAdminHeaders(req: NextRequest): Record<string, string> {
  const ck = cookies().get('admin_token')?.value
  const hdr = req.headers.get('authorization') || ''
  const out: Record<string, string> = { 'content-type': 'application/json', accept: 'application/json' }
  if (ck) out['authorization'] = `Bearer ${ck}`
  else if (hdr) out['authorization'] = hdr
  return out
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({} as any))
    const marketId = Number(body?.marketId)
    const statusRaw = body?.newStatus
    if (!marketId || statusRaw === undefined) {
      return new Response(JSON.stringify({ success: false, error: { message: '参数不完整' } }), { status: 400, headers: { 'content-type': 'application/json' } })
    }
    const statusStr = typeof statusRaw === 'string'
      ? statusRaw
      : String(statusRaw) === '0' ? 'pending'
      : String(statusRaw) === '1' ? 'active'
      : String(statusRaw) === '2' ? 'cancelled'
      : String(statusRaw) === '3' ? 'settled'
      : ''
    if (!statusStr) {
      return new Response(JSON.stringify({ success: false, error: { message: 'invalid newStatus' } }), { status: 400, headers: { 'content-type': 'application/json' } })
    }

    const base = getBackendBase()
    const headers = buildAdminHeaders(req)
    const resp = await apiClient.put(`${base}/admin/onchain/markets/${marketId}/status`, { new_status: statusStr }, { headers, timeoutMs: 60000, dedup: false })
    const data = resp?.data ?? resp
    return new Response(JSON.stringify({ success: true, data }), { status: 200, headers: { 'content-type': 'application/json' } })
  } catch (e: any) {
    const message = e?.message || '更新状态失败'
    const status = (e as any)?.status || 500
    const raw = (e as any)?.raw
    const errMsg = typeof raw === 'string' ? raw : raw?.error || message
    return new Response(JSON.stringify({ success: false, error: { message: errMsg } }), { status, headers: { 'content-type': 'application/json' } })
  }
}