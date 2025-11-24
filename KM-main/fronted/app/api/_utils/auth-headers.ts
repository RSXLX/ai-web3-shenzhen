import { cookies } from "next/headers"

/**
 * 获取用户认证头信息
 * 从 HttpOnly cookie 中读取 user_token（由 SIWE verify 设置）
 */
export async function getAuthHeaders(): Promise<Record<string, string>> {
  const cookieStore = await cookies()
  const token = cookieStore.get("user_token")?.value
  return token ? { Authorization: `Bearer ${token}` } : {}
}