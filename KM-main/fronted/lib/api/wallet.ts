import { apiClient } from '../apiClient'
import { getErc20Contract, getActivePublicClient } from '../web3'

export async function getKmarkBalance(address: string) {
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
  } catch {}
  return apiClient.get('/api/wallets/kmark-balance', { query: { address } })
}