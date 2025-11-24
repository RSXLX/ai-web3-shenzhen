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
      // 优先检查 x-forwarded-proto 头（反向代理设置）
      // 然后检查 host 头是否包含生产域名
      // 最后检查 req.url
      const forwardedProto = req.headers.get('x-forwarded-proto')
      const host = req.headers.get('host') || ''
      const isProductionDomain = host.includes('kmarket.xyz') || host.includes('kmarket.io')
      const isSecure = forwardedProto === 'https' || isProductionDomain || req.url.startsWith('https://')

      console.log('[SIWE verify] Cookie config:', {
        isSecure,
        forwardedProto,
        host,
        isProductionDomain,
        reqUrl: req.url,
        tokenLength: token.length
      })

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