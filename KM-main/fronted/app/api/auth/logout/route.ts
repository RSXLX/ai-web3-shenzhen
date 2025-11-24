import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080'
  try { await fetch(`${backend}/api/v1/auth/logout`, { method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store' }) } catch {}

  // 提取域名用于Cookie清除 - 与login保持一致
  const host = req.headers.get('host') || ''
  let cookieDomain: string | undefined = undefined
  if (host.endsWith('.kmarket.xyz') || host === 'kmarket.xyz') {
    cookieDomain = '.kmarket.xyz'
  } else if (host.endsWith('.kmarket.io') || host === 'kmarket.io') {
    cookieDomain = '.kmarket.io'
  }

  const response = NextResponse.json({ success: true }, { status: 200 })

  // 清除Cookie - 需要匹配设置时的domain
  const cookieOptions: {
    path: string
    maxAge: number
    sameSite: 'lax' | 'strict' | 'none'
    httpOnly: boolean
    domain?: string
  } = {
    path: '/',
    maxAge: 0, // 立即过期
    sameSite: 'lax',
    httpOnly: true,
  }

  if (cookieDomain) {
    cookieOptions.domain = cookieDomain
  }

  response.cookies.set('user_token', '', cookieOptions)

  return response
}