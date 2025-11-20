import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

export async function getAuthHeaders(): Promise<Record<string, string>> {
  const session = await getServerSession(authOptions as any)
  const address = (session as any)?.user?.address
  if (!address) return {}
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8080"
  const resp = await fetch(`${backend}/api/v1/auth/session/exchange`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ address }),
  })
  const ct = resp.headers.get("content-type") || ""
  const data = ct.includes("application/json") ? await resp.json() : { token: await resp.text() }
  const token = (data as any)?.data?.token || (data as any)?.token
  return token ? { Authorization: `Bearer ${token}` } : {}
}