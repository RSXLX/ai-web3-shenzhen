import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

function getBackendBase() {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1'
  return base.replace(/\/$/, '')
}

async function fetchWithTimeout(url: string, init: RequestInit & { timeoutMs?: number } = {}) {
  const { timeoutMs = 8000, ...rest } = init
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const resp = await fetch(url, { ...rest, signal: controller.signal })
    return resp
  } finally {
    clearTimeout(timer)
  }
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url)
    const walletAddress = url.searchParams.get('wallet_address')
    if (!walletAddress) {
      return NextResponse.json({ ok: false, error: 'wallet_address is required' }, { status: 400 })
    }

    const base = getBackendBase()
    const resp = await fetchWithTimeout(`${base}/leaderboard/${encodeURIComponent(walletAddress)}`, { cache: 'no-store', timeoutMs: 8000 })
    const ct = resp.headers.get('content-type') || ''
    let raw: any = null
    try {
      raw = ct.includes('application/json') ? await resp.json() : await resp.text()
    } catch {
      raw = null
    }
    if (!resp.ok) {
      if (resp.status === 404) {
        return NextResponse.json({ ok: true, row: { rank: 0, address: walletAddress, username: null, dollar_score: '0', ref_score: '0', pts_score: '0', multiplier: 1.0, total: '0' } }, { status: 200 })
      }
      const msg = typeof raw === 'string' ? raw : raw?.error || 'Backend error'
      return NextResponse.json({ ok: false, error: msg }, { status: resp.status })
    }
    const data = raw?.data ?? raw ?? {}
    return NextResponse.json({ ok: true, row: data })
  } catch (error) {
    return NextResponse.json({ ok: false, error: 'Internal server error' }, { status: 500 })
  }
}