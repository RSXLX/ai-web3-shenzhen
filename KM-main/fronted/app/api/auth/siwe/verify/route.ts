import { NextRequest, NextResponse } from 'next/server'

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
  if (resp.ok && (data as any)?.success) {
    const token = (data as any)?.data?.token
    if (token) {
      // 使用 NextResponse 正确设置 Cookie
      const isProduction = process.env.NODE_ENV === 'production'
      const response = NextResponse.json(data, { status: 200 })
      response.cookies.set('user_token', token, {
        path: '/',
        maxAge: 86400, // 24 hours
        sameSite: 'lax',
        httpOnly: true,
        secure: isProduction,
      })
      return response
    }
  }
  return NextResponse.json(data, { status: resp.status })
}