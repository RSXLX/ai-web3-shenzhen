'use client'

import { useState, useMemo, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Copy, LogOut, Wallet, ExternalLink } from 'lucide-react'
import UnifiedConnectModal from './UnifiedConnectModal'
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider'

export default function UnifiedConnectButton() {
  const uw = useUnifiedWallet()
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const hasActive = useMemo(() => !!uw.activeAddress, [uw.activeAddress])

  const label = useMemo(() => {
    if (!mounted) return '连接钱包'
    const a = uw.activeAddress || ''
    if (!a) {
      if (uw.selectedKind === 'EVM') return '连接 EVM'
      if (uw.selectedKind === 'Solana') return '连接 Solana'
      return '连接钱包'
    }
    return `${a.slice(0,6)}…${a.slice(-4)}`
  }, [mounted, uw.activeAddress, uw.selectedKind])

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
    if (network.startsWith('solana-')) return `https://explorer.solana.com/address/${uw.activeAddress}?cluster=${network.replace('solana-', '')}`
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
            <div className="px-2 py-1.5 text-sm">
              <div className="font-medium">{uw.activeClient || uw.activeKind || '已连接'}</div>
              <div className="text-xs text-muted-foreground">{uw.activeNetwork || ''}</div>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={copyAddress}>
              <Copy className="mr-2 h-4 w-4" />
              复制地址
            </DropdownMenuItem>
            {getExplorerUrl() && (
              <DropdownMenuItem onClick={() => window.open(getExplorerUrl(), '_blank')}>
                <ExternalLink className="mr-2 h-4 w-4" />
                在浏览器查看
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => setOpen(true)}>
              <Wallet className="mr-2 h-4 w-4" />
              切换钱包
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleDisconnect} className="text-red-600">
              <LogOut className="mr-2 h-4 w-4" />
              断开连接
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