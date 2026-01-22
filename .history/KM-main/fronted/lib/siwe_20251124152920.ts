import { SiweMessage } from "siwe"
import { signIn } from "next-auth/react"

export async function siweLogin(address: string, chainId: number): Promise<boolean> {
  if (!address) return false
  const w = (globalThis as any).ethereum
  if (!w) return false
  const ts = Date.now()
  const nonceResp = await fetch(`/api/auth/siwe/nonce?address=${encodeURIComponent(address)}&chain_id=${encodeURIComponent(String(chainId))}&ts=${ts}`, { cache: 'no-store' })
  if (!nonceResp.ok) return false
  const nd = await nonceResp.json()
  const msg = (nd as any)?.data?.message || (nd as any)?.message
  const cid = (nd as any)?.data?.challenge_id || (nd as any)?.challenge_id
  const nonce = (nd as any)?.data?.nonce || (nd as any)?.nonce
  if (!msg || !cid) return false
  const signature = await w.request({ method: 'personal_sign', params: [msg, address] })
  const v = await fetch('/api/auth/siwe/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ challenge_id: cid, address, signature }), cache: 'no-store' })
  if (!v.ok) return false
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
