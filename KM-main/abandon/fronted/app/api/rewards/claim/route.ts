import type { NextRequest } from 'next/server'
import { getAuthHeaders } from '@/app/api/_utils/auth-headers'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080'
  const body = await req.json().catch(() => ({}))
  const auth = await getAuthHeaders()
  const resp = await fetch(`${backend}/api/v1/rewards/claim`, { method: 'POST', headers: { 'content-type': 'application/json', ...auth }, body: JSON.stringify(body) })
  const ct = resp.headers.get('content-type') || ''
  const data = ct.includes('application/json') ? await resp.json() : { error: await resp.text() }
  return new Response(JSON.stringify(data), { status: resp.status, headers: { 'content-type': 'application/json' } })
}