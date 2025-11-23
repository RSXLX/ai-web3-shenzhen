import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

function getBackendBase() {
  return process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1'
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url)
    const page = url.searchParams.get('page') || '1'
    const limit = url.searchParams.get('limit') || '50'

    const base = getBackendBase()
    const resp = await fetch(`${base}/leaderboard?page=${encodeURIComponent(page)}&limit=${encodeURIComponent(limit)}`, { cache: 'no-store' })
    const ct = resp.headers.get('content-type') || ''
    let raw: any = null
    try {
      raw = ct.includes('application/json') ? await resp.json() : await resp.text()
    } catch {
      raw = null
    }
    if (!resp.ok) {
      const msg = typeof raw === 'string' ? raw : raw?.error || 'Backend error'
      return NextResponse.json({ ok: false, error: msg }, { status: resp.status })
    }
    const data = raw?.data ?? raw ?? {}
    const items = data?.items ?? []
    return NextResponse.json({ ok: true, items, page: Number(page), limit: Number(limit) })
  } catch (error) {
    return NextResponse.json({ ok: false, error: 'Internal server error' }, { status: 500 })
  }
}