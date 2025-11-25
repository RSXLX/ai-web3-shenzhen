import type { NextRequest } from 'next/server'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080'
  const body = await req.json()
  const resp = await fetch(`${backend}/api/v1/auth/siwe/verify`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const ct = resp.headers.get('content-type') || ''
  const data = ct.includes('application/json') ? await resp.json() : { error: await resp.text() }
  const status = resp.ok ? 200 : resp.status
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
}