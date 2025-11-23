import type { NextRequest } from 'next/server'
import { getAuthHeaders } from '@/app/api/_utils/auth-headers'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080'
  const address = new URL(req.url).searchParams.get('address')
  if (!address) {
    return new Response(JSON.stringify({ ok: false, error: 'missing_address' }), { status: 400, headers: { 'content-type': 'application/json' } })
  }
  const auth = await getAuthHeaders()
  const resp = await fetch(`${backend}/api/v1/wallets/${address}/kmark_balance`, { headers: { ...auth } })
  const ct = resp.headers.get('content-type') || ''
  const data = ct.includes('application/json') ? await resp.json() : { error: await resp.text() }
  return new Response(JSON.stringify(data), { status: resp.status, headers: { 'content-type': 'application/json' } })
}