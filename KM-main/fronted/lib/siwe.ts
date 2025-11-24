"use client"

import { SiweMessage } from "siwe"
import { signIn } from "next-auth/react"

/**
 * SIWE Login - Sign in with Ethereum
 * Uses challenge-based authentication flow
 */
export async function siweLogin(address: string, chainId: number): Promise<boolean> {
  if (!address) return false
  const w = (globalThis as any).ethereum
  if (!w) return false

  const ts = Date.now()
  const nonceResp = await fetch(
    `/api/auth/siwe/nonce?address=${encodeURIComponent(address)}&chain_id=${encodeURIComponent(String(chainId))}&ts=${ts}`,
    { cache: 'no-store' }
  )
  if (!nonceResp.ok) return false

  const nd = await nonceResp.json()
  const msg = (nd as any)?.data?.message || (nd as any)?.message
  const cid = (nd as any)?.data?.challenge_id || (nd as any)?.challenge_id
  const nonce = (nd as any)?.data?.nonce || (nd as any)?.nonce
  if (!msg || !cid) return false

  const signature = await w.request({ method: 'personal_sign', params: [msg, address] })
  const v = await fetch('/api/auth/siwe/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ challenge_id: cid, address, signature }),
    cache: 'no-store'
  })
  if (!v.ok) return false

  // Cache auth state in localStorage
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem('siwe_authed_address', address)
      localStorage.setItem('siwe_authed_chain', String(chainId))
      localStorage.setItem('siwe_authed_at', String(Date.now()))
    }
  } catch {}

  // Update NextAuth session
  try {
    await signIn('credentials', { message: msg, signature, redirect: false })
    await fetch('/api/auth/session?update=1', { cache: 'no-store' })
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
 */
export async function checkAuth(): Promise<boolean> {
  try {
    const res = await fetch('/api/auth/session', { credentials: 'include' })
    if (!res.ok) return false
    const session = await res.json()
    return !!(session?.user?.address)
  } catch {
    return false
  }
}
