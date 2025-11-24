import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

export const runtime = "nodejs"

export async function GET() {
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8080"
  const session = await getServerSession(authOptions as any)
  const address = (session as any)?.user?.address
  if (!address) return new Response(JSON.stringify({ success: false, error: { code: "no_session" } }), { status: 401, headers: { "content-type": "application/json" } })
  const resp = await fetch(`${backend}/api/v1/auth/session/exchange`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address }) })
  const ct = resp.headers.get("content-type") || ""
  const data = ct.includes("application/json") ? await resp.json() : { token: await resp.text() }
  const token = (data as any)?.data?.token || (data as any)?.token
  if (!resp.ok || !token) return new Response(JSON.stringify(data), { status: resp.status, headers: { "content-type": "application/json" } })
  return new Response(JSON.stringify({ success: true, data: { token } }), { status: 200, headers: { "content-type": "application/json", "set-cookie": `user_token=${token}; Path=/; Max-Age=3600; SameSite=Lax; HttpOnly` } })
}