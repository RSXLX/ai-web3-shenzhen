'use client'

import React, { createContext, useContext, useMemo, useState, useCallback, useEffect } from 'react'
import { useAccount, useDisconnect, useSwitchChain, useChainId } from 'wagmi'
import { useWallet } from '@solana/wallet-adapter-react'

type Kind = 'EVM' | 'Solana' | null

type UnifiedWalletState = {
  address: string
  kind: Kind
  client: string
  network: string
  connected: boolean
  open: () => void
  close: () => void
  disconnect: () => Promise<void>
  switchNetwork: (target: string | number) => Promise<void>
}

const Ctx = createContext<UnifiedWalletState | null>(null)

export function UnifiedWalletProvider({ children }: { children: React.ReactNode }) {
  const { address, connector, status } = useAccount()
  const { disconnectAsync } = useDisconnect()
  const { switchChainAsync } = useSwitchChain()
  const chainId = useChainId()
  const { publicKey, wallet, disconnect: solDisconnect } = useWallet()
  const [modalOpen, setModalOpen] = useState(false)
  const [persistedNetwork, setPersistedNetwork] = useState('')
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setPersistedNetwork(localStorage.getItem('unified_network') || '')
    }
  }, [])

  const state = useMemo<UnifiedWalletState>(() => {
    const evmAddr = address || ''
    const solAddr = publicKey ? publicKey.toBase58() : ''
    const isEvm = !!evmAddr
    const isSol = !!solAddr
    const addr = isEvm ? evmAddr : (isSol ? solAddr : '')
    const kind: Kind = isEvm ? 'EVM' : (isSol ? 'Solana' : null)
    const client = isEvm ? ((connector?.name as string) || '') : (isSol ? ((wallet?.adapter?.name as string) || '') : '')
    const net = (() => {
      if (isEvm) {
        if (chainId === 1) return 'ethereum-mainnet'
        if (chainId === 11155111) return 'ethereum-sepolia'
        if (chainId === 56) return 'bsc-mainnet'
        if (chainId === 97) return 'bsc-testnet'
        return chainId ? `evm-${chainId}` : ''
      }
      return persistedNetwork
    })()
    const connected = !!addr
    return {
      address: addr,
      kind,
      client,
      network: net,
      connected,
      open: () => setModalOpen(true),
      close: () => setModalOpen(false),
      disconnect: async () => {
        if (isEvm) await disconnectAsync()
        if (isSol) await solDisconnect()
      },
      switchNetwork: async (target: string | number) => {
        if (typeof target === 'number') {
          await switchChainAsync({ chainId: target })
        } else if (typeof window !== 'undefined') {
          localStorage.setItem('unified_network', target)
        }
      },
    }
  }, [address, connector, status, chainId, publicKey, wallet, disconnectAsync, solDisconnect, switchChainAsync, persistedNetwork])

  if (!state) return null

  return (
    <Ctx.Provider value={state}>
      {children}
    </Ctx.Provider>
  )
}

export function useUnifiedWallet() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useUnifiedWallet must be used within UnifiedWalletProvider')
  return v
}