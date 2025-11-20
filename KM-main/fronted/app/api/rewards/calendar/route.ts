import type { NextRequest } from 'next/server'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080'
  const token = req.cookies.get('user_token')?.value
  const resp = await fetch(`${backend}/api/v1/rewards/calendar`, {
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  })
  const ct = resp.headers.get('content-type') || ''
  const data = ct.includes('application/json') ? await resp.json() : { error: await resp.text() }
  return new Response(JSON.stringify(data), { status: resp.status, headers: { 'content-type': 'application/json' } })
}