'use client'

import { useEffect } from 'react'
import { useAccount, useChainId } from 'wagmi'
import { useWallet } from '@solana/wallet-adapter-react'

export default function WalletStateSync() {
  const { address, connector, status } = useAccount()
  const chainId = useChainId()
  const { publicKey, wallet } = useWallet()

  useEffect(() => {
    const w = typeof window !== 'undefined' ? window : undefined
    if (!w) return
    const run = () => {
      const evmAddr = address || ''
      const solAddr = publicKey ? publicKey.toBase58() : ''
      if (evmAddr) {
        try {
          w.localStorage.setItem('unified_wallet_kind', 'EVM')
          w.localStorage.setItem('unified_wallet_address', evmAddr)
          const client = (connector?.name as string) || 'Unknown'
          w.localStorage.setItem('unified_wallet_client', client)
          const net = (() => {
            if (chainId === 1) return 'ethereum-mainnet'
            if (chainId === 11155111) return 'ethereum-sepolia'
            if (chainId === 56) return 'bsc-mainnet'
            if (chainId === 97) return 'bsc-testnet'
            return `evm-${chainId}`
          })()
          w.localStorage.setItem('unified_network', net)
        } catch {}
        return
      }
      if (solAddr) {
        try {
          w.localStorage.setItem('unified_wallet_kind', 'Solana')
          w.localStorage.setItem('unified_wallet_address', solAddr)
          const client = (wallet?.adapter?.name as string) || 'Unknown'
          w.localStorage.setItem('unified_wallet_client', client)
          const existing = w.localStorage.getItem('unified_network') || ''
          const fallback = process.env.NEXT_PUBLIC_SOLANA_NETWORK || 'devnet'
          const net = existing && existing.startsWith('solana-') ? existing : `solana-${fallback}`
          w.localStorage.setItem('unified_network', net)
        } catch {}
      }
    }
    // 延后到 commit 后执行，避免 Hydrate 渲染阶段触发
    if ('requestAnimationFrame' in window) {
      const id = window.requestAnimationFrame(() => run())
      return () => window.cancelAnimationFrame(id)
    }
    const t = window.setTimeout(() => run(), 0)
    return () => window.clearTimeout(t)
  }, [address, connector, chainId, publicKey, wallet, status])

  return null
}