"use client"

import { SiweMessage } from 'siwe'
import { getWalletClient } from '@/lib/web3'

/**
 * SIWE (Sign-In with Ethereum) utility functions
 * Provides authentication flow for wallet-based login
 */

/**
 * Get nonce from backend for SIWE message
 */
async function getNonce(): Promise<string> {
  const res = await fetch('/api/auth/siwe/nonce', { credentials: 'include' })
  if (!res.ok) throw new Error('Failed to get nonce')
  const data = await res.json()
  return data.nonce
}

/**
 * Verify SIWE signature with backend
 */
async function verifySiwe(message: string, signature: string): Promise<boolean> {
  const res = await fetch('/api/auth/siwe/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ message, signature }),
  })
  if (!res.ok) return false
  const data = await res.json()
  return data.ok === true
}

/**
 * Create SIWE message for signing
 */
function createSiweMessage(address: string, chainId: number, nonce: string): SiweMessage {
  const domain = typeof window !== 'undefined' ? window.location.host : 'localhost'
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'

  return new SiweMessage({
    domain,
    address,
    statement: 'Sign in with Ethereum to KMarket',
    uri: origin,
    version: '1',
    chainId,
    nonce,
  })
}

/**
 * Ensure user is authenticated with SIWE
 * If not authenticated, prompts wallet signature and verifies
 *
 * @param address - User's wallet address
 * @param chainId - Current chain ID
 * @returns true if authenticated successfully, false otherwise
 */
export async function ensureAuth(address: string, chainId: number): Promise<boolean> {
  try {
    // Get wallet client for signing
    const walletClient = getWalletClient()
    if (!walletClient) {
      console.error('[SIWE] No wallet client available')
      return false
    }

    // Get fresh nonce from backend
    const nonce = await getNonce()

    // Create SIWE message
    const siweMessage = createSiweMessage(address, chainId, nonce)
    const message = siweMessage.prepareMessage()

    // Sign message with wallet using viem
    const signature = await walletClient.signMessage({
      account: address as `0x${string}`,
      message,
    })

    // Verify with backend
    const verified = await verifySiwe(message, signature)

    return verified
  } catch (error) {
    console.error('[SIWE] Authentication failed:', error)
    return false
  }
}

/**
 * Check if current session is authenticated
 */
export async function checkAuth(): Promise<boolean> {
  try {
    const res = await fetch('/api/auth/session', { credentials: 'include' })
    if (!res.ok) return false
    const session = await res.json()
    return !!(session?.user?.address)
  } catch {
    return false
  }
}
