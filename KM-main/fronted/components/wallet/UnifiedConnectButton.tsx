'use client'

import { useState, useMemo, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import UnifiedConnectModal from './UnifiedConnectModal'
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider'

export default function UnifiedConnectButton() {
  const uw = useUnifiedWallet()
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const label = useMemo(() => {
    if (!mounted) return '连接钱包'
    const a = uw.activeAddress || ''
    const hasActive = !!a
    if (!hasActive) {
      if (uw.selectedKind === 'EVM') return '连接 EVM'
      if (uw.selectedKind === 'Solana') return '连接 Solana'
      return '连接钱包'
    }
    const short = a ? `${a.slice(0,6)}…${a.slice(-4)}` : ''
    const net = uw.activeNetwork || ''
    return short ? `${short}` : net || '已连接'
  }, [mounted, uw.activeAddress, uw.activeNetwork, uw.selectedKind])

  return (
    <>
      <Button onClick={() => setOpen(true)} variant="outline" size="sm">{label}</Button>
      <UnifiedConnectModal open={open} onClose={() => setOpen(false)} />
    </>
  )
}