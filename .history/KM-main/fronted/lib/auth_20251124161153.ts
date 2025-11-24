import Credentials from "next-auth/providers/credentials"
import type { NextAuthOptions } from "next-auth"

export const authOptions: NextAuthOptions = {
  providers: [
    Credentials({
      name: "siwe",
      credentials: { message: {}, signature: {}, challenge_id: {}, address: {}, chain_id: {} },
      authorize: async (credentials, req) => {
        if (!credentials) return null
        const msg = (credentials as any).message
        const sig = (credentials as any).signature
        const cidRaw = (credentials as any).challenge_id
        const addr = String((credentials as any).address || "")
        const chainIdRaw = (credentials as any).chain_id
        if (!msg || !sig) return null
        const cid = Number(cidRaw || 0)
        if (!cid || !addr) return null
        const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8080/api/v1"
        const base = apiBase.replace(/\/+$/, "").endsWith("/api/v1") ? apiBase.replace(/\/+$/, "") : `${apiBase.replace(/\/+$/, "")}/api/v1`
        const resp = await fetch(`${base}/auth/siwe/verify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ challenge_id: cid, address: addr, signature: sig }) })
        if (!resp.ok) return null
        const chainId = chainIdRaw ? String(chainIdRaw) : ""
        return { id: addr, address: addr, chainId }
      },
    }),
  ],
  session: { strategy: "jwt" },
  callbacks: {
    jwt: async ({ token, user }) => {
      if (user) {
        ;(token as any).address = (user as any).address
        ;(token as any).chainId = (user as any).chainId
      }
      return token
    },
    session: async ({ session, token }) => {
      ;(session as any).user = (session as any).user || {}
      ;(session as any).user.address = (token as any).address
      ;(session as any).user.chainId = (token as any).chainId
      ;(session as any).exchangeReady = !!(token as any).address
      return session
    },
  },
}