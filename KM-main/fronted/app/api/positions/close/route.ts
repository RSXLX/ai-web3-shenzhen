import { NextRequest, NextResponse } from 'next/server'
import { apiClient } from '@/lib/apiClient'

export const dynamic = 'force-dynamic'

function getBackendBase() {
  return process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1'
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({} as any))
    const url = new URL(req.url)
    let positionId: number | undefined = body?.position_id
    let walletAddress: string | undefined = body?.wallet_address
    let closePrice: number | null | undefined = body?.close_price
    if (!positionId) {
      const q = url.searchParams.get('position_id')
      positionId = q ? Number(q) : undefined
    }
    if (!walletAddress) {
      const q = url.searchParams.get('wallet_address')
      walletAddress = q ? String(q) : undefined
    }
    if (closePrice == null) {
      const q = url.searchParams.get('close_price')
      closePrice = q != null ? Number(q) : null
    }
    if (!positionId || !walletAddress) {
      return NextResponse.json({ ok: false, error: 'position_id and wallet_address required' }, { status: 400 })
    }
    const base = getBackendBase()
    const resp = await apiClient.post(`${base}/compat/positions/close`, { position_id: positionId, wallet_address: walletAddress, close_price: closePrice }, { timeoutMs: 30000, dedup: false })
    const data = resp?.data ?? resp
    return NextResponse.json({ ok: true, data })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'INTERNAL' }, { status: 500 })
  }
}