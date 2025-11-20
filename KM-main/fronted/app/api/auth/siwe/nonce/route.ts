import type { NextRequest } from "next/server"

export const runtime = "nodejs"

function randomNonce(len = 16) {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789"
  let s = ""
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)]
  return s
}

export async function GET(_req: NextRequest) {
  const nonce = randomNonce(24)
  return new Response(JSON.stringify({ nonce }), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "set-cookie": `siwe_nonce=${nonce}; Path=/; Max-Age=300; SameSite=Lax; HttpOnly`,
    },
  })
}