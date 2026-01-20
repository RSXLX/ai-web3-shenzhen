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
    const title: string = body?.title || ''
    const optionA: string = body?.optionA || ''
    const optionB: string = body?.optionB || ''
    const startTimeRaw: number = Number(body?.startTime || 0)
    const endTimeRaw: number = Number(body?.endTime || 0)
    const minDur = 300
    const nowSec = Math.floor(Date.now() / 1000)
    const startTime: number = Math.max(startTimeRaw, nowSec + 60)
    const endTime: number = Math.max(endTimeRaw, startTime + minDur)
    if (!title || !optionA || !optionB || !startTime || !endTime) {
      return new Response(JSON.stringify({ success: false, error: { message: '参数不完整' } }), { status: 400, headers: { 'content-type': 'application/json' } })
    }

    const base = getBackendBase()
    const headers = buildAdminHeaders(req)
    const payload = { title, option_a: optionA, option_b: optionB, start_time: startTime, end_time: endTime }
    const resp = await apiClient.post(`${base}/admin/onchain/markets/create`, payload, { headers, timeoutMs: 60000, dedup: false })
    const data = resp?.data ?? resp
    return new Response(JSON.stringify({ success: true, data }), { status: 200, headers: { 'content-type': 'application/json' } })
  } catch (e: any) {
    const status = (e as any)?.status || 500
    const raw = (e as any)?.raw
    const message = typeof raw === 'string' ? raw : raw?.error || (e?.message || '创建失败')
    return new Response(JSON.stringify({ success: false, error: { message } }), { status, headers: { 'content-type': 'application/json' } })
  }
}