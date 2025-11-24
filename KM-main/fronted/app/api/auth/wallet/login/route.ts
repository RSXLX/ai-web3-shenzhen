import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080'
  const body = await req.json()
  const resp = await fetch(`${backend}/api/v1/auth/wallet/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const ct = resp.headers.get('content-type') || ''
  const data = ct.includes('application/json') ? await resp.json() : { error: await resp.text() }
  if (resp.ok && (data as any)?.success) {
    const token = (data as any)?.data?.token
    if (token) {
      // 提取域名用于Cookie设置 - 与SIWE verify保持一致
      const forwardedProto = req.headers.get('x-forwarded-proto')
      const host = req.headers.get('host') || ''
      const isProductionDomain = host.includes('kmarket.xyz') || host.includes('kmarket.io')
      const isSecure = forwardedProto === 'https' ||
                       isProductionDomain ||
                       req.url.startsWith('https://') ||
                       req.headers.get('x-forwarded-ssl') === 'on'

      let cookieDomain: string | undefined = undefined
      if (host.endsWith('.kmarket.xyz') || host === 'kmarket.xyz') {
        cookieDomain = '.kmarket.xyz'
      } else if (host.endsWith('.kmarket.io') || host === 'kmarket.io') {
        cookieDomain = '.kmarket.io'
      }

      const response = NextResponse.json(data, { status: 200 })

      const cookieOptions: {
        path: string
        maxAge: number
        sameSite: 'lax' | 'strict' | 'none'
        httpOnly: boolean
        secure: boolean
        domain?: string
      } = {
        path: '/',
        maxAge: 86400,
        sameSite: 'lax',
        httpOnly: true,
        secure: isSecure,
      }

      if (cookieDomain) {
        cookieOptions.domain = cookieDomain
      }

      response.cookies.set('user_token', token, cookieOptions)

      return response
    }
  }
  return NextResponse.json(data, { status: resp.status })
}