import { NextRequest, NextResponse } from 'next/server'
import { apiClient } from '@/lib/apiClient'
import { getAuthHeaders } from '@/app/api/_utils/auth-headers'

export const dynamic = 'force-dynamic'

function getBackendBase() {
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL
  if (!raw || raw.length === 0) return 'http://localhost:8080/api/v1'
  const trimmed = raw.replace(/\/+$/, '')
  return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url)
    const walletAddress = url.searchParams.get('wallet_address')
    const status = url.searchParams.get('status') || undefined
    const fixtureId = url.searchParams.get('fixture_id') || undefined
    const page = parseInt(url.searchParams.get('page') || '1')
    const limit = Math.min(parseInt(url.searchParams.get('limit') || '50'), 100)
    if (!walletAddress) {
      return NextResponse.json({ ok: false, error: 'wallet_address is required' }, { status: 400 })
    }
    const base = getBackendBase()
    const qs = new URLSearchParams({ page: String(page), limit: String(limit) })
    if (status) qs.append('status', status)
    if (fixtureId) qs.append('fixture_id', fixtureId)
    try {
      const headers = await getAuthHeaders()
      const raw: any = await apiClient.get(`${base}/compat/users/${encodeURIComponent(walletAddress)}/positions`, { query: Object.fromEntries(qs.entries()), timeoutMs: 10000, headers: headers || {} })
      const data = raw?.data ?? raw ?? {}
      const positions = data?.positions ?? []
      const total = Number(data?.pagination?.total ?? positions.length)
      return NextResponse.json({ ok: true, positions, pagination: { page, limit, total, total_pages: Math.ceil(total / limit) } })
    } catch (e: any) {
      const status = e?.status || 500
      const raw = e?.raw
      const msg = typeof raw === 'string' ? raw : raw?.error || e?.message || 'Backend error'
      if (status === 404) {
        return NextResponse.json({ ok: true, positions: [], pagination: { page, limit, total: 0, total_pages: 0 } }, { status: 200 })
      }
      return NextResponse.json({ ok: false, error: msg }, { status })
    }
  } catch (e: any) {
    console.error('[api/v1/positions] proxy GET error:', e)
    return NextResponse.json({ ok: false, error: e?.message || 'Internal error' }, { status: 500 })
  }
}

