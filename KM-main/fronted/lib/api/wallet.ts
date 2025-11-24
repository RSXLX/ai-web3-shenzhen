/**
 * Wallet API - Client-side wallet balance and operations
 */

import { apiClient } from '../apiClient'
import { getErc20Contract, getActivePublicClient } from '../web3'

export interface KmarkBalanceResponse {
  balance: string
  formatted: string
  amount?: number
  raw?: string
}

/**
 * Get KMARK token balance for an address
 * First tries on-chain query, falls back to API
 * @param address - Wallet address to check balance for
 * @returns Balance information
 */
export async function getKmarkBalance(address?: string): Promise<{ ok: boolean; data?: { amount: number; raw: string } } | null> {
  if (!address) return null

  try {
    const token = process.env.NEXT_PUBLIC_KMARK_ADDR as `0x${string}` | undefined
    if (token && address) {
      const erc20 = getErc20Contract(token)
      const pc = getActivePublicClient() as any
      const [bal, dec] = await Promise.all([
        pc.readContract({ ...erc20, functionName: 'balanceOf', args: [address as any] }),
        pc.readContract({ ...erc20, functionName: 'decimals', args: [] })
      ])
      const amount = Number(bal) / Math.pow(10, Number(dec || 18))
      return { ok: true, data: { amount, raw: String(bal) } }
    }
  } catch (error) {
    console.error('[Wallet API] On-chain balance check failed, falling back to API:', error)
  }

  // Fallback to API
  return apiClient.get('/api/wallets/kmark-balance', { query: { address } })
}

/**
 * Get wallet balance from backend API
 * @param address - Wallet address
 * @returns Balance data or null on error
 */
export async function getWalletBalance(address?: string): Promise<{ balance: string } | null> {
  if (!address) return null

  try {
    const response = await apiClient.get(`/api/user/balance`, { query: { address } }) as { balance: string } | null
    return response ?? null
  } catch (error) {
    console.error('[Wallet API] Failed to get wallet balance:', error)
    return null
  }
}
