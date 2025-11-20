'use client'

import { useState, useEffect } from 'react'
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider'
import { 
  getRewardsConfig, 
  getRewardsStatus, 
  getRewardsCalendar,
  postRewardsCheckin, 
  postRewardsClaim 
} from '@/lib/api/rewards'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Drawer, DrawerContent, DrawerTrigger } from '@/components/ui/drawer'
import { useChainId } from 'wagmi'
import { CalendarIcon, Sparkles, Trophy, Flame, X } from 'lucide-react'
import { useI18n } from '@/lib/i18n/client'
import { signIn } from 'next-auth/react'

type Cfg = { dailyAmount: number; paused: boolean; network: string }

interface DailyCheckinDrawerProps {
  children: React.ReactNode
}

export default function DailyCheckinDrawer({ children }: DailyCheckinDrawerProps) {
  const { t } = useI18n()
  const unified = useUnifiedWallet()
  const chainId = useChainId()
  const [cfg, setCfg] = useState<Cfg | null>(null)
  const [status, setStatus] = useState<any>(null)
  const [calendar, setCalendar] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [txHash, setTxHash] = useState<string | null>(null)
  const [currentDate, setCurrentDate] = useState(new Date())
  const [open, setOpen] = useState(false)
  const [authRequired, setAuthRequired] = useState(false)

  useEffect(() => {
    if (open && unified.activeAddress && !authRequired) {
      loadRewardsData()
    }
  }, [open, unified.activeAddress, authRequired])

  const loadRewardsData = async () => {
    try {
      const configRes = await getRewardsConfig()
      setCfg(configRes?.data)
    } catch (e) {}
    try {
      const statusRes = await getRewardsStatus()
      setStatus(statusRes?.data)
      setAuthRequired(false)
    } catch (err: any) {
      if ((err as any)?.status === 401) setAuthRequired(true)
    }
    try {
      const calendarRes = await getRewardsCalendar()
      setCalendar(calendarRes?.data)
      setAuthRequired(false)
    } catch (err: any) {
      if ((err as any)?.status === 401) setAuthRequired(true)
    }
  }

  const doLogin = async () => {
    if (unified.activeKind !== 'EVM') { 
      unified.ensureConnect('EVM'); 
      throw new Error(t('rewards.connectEvmWallet')) 
    }
    const addr = unified.activeAddress
    if (!addr) throw new Error(t('rewards.noWalletDetected'))
    const w = (globalThis as any).ethereum
    if (!w) throw new Error(t('rewards.noEvmProvider'))
    const nonceResp = await fetch('/api/auth/siwe/nonce')
    const nonceData = await nonceResp.json()
    const nonce = nonceData?.nonce
    const chain = chainId || 97
    const domain = typeof window !== 'undefined' ? window.location.host : 'localhost:3000'
    const uri = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'
    const siwe = {
      domain,
      address: addr,
      statement: 'Sign-In With Ethereum',
      uri,
      version: '1',
      chainId: chain,
      nonce,
      expirationTime: new Date(Date.now() + 5 * 60 * 1000).toISOString()
    }
    const signature = await w.request({ method: 'personal_sign', params: [JSON.stringify(siwe), addr] })
    const res = await signIn('credentials', { message: JSON.stringify(siwe), signature, redirect: false })
    if (!res || (res as any).error) throw new Error(t('rewards.loginFailed'))
  }

  const onCheckinAndClaim = async () => {
    setLoading(true)
    setError(null)
    setTxHash(null)
    try {
      await doLogin()
      const r1 = await postRewardsCheckin()
      if (!r1?.success) throw new Error(r1?.error?.message || t('rewards.checkinFailed'))
      const r2 = await postRewardsClaim({})
      if (!r2?.success) throw new Error(r2?.error?.message || t('rewards.claimFailed'))
      setTxHash(r2?.data?.txHash || null)
      await loadRewardsData()
    } catch (e: any) {
      setError(String(e?.message || e))
    } finally {
      setLoading(false)
    }
  }

  const checked = !!status?.checkedToday
  const amt = cfg?.dailyAmount ?? 0
  const streak = status?.streak ?? 0
  const actualAmount = status?.actualAmount ?? amt // Use actual amount with multiplier if available

  // Calculate bonus multiplier
  let multiplier = 1
  if (streak >= 30) multiplier = 2.0
  else if (streak >= 14) multiplier = 1.5
  else if (streak >= 7) multiplier = 1.2

  // Get current month's days
  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear()
    const month = date.getMonth()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    
    const days = []
    for (let i = 1; i <= daysInMonth; i++) {
      const dayDate = new Date(year, month, i)
      const dateStr = dayDate.toISOString().split('T')[0]
      days.push({
        date: dateStr,
        isToday: isToday(dayDate),
        isChecked: calendar?.checkins?.[dateStr] || false,
        isCurrentMonth: true
      })
    }
    
    return days
  }
  
  const isToday = (date: Date) => {
    const today = new Date()
    return date.getDate() === today.getDate() &&
           date.getMonth() === today.getMonth() &&
           date.getFullYear() === today.getFullYear()
  }
  
  const days = getDaysInMonth(currentDate)

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        {children}
      </DrawerTrigger>
      <DrawerContent className="h-[80vh] max-h-[80vh] flex flex-col border-t bg-background">
        <div className="flex flex-col h-full overflow-y-auto px-4 pb-4">
          <div className="mx-auto w-12 h-1.5 flex-shrink-0 rounded-full bg-muted mb-4"></div>
          
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold">{t('rewards.dailyCheckin')}</h2>
            <Button 
              variant="ghost" 
              size="icon"
              onClick={() => setOpen(false)}
            >
              <X className="h-5 w-5" />
            </Button>
          </div>

          {/* Main Check-in Card */}
          <Card className="bg-gradient-to-br from-primary to-primary/90 text-white mb-6 overflow-hidden">
            <div className="absolute -right-12 -top-12 w-24 h-24 bg-white/10 rounded-full"></div>
            <div className="absolute -left-8 -bottom-8 w-32 h-32 bg-white/5 rounded-full"></div>
            <CardHeader className="relative z-10">
              <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <CalendarIcon className="w-6 h-6" />
                <CardTitle className="text-white">{t('rewards.dailyCheckin')}</CardTitle>
              </div>
                <div className="flex items-center space-x-1">
                  <Trophy className="w-5 h-5 text-yellow-300" />
                  <span className="font-bold">{streak} {t('rewards.days')}</span>
                </div>
              </div>
            </CardHeader>
            <CardContent className="relative z-10 space-y-4">
              <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="text-center md:text-left">
                  <div className="text-sm opacity-80">{t('rewards.todayReward')}</div>
                  <div className="text-2xl font-bold">{actualAmount} KMARK</div>
                  {streak > 0 && multiplier > 1 && (
                    <div className="text-sm opacity-90 flex items-center justify-center md:justify-start">
                      <Flame className="w-4 h-4 text-orange-300 mr-1" />
                      {t('rewards.streakBonus', { multiplier })}
                    </div>
                  )}
                </div>
                {authRequired ? (
                  <div className="flex gap-2">
                    <Button onClick={async () => { try { await doLogin(); await loadRewardsData(); } catch (e: any) { setError(String(e?.message || e)) } }}>连接并登录</Button>
                    <Button variant="secondary" onClick={() => unified.switchNetwork(97)}>切到 BSC 测试网</Button>
                  </div>
                ) : (
                <Button 
                  className="bg-white text-primary hover:bg-gray-100 font-bold py-6 px-8 text-lg rounded-full shadow-lg hover:shadow-xl transition-all duration-300"
                  disabled={loading || cfg?.paused || checked}
                  onClick={onCheckinAndClaim}
                >
                  {loading ? (
                    <span>{t('rewards.processing')}</span>
                  ) : checked ? (
                    <span className="flex items-center">
                      <Sparkles className="w-4 h-4 mr-2" />
                      {t('rewards.checkedIn')}
                    </span>
                  ) : (
                    <span className="flex items-center">
                      <Sparkles className="w-4 h-4 mr-2" />
                      {t('rewards.checkInNow')}
                    </span>
                  )}
                </Button>
                )}
              </div>
              
              {txHash && (
                <div className="text-xs bg-white/20 rounded-lg p-3 break-all font-mono">
                  {t('rewards.txHash')}: {txHash}
                </div>
              )}
              
              {error && (
                <div className="text-sm bg-destructive/20 text-destructive rounded-lg p-3">
                  {error}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-6">
            {/* Streak Info Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Trophy className="w-5 h-5 mr-2 text-yellow-500" />
                  {t('rewards.currentStreak')}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-4xl font-bold text-center text-primary mb-2">{streak}</div>
                <div className="text-center text-muted-foreground">{t('rewards.daysInARow')}</div>
                <div className="mt-4 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>{t('rewards.multiplier')}:</span>
                    <span className="font-bold text-primary">{multiplier}x</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>{t('rewards.baseReward')}:</span>
                    <span>{amt} KMARK</span>
                  </div>
                  <div className="flex justify-between text-sm font-semibold">
                    <span>{t('rewards.actualReward')}:</span>
                    <span className="text-primary">{actualAmount} KMARK</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Calendar Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <div className="flex items-center">
                    <CalendarIcon className="w-5 h-5 mr-2 text-primary" />
                    {t('rewards.checkinCalendar')}
                  </div>
                  <div className="text-sm text-muted-foreground" suppressHydrationWarning>
                    {currentDate.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long' })}
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-7 gap-1 mb-2">
                  {t('common.weekdaysShort').split(',').map((day: string, i: number) => (
                    <div key={i} className="text-center text-xs font-medium text-muted-foreground py-1">
                      {day.trim()}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {days.map((day, i) => (
                    <div 
                      key={i}
                      className={`
                        aspect-square flex items-center justify-center rounded-lg text-sm font-medium
                        ${day.isToday ? 'ring-2 ring-primary' : ''}
                        ${day.isChecked 
                          ? 'bg-green-500 text-white' 
                          : day.isToday 
                            ? 'bg-primary/10 text-primary' 
                            : 'bg-muted text-muted-foreground'
                        }
                      `}
                    >
                      {day.date.split('-')[2]}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Rewards Tiers */}
          <Card className="mt-6">
            <CardHeader>
              <CardTitle>{t('rewards.rewardsTiers')}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className={`p-4 rounded-lg border ${streak >= 7 ? 'border-green-500 bg-green-500/10' : 'border-border'}`}>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-green-500">7 {t('rewards.days')}</div>
                    <div className="text-sm text-muted-foreground mt-1">+20% {t('rewards.bonus')}</div>
                    <div className="text-xs text-muted-foreground mt-2">120 KMARK</div>
                  </div>
                </div>
                <div className={`p-4 rounded-lg border ${streak >= 14 ? 'border-blue-500 bg-blue-500/10' : 'border-border'}`}>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-blue-500">14 {t('rewards.days')}</div>
                    <div className="text-sm text-muted-foreground mt-1">+50% {t('rewards.bonus')}</div>
                    <div className="text-xs text-muted-foreground mt-2">150 KMARK</div>
                  </div>
                </div>
                <div className={`p-4 rounded-lg border ${streak >= 30 ? 'border-purple-500 bg-purple-500/10' : 'border-border'}`}>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-purple-500">30 {t('rewards.days')}</div>
                    <div className="text-sm text-muted-foreground mt-1">+100% {t('rewards.bonus')}</div>
                    <div className="text-xs text-muted-foreground mt-2">200 KMARK</div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </DrawerContent>
    </Drawer>
  )
}