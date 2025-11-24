import type { NextRequest } from 'next/server'
import { cookies } from 'next/headers'

export const runtime = 'nodejs'

function decodeClaims(t: string): any | null {
  try {
    const p = t.split('.')[1]
    const s = Buffer.from(p.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
    return JSON.parse(s)
  } catch {
    return null
  }
}

export async function GET(_req: NextRequest) {
  const c = await cookies()
  const t = c.get('user_token')?.value || ''
  const hdr = t ? `Bearer ${t}` : ''
  const claims = t ? decodeClaims(t) : null
  const data = {
    user_token_present: !!t,
    authorization_header: hdr || null,
    jwt_claims: claims,
    cookies: { names: c.getAll().map((x) => x.name), user_token_len: t.length },
  }
  return new Response(JSON.stringify({ success: true, data }), { status: 200, headers: { 'content-type': 'application/json' } })
}