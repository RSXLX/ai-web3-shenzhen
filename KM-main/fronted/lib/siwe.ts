"use client"

/**
 * SIWE Login - Sign in with Ethereum
 * Uses challenge-based authentication flow
 *
 * 认证流程：
 * 1. 请求 nonce/challenge
 * 2. 用户钱包签名
 * 3. 后端验证签名并返回 JWT（设置到 HttpOnly cookie）
 */
export async function siweLogin(address: string, chainId: number): Promise<boolean> {
  if (!address) return false
  const w = (globalThis as any).ethereum
  if (!w) return false

  const ts = Date.now()
  const nonceResp = await fetch(
    `/api/auth/siwe/nonce?address=${encodeURIComponent(address)}&chain_id=${encodeURIComponent(String(chainId))}&ts=${ts}`,
    { cache: 'no-store', credentials: 'include' }
  )
  if (!nonceResp.ok) return false

  const nd = await nonceResp.json()
  const msg = (nd as any)?.data?.message || (nd as any)?.message
  const cid = (nd as any)?.data?.challenge_id || (nd as any)?.challenge_id
  if (!msg || !cid) return false

  const signature = await w.request({ method: 'personal_sign', params: [msg, address] })
  const v = await fetch('/api/auth/siwe/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ challenge_id: cid, address, signature }),
    cache: 'no-store',
    credentials: 'include'  // 确保浏览器处理 Set-Cookie 响应头
  })

  // 调试：检查响应头中的 Set-Cookie
  const setCookieHeader = v.headers.get('set-cookie')
  console.log('[SIWE client] verify response:', {
    ok: v.ok,
    status: v.status,
    setCookie: setCookieHeader ? 'present (but hidden from JS)' : 'NOT PRESENT',
    allHeaders: Object.fromEntries(v.headers.entries())
  })

  if (!v.ok) return false

  // 验证 Cookie 是否真正被设置
  // HttpOnly Cookie 无法通过 JS 读取，所以 document.cookie 不会显示 user_token
  console.log('[SIWE client] document.cookie after verify:', document.cookie)

  // 关键：立即发送一个测试请求来验证 Cookie 是否被浏览器发送
  try {
    const testResp = await fetch('/api/auth/check', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store'
    })
    const testData = await testResp.json().catch(() => ({}))
    console.log('[SIWE client] Cookie verification test:', {
      status: testResp.status,
      authenticated: testData?.authenticated,
      data: testData
    })
  } catch (e) {
    console.log('[SIWE client] Cookie verification test failed:', e)
  }

  // Cache auth state in localStorage for UI state management
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem('siwe_authed_address', address)
      localStorage.setItem('siwe_authed_chain', String(chainId))
      localStorage.setItem('siwe_authed_at', String(Date.now()))
    }
  } catch {}
  try {
    const res = await signIn('credentials', { message: msg, signature, challenge_id: cid, address, chain_id: chainId, redirect: false })
    if ((res as any)?.error) return false
    await fetch('/api/auth/session', { cache: 'no-store' })
    for (let i = 0; i < 3; i++) {
      const r = await fetch('/api/auth/session/exchange', { method: 'GET', cache: 'no-store' })
      if (r.ok) break
      await new Promise((res) => setTimeout(res, 300))
    }
  } catch {}
  return true
}

/**
 * Ensure user is authenticated with SIWE
 * Checks cached auth state first, then performs login if needed
 */
export async function ensureAuth(address: string, chainId: number, opts?: { force?: boolean }): Promise<boolean> {
  try {
    if (typeof window !== 'undefined') {
      const a = localStorage.getItem('siwe_authed_address') || ''
      const c = Number(localStorage.getItem('siwe_authed_chain') || '') || 0
      if (!opts?.force && a && a.toLowerCase() === address.toLowerCase() && c === chainId) return true
    }
  } catch {}
  return siweLogin(address, chainId)
}

/**
 * Check if current session is authenticated
 * Checks localStorage cache for SIWE auth state
 */
export async function checkAuth(): Promise<boolean> {
  try {
    if (typeof window === 'undefined') return false
    const address = localStorage.getItem('siwe_authed_address')
    const authedAt = Number(localStorage.getItem('siwe_authed_at') || '0')
    // Token expires after 24 hours
    const TOKEN_EXPIRY_MS = 24 * 60 * 60 * 1000
    if (address && authedAt && Date.now() - authedAt < TOKEN_EXPIRY_MS) {
      return true
    }
    return false
  } catch {
    return false
  }
}

/**
 * Clear authentication state (logout)
 */
export function clearAuth(): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('siwe_authed_address')
      localStorage.removeItem('siwe_authed_chain')
      localStorage.removeItem('siwe_authed_at')
      // Clear the user token cookie by setting it to expire
      // 需要同时清除带domain和不带domain的cookie以确保完全清除
      document.cookie = 'user_token=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax'
      // 清除带域名的cookie（生产环境）
      const host = window.location.hostname
      if (host.endsWith('.kmarket.xyz') || host === 'kmarket.xyz') {
        document.cookie = 'user_token=; Path=/; Domain=.kmarket.xyz; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax'
      } else if (host.endsWith('.kmarket.io') || host === 'kmarket.io') {
        document.cookie = 'user_token=; Path=/; Domain=.kmarket.io; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax'
      }
    }
  } catch {}
}
