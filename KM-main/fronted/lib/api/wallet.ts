/**
 * Wallet API - Client-side wallet balance and operations
 */

import { client } from './client'

export interface KmarkBalanceResponse {
  balance: string
  formatted: string
}

/**
 * Get KMARK token balance for an address
 * @param address - Wallet address to check balance for
 * @returns Balance information
 */
export async function getKmarkBalance(address?: string): Promise<KmarkBalanceResponse | null> {
  if (!address) return null

  try {
    const response = await client.get<KmarkBalanceResponse>(`/api/user/balance?address=${address}`)
    return response ?? null
  } catch (error) {
    console.error('[Wallet API] Failed to get KMARK balance:', error)
    return null
  }
}

/**
 * Get wallet balance from backend
 * @param address - Wallet address
 * @returns Balance data or null on error
 */
export async function getWalletBalance(address?: string): Promise<{ balance: string } | null> {
  if (!address) return null

  try {
    const response = await client.get<{ balance: string }>(`/api/user/balance?address=${address}`)
    return response ?? null
  } catch (error) {
    console.error('[Wallet API] Failed to get wallet balance:', error)
    return null
  }
}
