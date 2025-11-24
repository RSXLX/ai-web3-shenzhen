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

  console.log('[SIWE verify] Backend response:', { ok: resp.ok, status: resp.status, success: (data as any)?.success, hasToken: !!(data as any)?.data?.token })

  if (resp.ok && (data as any)?.success) {
    const token = (data as any)?.data?.token
    if (token) {
      // 根据请求协议判断是否需要 Secure 标记
      // 这比依赖 NODE_ENV 更可靠
      const isSecure = req.url.startsWith('https://') || req.headers.get('x-forwarded-proto') === 'https'
      console.log('[SIWE verify] Setting cookie, isSecure:', isSecure, 'url:', req.url)

      const response = NextResponse.json(data, { status: 200 })
      response.cookies.set('user_token', token, {
        path: '/',
        maxAge: 86400, // 24 hours
        sameSite: 'lax',
        httpOnly: true,
        secure: isSecure,
      })
      return response
    }
  }
  return NextResponse.json(data, { status: resp.status })
}