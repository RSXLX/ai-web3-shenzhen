import type { NextRequest } from 'next/server'

export const runtime = 'nodejs'

export async function POST(_req: NextRequest) {
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080'
  try { await fetch(`${backend}/api/v1/auth/logout`, { method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store' }) } catch {}
  return new Response(JSON.stringify({ success: true }), { status: 200, headers: { 'content-type': 'application/json', 'set-cookie': `user_token=; Path=/; Max-Age=0; SameSite=Lax; HttpOnly` } })
}