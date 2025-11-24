import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  console.log('[SIWE verify] === Route handler started ===')

  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080'
  console.log('[SIWE verify] Backend URL:', backend)

  const body = await req.json()
  console.log('[SIWE verify] Request body keys:', Object.keys(body))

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
      // 生产环境强制使用HTTPS；同时检查多种HTTPS标识
      const isSecure = forwardedProto === 'https' ||
                       isProductionDomain ||
                       req.url.startsWith('https://') ||
                       req.headers.get('x-forwarded-ssl') === 'on'

      // 提取域名用于Cookie设置 - 支持子域共享
      // 对于 a.kmarket.xyz 设置为 .kmarket.xyz 以支持子域
      let cookieDomain: string | undefined = undefined
      if (host.endsWith('.kmarket.xyz') || host === 'kmarket.xyz') {
        cookieDomain = '.kmarket.xyz'
      } else if (host.endsWith('.kmarket.io') || host === 'kmarket.io') {
        cookieDomain = '.kmarket.io'
      }
      // 开发环境（localhost）不设置domain

      console.log('[SIWE verify] Cookie config:', {
        isSecure,
        forwardedProto,
        host,
        isProductionDomain,
        cookieDomain,
        reqUrl: req.url,
        tokenLength: token.length
      })

      // 构建 Set-Cookie 字符串 - 手动设置以确保响应头正确发送
      const cookieParts = [
        `user_token=${token}`,
        'Path=/',
        'Max-Age=86400',
        'HttpOnly',
        'SameSite=Lax',
      ]
      if (isSecure) {
        cookieParts.push('Secure')
      }
      if (cookieDomain) {
        cookieParts.push(`Domain=${cookieDomain}`)
      }
      const cookieString = cookieParts.join('; ')

      console.log('[SIWE verify] Setting cookie string:', cookieString)

      // 使用 Headers 构造响应，确保 Set-Cookie 被正确发送
      const response = new Response(JSON.stringify(data), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': cookieString,
        },
      })

      // 调试：打印响应头，确认 Set-Cookie 被添加
      console.log('[SIWE verify] Response headers after cookie set:', {
        'set-cookie': response.headers.get('set-cookie'),
        allHeaders: Object.fromEntries(response.headers.entries())
      })

      return response
    }
  }
  return NextResponse.json(data, { status: resp.status })
}