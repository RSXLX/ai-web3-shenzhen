'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { CalendarIcon, Trophy } from 'lucide-react'
import { useI18n } from '@/lib/i18n/client'
import { getRewardsStatus, getRewardsConfig } from '@/lib/api/rewards'
import { getKmarkBalance } from '@/lib/api/wallet'
import { useRouter } from 'next/navigation'
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider'
import { useChainId } from 'wagmi'
import CompleteCheckinFlow from '@/components/rewards/CompleteCheckinFlow'

export default function RewardsPage() {
  const { t } = useI18n()
  const router = useRouter()
  const unified = useUnifiedWallet()
  const chainId = useChainId()
  const [status, setStatus] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [cfg, setCfg] = useState<any>(null)
  const [balance, setBalance] = useState<any>(null)
  const [txHash, setTxHash] = useState<string | null>(null)

  useEffect(() => {
    const run = async () => {
      setLoading(true)
      try {
        const [stRes, cfgRes] = await Promise.all([getRewardsStatus(), getRewardsConfig()])
        setStatus(stRes?.data)
        setCfg(cfgRes?.data)
      } finally {
        setLoading(false)
      }
    }
    run()
  }, [])

  const explorerBase = (chain?: number) => {
    const c = Number(chain ?? Number(cfg?.network ?? 97))
    if (c === 56) return 'https://bscscan.com/tx/'
    if (c === 97) return 'https://testnet.bscscan.com/tx/'
    if (c === 1) return 'https://etherscan.io/tx/'
    return 'https://etherscan.io/tx/'
  }

  useEffect(() => {
    const pull = async () => {
      try {
        const addr = (typeof window !== 'undefined') ? (localStorage.getItem('unified_wallet_address') || '') : ''
        if (addr) {
          const bal = await getKmarkBalance(addr)
          setBalance(bal?.data)
        }
      } catch {}
    }
    pull()
  }, [])

  const checkedToday = !!status?.checkedToday
  const streak = status?.streak ?? 0
  const actualAmount = status?.actualAmount ?? 0
  const latestClaim = status?.latestClaim || null
  const claimTxHash = latestClaim?.txHash || null

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-md mx-auto text-center">
        <h1 className="text-2xl font-bold mb-3">{t('rewards.dailyCheckinRewards')}</h1>
        <p className="text-muted-foreground mb-6">{t('rewards.dailyCheckinDescription')}</p>

        <div className="flex items-center justify-center gap-3 mb-6">
          <Trophy className="w-5 h-5 text-yellow-500" />
          <span className="text-sm">{t('rewards.todayReward')}: <strong>{actualAmount} KMARK</strong></span>
          <span className="text-sm">{t('rewards.streak')}: <strong>{streak}</strong></span>
        </div>

        {checkedToday ? (
          <div className="flex flex-col items-center gap-3">
            <Button className="bg-primary hover:bg-primary/90" onClick={() => router.push('/rewards/calendar')}>
              <CalendarIcon className="w-4 h-4 mr-2" />
              {t('rewards.viewCalendar')}
            </Button>
            {(txHash || claimTxHash) && (
              <a className="text-xs text-primary underline" href={`${explorerBase(Number(cfg?.network))}${txHash || claimTxHash}`} target="_blank" rel="noreferrer">{t('rewards.viewOnExplorer')}</a>
            )}
            {balance?.amount && (
              <div className="text-xs text-muted-foreground">{t('rewards.currentHolding')}: <span className="font-semibold">{balance.amount} KMARK</span></div>
            )}
          </div>
        ) : (
          <CompleteCheckinFlow 
            className="w-full bg-orange-500 hover:bg-orange-600"
            variant="default"
            showIcon={false}
            showText={true}
          />
        )}
      </div>
    </div>
  )
}
