import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { cookies } from "next/headers"

const tokenCache = new Map<string, { token: string; expires: number }>()

/**
 * 获取用户认证头信息
 * 从 HttpOnly cookie 中读取 user_token（由 SIWE verify 设置）
 */
export async function getAuthHeaders(): Promise<Record<string, string>> {
  const session = await getServerSession(authOptions as any)
  const address = (session as any)?.user?.address
  if (!address) return {}

  const ck = cookies().get("user_token")?.value
  if (ck) return { Authorization: `Bearer ${ck}` }

  const cached = tokenCache.get(address)
  if (cached && cached.expires > Date.now()) {
    return { Authorization: `Bearer ${cached.token}` }
  }

  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8080"
  const resp = await fetch(`${backend}/api/v1/auth/session/exchange`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ address }),
  })
  const ct = resp.headers.get("content-type") || ""
  const data = ct.includes("application/json") ? await resp.json() : { token: await resp.text() }
  const token = (data as any)?.data?.token || (data as any)?.token
  if (token) {
    tokenCache.set(address, { token, expires: Date.now() + 5 * 60 * 1000 })
    return { Authorization: `Bearer ${token}` }
  }
  return {}
}