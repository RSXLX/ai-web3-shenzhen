import { SiweMessage } from "siwe"

export async function siweLogin(address: string, chainId: number): Promise<boolean> {
  if (!address) return false
  const w = (globalThis as any).ethereum
  if (!w) return false
  const ts = Date.now()
  const base = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1').replace(/\/+$/, '')
  const api = base.endsWith('/api/v1') ? base : `${base}/api/v1`
  const nonceResp = await fetch(`${api}/auth/siwe/nonce?address=${encodeURIComponent(address)}&chain_id=${encodeURIComponent(String(chainId))}&ts=${ts}`, { cache: 'no-store' })
  if (!nonceResp.ok) return false
  const nd = await nonceResp.json()
  const msg = (nd as any)?.data?.message || (nd as any)?.message
  const cid = (nd as any)?.data?.challenge_id || (nd as any)?.challenge_id
  const nonce = (nd as any)?.data?.nonce || (nd as any)?.nonce
  if (!msg || !cid) return false
  const signature = await w.request({ method: 'personal_sign', params: [msg, address] })
  const v = await fetch(`${api}/auth/siwe/verify`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ challenge_id: cid, address, signature }), cache: 'no-store' })
  if (!v.ok) return false
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem('siwe_authed_address', address)
      localStorage.setItem('siwe_authed_chain', String(chainId))
      localStorage.setItem('siwe_authed_at', String(Date.now()))
    }
  } catch {}
  try {
    const ex = await fetch(`${api}/auth/session/exchange`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address }), cache: 'no-store' })
    const ct = ex.headers.get('content-type') || ''
    const data = ct.includes('application/json') ? await ex.json() : await ex.text()
    const token = (data as any)?.data?.token || (data as any)?.token
    if (token && typeof window !== 'undefined') {
      try { localStorage.setItem('user_token', token) } catch {}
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