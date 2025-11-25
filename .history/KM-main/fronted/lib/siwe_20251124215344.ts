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
  const qs = new URLSearchParams({ address, chain_id: String(chainId), ts: String(ts) }).toString()
  const nonceResp = await fetch(`/api/auth/siwe/nonce?${qs}`, { method: 'GET', cache: 'no-store' })
  const ct = nonceResp.headers.get('content-type') || ''
  const nonce = ct.includes('application/json') ? await nonceResp.json() : { error: await nonceResp.text() }
  const msg = (nonce as any)?.data?.message || (nonce as any)?.message
  const cid = (nonce as any)?.data?.challenge_id || (nonce as any)?.challenge_id
  if (!msg || !cid) return false
  const signature = await w.request({ method: 'personal_sign', params: [msg, address] })
  const verifyResp = await fetch('/api/auth/siwe/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ challenge_id: cid, address, signature }),
    cache: 'no-store',
  })
  const verifyCt = verifyResp.headers.get('content-type') || ''
  const verifyData = verifyCt.includes('application/json') ? await verifyResp.json() : { error: await verifyResp.text() }
  if (!verifyResp.ok || !(verifyData as any)?.success) return false
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem('siwe_authed_address', address)
      localStorage.setItem('siwe_authed_chain', String(chainId))
      localStorage.setItem('siwe_authed_at', String(Date.now()))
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
