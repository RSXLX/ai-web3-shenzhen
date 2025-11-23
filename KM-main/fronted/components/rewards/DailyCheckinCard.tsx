'use client'

import { useEffect, useState } from 'react'
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider'
import { getRewardsConfig, getRewardsStatus } from '@/lib/api/rewards'
import { useCheckin } from '@/lib/hooks/useCheckin'
import { Button } from '@/components/ui/button'
import { useChainId } from 'wagmi'
import { useI18n } from '@/lib/i18n/client'
 

type Cfg = { dailyAmount: number; paused: boolean; network: string }

export default function DailyCheckinCard() {
  const { t } = useI18n()
  const unified = useUnifiedWallet()
  const chainId = useChainId()
  const [cfg, setCfg] = useState<Cfg | null>(null)
  const [status, setStatus] = useState<any>(null)
  const { loading, error, latestClaim, checkinFlow } = useCheckin(unified?.activeAddress, chainId)

  useEffect(() => {
    ;(async () => {
      const c = await getRewardsConfig()
      const s = await getRewardsStatus()
      setCfg(c?.data)
      setStatus(s?.data)
    })()
  }, [])

  const onCheckinAndClaim = async () => {
    const res = await checkinFlow()
    if (res?.ok) {
      setStatus((prev: any) => ({ ...(prev || {}), checkedToday: true }))
    }
  }

  const checked = !!status?.checkedToday
  const amt = cfg?.dailyAmount ?? 0

  return (
    <div className="p-4 rounded-md border bg-card text-card-foreground space-y-3">
      <div className="text-lg font-semibold">{t('rewards.dailyCheckin')}</div>
      <div className="text-sm">{checked ? t('rewards.todayCheckedInStatus') : t('rewards.todayNotCheckedInStatus')}</div>
      <div className="text-sm">{t('rewards.todayReward')}: {amt} KMARK</div>
      {latestClaim?.txHash && <div className="text-xs break-all">{t('rewards.txHash')}: {latestClaim.txHash}</div>}
      {error && <div className="text-sm text-destructive">{error}</div>}
      <Button disabled={loading || cfg?.paused} onClick={onCheckinAndClaim}>
        {loading ? t('rewards.processing') : (checked ? t('rewards.checkedIn') : t('rewards.checkInNow'))}
      </Button>
    </div>
  )
}
