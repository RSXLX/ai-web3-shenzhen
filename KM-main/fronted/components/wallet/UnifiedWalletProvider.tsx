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
  selectedKind: Kind
  setSelectedKind: (k: Kind) => void
  activeKind: Kind
  activeAddress: string
  activeClient: string
  activeNetwork: string
  resolveAddress: () => { address: string | null; source: 'param' | 'active' | 'unified' | 'solana' | 'none' }
  ensureConnect: (kind?: 'EVM' | 'Solana') => void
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
  const [selectedKind, setSelectedKindState] = useState<Kind>(null)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setPersistedNetwork(localStorage.getItem('unified_network') || '')
      const sk = localStorage.getItem('unified_selected_kind') as Kind | null
      setSelectedKindState(sk === 'EVM' || sk === 'Solana' ? sk : null)
    }
  }, [])

  const setSelectedKind = useCallback((k: Kind) => {
    setSelectedKindState(k)
    if (typeof window !== 'undefined') {
      if (k) localStorage.setItem('unified_selected_kind', k)
      else localStorage.removeItem('unified_selected_kind')
    }
  }, [])

  const state = useMemo<UnifiedWalletState>(() => {
    const evmAddr = address || ''
    const solAddr = publicKey ? publicKey.toBase58() : ''
    // 使用 wagmi 的 status 精确判断连接状态
    // status: 'connected' | 'disconnected' | 'connecting' | 'reconnecting'
    const evmConnected = status === 'connected' && !!evmAddr
    const solConnected = !!solAddr
    const evmClient = (connector?.name as string) || ''
    const solClient = (wallet?.adapter?.name as string) || ''
    const evmNet = (() => {
      if (!evmConnected) return ''
      if (chainId === 1) return 'ethereum-mainnet'
      if (chainId === 11155111) return 'ethereum-sepolia'
      if (chainId === 56) return 'bsc-mainnet'
      if (chainId === 97) return 'bsc-testnet'
      return chainId ? `evm-${chainId}` : ''
    })()
    const solNet = persistedNetwork

    const anyAddr = evmConnected ? evmAddr : (solConnected ? solAddr : '')
    const anyKind: Kind = evmConnected ? 'EVM' : (solConnected ? 'Solana' : null)
    const anyClient = evmConnected ? evmClient : (solConnected ? solClient : '')
    const anyNet = evmConnected ? evmNet : (solConnected ? solNet : '')

    let activeKind: Kind = null
    let activeAddress = ''
    let activeClient = ''
    let activeNetwork = ''

    if (selectedKind === 'EVM') {
      if (evmConnected) {
        activeKind = 'EVM'
        activeAddress = evmAddr
        activeClient = evmClient
        activeNetwork = evmNet
      }
    } else if (selectedKind === 'Solana') {
      if (solConnected) {
        activeKind = 'Solana'
        activeAddress = solAddr
        activeClient = solClient
        activeNetwork = solNet
      }
    } else {
      if (evmConnected && !solConnected) {
        activeKind = 'EVM'
        activeAddress = evmAddr
        activeClient = evmClient
        activeNetwork = evmNet
      } else if (solConnected && !evmConnected) {
        activeKind = 'Solana'
        activeAddress = solAddr
        activeClient = solClient
        activeNetwork = solNet
      }
    }

    const connected = !!anyAddr

    return {
      address: anyAddr,
      kind: anyKind,
      client: anyClient,
      network: anyNet,
      connected,
      selectedKind,
      setSelectedKind,
      activeKind,
      activeAddress,
      activeClient,
      activeNetwork,
      resolveAddress: () => {
        try {
          if (typeof window !== 'undefined') {
            const sp = new URLSearchParams(window.location.search)
            const p = sp.get('wallet_address')
            if (p) return { address: p, source: 'param' }
          }
        } catch {}
        if (activeAddress) return { address: activeAddress, source: 'active' }
        if (anyAddr) return { address: anyAddr, source: 'unified' }
        if (solConnected) return { address: solAddr, source: 'solana' }
        return { address: null, source: 'none' }
      },
      ensureConnect: (k?: 'EVM' | 'Solana') => {
        if (k) setSelectedKind(k)
        setModalOpen(true)
      },
      open: () => setModalOpen(true),
      close: () => setModalOpen(false),
      disconnect: async () => {
        if (activeKind === 'EVM') {
          if (evmConnected) await disconnectAsync()
        } else if (activeKind === 'Solana') {
          if (solConnected) await solDisconnect()
        } else {
          if (evmConnected && !solConnected) await disconnectAsync()
          else if (solConnected && !evmConnected) await solDisconnect()
        }
      },
      switchNetwork: async (target: string | number) => {
        if (typeof target === 'number') {
          await switchChainAsync({ chainId: target })
        } else if (typeof window !== 'undefined') {
          localStorage.setItem('unified_network', target)
        }
      },
    }
  }, [address, connector, status, chainId, publicKey, wallet, disconnectAsync, solDisconnect, switchChainAsync, persistedNetwork, selectedKind, setSelectedKind])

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