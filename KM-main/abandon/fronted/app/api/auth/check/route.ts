import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'

export const runtime = 'nodejs'

/**
 * Cookie 验证端点
 * 用于调试和验证 user_token Cookie 是否正确设置
 */
export async function GET() {
  const cookieStore = await cookies()
  const allCookies = cookieStore.getAll()
  const userToken = cookieStore.get('user_token')?.value

  console.log('[auth/check] All cookies:', allCookies.map(c => c.name))
  console.log('[auth/check] user_token exists:', !!userToken)
  console.log('[auth/check] user_token length:', userToken?.length || 0)

  return NextResponse.json({
    authenticated: !!userToken,
    tokenExists: !!userToken,
    tokenLength: userToken?.length || 0,
    cookieNames: allCookies.map(c => c.name),
    timestamp: Date.now()
  })
}
