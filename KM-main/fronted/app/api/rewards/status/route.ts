import type { NextRequest } from 'next/server'
import { getAuthHeaders } from '@/app/api/_utils/auth-headers'
import { cookies } from 'next/headers'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080'

  // 调试：打印所有 cookies
  const cookieStore = await cookies()
  const allCookies = cookieStore.getAll()
  console.log('[rewards/status] All cookies:', allCookies.map(c => c.name))
  console.log('[rewards/status] user_token exists:', !!cookieStore.get('user_token')?.value)

  const auth = await getAuthHeaders()
  console.log('[rewards/status] Auth headers:', { hasAuth: !!auth.Authorization })

  const resp = await fetch(`${backend}/api/v1/rewards/status`, { headers: { ...auth } })
  const ct = resp.headers.get('content-type') || ''
  const data = ct.includes('application/json') ? await resp.json() : { error: await resp.text() }
  return new Response(JSON.stringify(data), { status: resp.status, headers: { 'content-type': 'application/json' } })
}