import Credentials from "next-auth/providers/credentials"
import type { NextAuthOptions } from "next-auth"
import { SiweMessage } from "siwe"

export const authOptions: NextAuthOptions = {
  providers: [
    Credentials({
      name: "siwe",
      credentials: { message: {}, signature: {} },
      authorize: async (credentials, req) => {
        if (!credentials) return null
        const message = (credentials as any).message
        const signature = (credentials as any).signature
        if (!message || !signature) return null
        const siwe = new SiweMessage(message)
        const cookieStore = (req as any).cookies
        const nonce = cookieStore?.get?.("siwe_nonce")?.value
        const domain = process.env.SIWE_DOMAIN || new URL(process.env.NEXTAUTH_URL || "http://localhost:3000").host
        const result = await siwe.verify({ signature, domain, nonce })
        if (!result.success) return null
        return { id: siwe.address, address: siwe.address, chainId: String((siwe as any).chainId || "") }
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