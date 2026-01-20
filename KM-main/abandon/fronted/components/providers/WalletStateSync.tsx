'use client'

import { useEffect } from 'react'
import { useAccount, useChainId } from 'wagmi'

export default function WalletStateSync() {
  const { address, connector, status } = useAccount()
  const chainId = useChainId()
  

  useEffect(() => {
    const w = typeof window !== 'undefined' ? window : undefined
    if (!w) return
    const run = () => {
      const evmAddr = address || ''
      const solAddr = ''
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
      
    }
    const t = window.setTimeout(() => run(), 50)
    return () => window.clearTimeout(t)
  }, [address, connector, chainId, status])

  return null
}