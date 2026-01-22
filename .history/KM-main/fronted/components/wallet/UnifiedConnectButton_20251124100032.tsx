'use client'

import { useState, useMemo, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Copy, LogOut, Wallet, ExternalLink } from 'lucide-react'
import KMarketConnectModal from './KMarketConnectModal'
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider'
import { useI18n } from '@/lib/i18n/client'

export default function UnifiedConnectButton() {
  const uw = useUnifiedWallet()
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const hasActive = useMemo(() => !!uw.activeAddress, [uw.activeAddress])

  const label = useMemo(() => {
    if (!mounted) return t('auth.connectWallet')
    const a = uw.activeAddress || ''
    if (!a) {
      if (uw.selectedKind === 'EVM') return t('auth.loginRegister')
      return t('auth.connectWallet')
    }
    return `${a.slice(0,6)}…${a.slice(-4)}`
  }, [mounted, uw.activeAddress, uw.selectedKind, t])

  const copyAddress = async () => {
    if (uw.activeAddress) {
      try {
        await navigator.clipboard.writeText(uw.activeAddress)
        // 可以添加 toast 提示
      } catch (e) {
        console.error('Failed to copy:', e)
      }
    }
  }

  const handleDisconnect = async () => {
    try {
      await uw.disconnect()
    } catch (e) {
      console.error('Failed to disconnect:', e)
    }
  }

  const getExplorerUrl = () => {
    if (!uw.activeAddress) return ''
    const network = uw.activeNetwork || ''
    if (network === 'bsc-testnet') return `https://testnet.bscscan.com/address/${uw.activeAddress}`
    if (network === 'ethereum-sepolia') return `https://sepolia.etherscan.io/address/${uw.activeAddress}`
    return ''
  }

  // 如果已连接，显示下拉菜单
  if (hasActive && mounted) {
    return (
      <>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="gap-2">
              <Wallet className="w-4 h-4" />
              {label}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem onClick={handleDisconnect} className="text-red-600">
              <LogOut className="mr-2 h-4 w-4" />
              {t('auth.logout')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <UnifiedConnectModal open={open} onClose={() => setOpen(false)} />
      </>
    )
  }

  // 未连接时，显示普通按钮
  return (
    <>
      <Button onClick={() => setOpen(true)} variant="outline" size="sm">
        <Wallet className="w-4 h-4 mr-2" />
        {label}
      </Button>
      <UnifiedConnectModal open={open} onClose={() => setOpen(false)} />
    </>
  )
}