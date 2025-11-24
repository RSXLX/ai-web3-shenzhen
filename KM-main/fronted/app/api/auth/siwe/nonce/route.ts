import type { NextRequest } from "next/server"

export const runtime = "nodejs"

export async function GET(req: NextRequest) {
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8080"
  const url = new URL(req.url)
  const address = url.searchParams.get("address") || ""
  const chainId = url.searchParams.get("chain_id") || ""
  const ts = Date.now()
  const qs = new URLSearchParams({ address, chain_id: chainId, ts: String(ts) }).toString()
  const resp = await fetch(`${backend}/api/v1/auth/siwe/nonce?${qs}`, { cache: "no-store" })
  const ct = resp.headers.get("content-type") || ""
  const data = ct.includes("application/json") ? await resp.json() : { error: await resp.text() }
  const nonce = (data as any)?.data?.nonce || (data as any)?.nonce || ""
  const body = JSON.stringify(data)
  const headers: Record<string, string> = { "content-type": "application/json" }
  if (nonce && typeof nonce === "string" && nonce.length > 0) {
    headers["set-cookie"] = `siwe_nonce=${nonce}; Path=/; Max-Age=600; SameSite=Lax; HttpOnly`
  }
  return new Response(body, { status: resp.status, headers })
}