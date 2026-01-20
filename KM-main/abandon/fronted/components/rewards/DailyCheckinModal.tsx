"use client"

import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/lib/i18n/client'
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider'
import { useChainId } from 'wagmi'
import { getRewardsStatus, getRewardsConfig } from '@/lib/api/rewards'
import { useCheckin } from '@/lib/hooks/useCheckin'
import { getKmarkBalance } from '@/lib/api/wallet'
 

type Props = { open: boolean; onOpenChange: (v: boolean) => void; onViewCalendar?: () => void }

export default function DailyCheckinModal({ open, onOpenChange, onViewCalendar }: Props) {
  const { t } = useI18n()
  const unified = useUnifiedWallet()
  const chainId = useChainId()
  const [status, setStatus] = useState<any>(null)
  const [cfg, setCfg] = useState<any>(null)
  const { latestClaim, loading, error, checkinFlow } = useCheckin(unified?.activeAddress, chainId)
  const [claiming, setClaiming] = useState(false)
  const [txHash, setTxHash] = useState<string | null>(null)
  const requiredNetwork = Number(cfg?.network ?? 97)
  const networkMismatch = false

  useEffect(() => {
    if (open) load()
    async function load() {
      try {
        const [stRes, cfgRes] = await Promise.all([getRewardsStatus(), getRewardsConfig()])
        setStatus(stRes?.data)
        setCfg(cfgRes?.data)
      } catch {}
    }
  }, [open])

  const checkedToday = !!status?.checkedToday
  const streak = status?.streak ?? 0
  const actualAmount = status?.actualAmount ?? 0
  // 使用 Hook 提供的 latestClaim
  const claimStatus = latestClaim?.status || null

  const onCheckin = async () => {
    setTxHash(null)
    const res = await checkinFlow()
    if (res?.ok) {
      onOpenChange(false)
      // 乐观更新状态，无需等待接口
      setStatus((prev: any) => ({ ...(prev || {}), checkedToday: true }))
      if (latestClaim?.txHash) setTxHash(latestClaim.txHash)
    } else {
      // 保持界面不动
    }
  }

  const explorerBase = (chain?: number) => {
    const c = Number(chain ?? Number(cfg?.network ?? 97))
    if (c === 56) return 'https://bscscan.com/tx/'
    if (c === 97) return 'https://testnet.bscscan.com/tx/'
    if (c === 1) return 'https://etherscan.io/tx/'
    return 'https://etherscan.io/tx/'
  }

  // claim 已整合进 checkin，不再单独调用

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#0f1420] border-[#1d2535]">
        <DialogHeader>
          <DialogTitle className="text-white">{t('rewards.dailyCheckin')}</DialogTitle>
          <DialogDescription className="text-[#a3b1c6]">
            {checkedToday ? t('rewards.checkedIn') : t('rewards.todayReward') + ': ' + actualAmount + ' KMARK'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-xs text-[#a3b1c6] mb-1">{t('rewards.streak')}</div>
              <div className="text-xl font-bold text-white">{streak}</div>
            </div>
            <div>
              <div className="text-xs text-[#a3b1c6] mb-1">{t('rewards.multiplier')}</div>
              <div className="text-xl font-bold text-white">{Number(status?.multiplier ?? 1)}x</div>
            </div>
          </div>
          {error && <div className="text-sm text-destructive bg-destructive/10 rounded p-2">{error}</div>}

          {!checkedToday ? (
            networkMismatch ? (
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => unified.switchNetwork(requiredNetwork)}>{t('rewards.switchNetwork')}</Button>
                <Button disabled>{t('rewards.checkInNow')}</Button>
              </div>
            ) : (
              <Button className="w-full bg-orange-500 hover:bg-orange-600" onClick={onCheckin} disabled={loading || cfg?.paused}>{t('rewards.checkInNow')}</Button>
            )
          ) : (
            <div className="space-y-2">
              <Button className="w-full" variant="secondary" onClick={() => onViewCalendar?.()}>{t('rewards.viewCalendar')}</Button>
              {(txHash || latestClaim?.txHash) && (
                <a className="text-xs text-primary underline" href={`${explorerBase(Number(cfg?.network))}${(txHash || latestClaim?.txHash)}`} target="_blank" rel="noreferrer">{t('rewards.viewOnExplorer')}</a>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
import { ensureAuth } from '@/lib/siwe'