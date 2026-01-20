import { NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest) {
  const token = req.headers.get('authorization') || ''
  const body = await req.json().catch(() => ({}))
  const origin = process.env.NEXT_PUBLIC_BACKEND_ORIGIN || 'http://127.0.0.1:8080'
  const resp = await fetch(`${origin}/api/v1/admin/nba/simulate-market`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: token } : {}) },
    body: JSON.stringify(body)
  })
  const data = await resp.json().catch(() => ({}))
  return NextResponse.json(data, { status: resp.status })
}