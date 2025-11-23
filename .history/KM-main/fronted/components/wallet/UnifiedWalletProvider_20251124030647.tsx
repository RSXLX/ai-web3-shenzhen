'use client'

import React, { createContext, useContext, useMemo, useState, useCallback, useEffect, useRef } from 'react'
import { useAccount, useDisconnect, useSwitchChain, useChainId } from 'wagmi'
import { ensureAuth } from '@/lib/siwe'
 

type Kind = 'EVM' | null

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
  ensureConnect: (kind?: 'EVM') => void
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
  const [modalOpen, setModalOpen] = useState(false)
  const [persistedNetwork, setPersistedNetwork] = useState('')
  const [selectedKind, setSelectedKindState] = useState<Kind>(null)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setPersistedNetwork(localStorage.getItem('unified_network') || '')
      const sk = localStorage.getItem('unified_selected_kind') as any
      setSelectedKindState(sk === 'EVM' ? 'EVM' : null)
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
    // 使用 wagmi 的 status 精确判断连接状态
    // status: 'connected' | 'disconnected' | 'connecting' | 'reconnecting'
    const evmConnected = status === 'connected' && !!evmAddr
    const evmClient = (connector?.name as string) || ''
    const evmNet = (() => {
      if (!evmConnected) return ''
      if (chainId === 1) return 'ethereum-mainnet'
      if (chainId === 11155111) return 'ethereum-sepolia'
      if (chainId === 56) return 'bsc-mainnet'
      if (chainId === 97) return 'bsc-testnet'
      return chainId ? `evm-${chainId}` : ''
    })()
    const solNet = ''

    const anyAddr = evmConnected ? evmAddr : ''
    const anyKind: Kind = evmConnected ? 'EVM' : null
    const anyClient = evmConnected ? evmClient : ''
    const anyNet = evmConnected ? evmNet : ''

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
    } else {
      if (evmConnected) {
        activeKind = 'EVM'
        activeAddress = evmAddr
        activeClient = evmClient
        activeNetwork = evmNet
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
        return { address: null, source: 'none' }
      },
      ensureConnect: (k?: 'EVM') => {
        if (k) setSelectedKind(k)
        setModalOpen(true)
      },
      open: () => setModalOpen(true),
      close: () => setModalOpen(false),
      disconnect: async () => {
        if (evmConnected) await disconnectAsync()
      },
      switchNetwork: async (target: string | number) => {
        if (typeof target === 'number') {
          await switchChainAsync({ chainId: target })
        } else if (typeof window !== 'undefined') {
          localStorage.setItem('unified_network', target)
        }
      },
    }
  }, [address, connector, status, chainId, disconnectAsync, switchChainAsync, persistedNetwork, selectedKind, setSelectedKind])

  if (!state) return null

  return (
    <Ctx.Provider value={state}>
      <UnifiedWalletAuthEffect />
      {children}
    </Ctx.Provider>
  )
}

export function useUnifiedWallet() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useUnifiedWallet must be used within UnifiedWalletProvider')
  return v
}
 
export function UnifiedWalletAuthEffect() {
  const { address, status } = useAccount()
  const chainId = useChainId()
  const prevAddrRef = useRef<string>('')
  const prevChainRef = useRef<number>(0)
  const authAttemptRef = useRef<number>(0)
  const logoutServer = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store' })
    } catch {}
  }, [])
  useEffect(() => {
    const addr = address || ''
    if (status === 'connected' && addr) {
      try {
        if (typeof window !== 'undefined') {
          const a = localStorage.getItem('siwe_authed_address') || ''
          const c = Number(localStorage.getItem('siwe_authed_chain') || '') || 0
          if (a && a.toLowerCase() !== addr.toLowerCase()) {
            localStorage.removeItem('siwe_authed_address')
            localStorage.removeItem('siwe_authed_chain')
            localStorage.removeItem('siwe_authed_at')
            logoutServer()
          } else if (c && c !== chainId) {
            localStorage.removeItem('siwe_authed_address')
            localStorage.removeItem('siwe_authed_chain')
            localStorage.removeItem('siwe_authed_at')
            logoutServer()
          }
        }
      } catch {}
    }
  }, [address, status, chainId])
  useEffect(() => {
    if (status === 'disconnected') {
      try {
        if (typeof window !== 'undefined') {
          localStorage.removeItem('siwe_authed_address')
          localStorage.removeItem('siwe_authed_chain')
          localStorage.removeItem('siwe_authed_at')
        }
      } catch {}
      logoutServer()
    }
  }, [status])
  useEffect(() => {
    const addr = address || ''
    if (status === 'connected' && addr && chainId) {
      const attempt = async () => {
        try {
          const r = await fetch('/api/debug/auth', { cache: 'no-store' })
          const j = await r.json()
          const has = !!(j?.data?.user_token_present ?? j?.user_token_present)
          if (!has && authAttemptRef.current < 1) {
            authAttemptRef.current += 1
            await ensureAuth(addr, chainId, { force: true })
          }
        } catch {}
      }
      attempt()
    }
  }, [address, status, chainId])
  return null
}