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
  if (resp.ok && (data as any)?.success) {
    const token = (data as any)?.data?.token
    if (token) {
      // 根据环境决定是否添加 Secure 标记（HTTPS 环境必须）
      const isProduction = process.env.NODE_ENV === 'production'
      const secureFlag = isProduction ? '; Secure' : ''
      return new Response(JSON.stringify(data), {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'set-cookie': `user_token=${token}; Path=/; Max-Age=86400; SameSite=Lax; HttpOnly${secureFlag}`,
        },
      })
    }
  }
  return new Response(JSON.stringify(data), { status: resp.status, headers: { 'content-type': 'application/json' } })
}