'use client'

import { useEffect, useState } from 'react'
import { getRewardsCalendar, getRewardsStatus, getRewardsConfig } from '@/lib/api/rewards'
import { useI18n } from '@/lib/i18n/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { CalendarIcon, Trophy, TrendingUp, X } from 'lucide-react'
import { Drawer, DrawerContent, DrawerTrigger } from '@/components/ui/drawer'
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider'

interface CalendarDrawerProps {
  children: React.ReactNode
}

export default function CalendarDrawer({ children }: CalendarDrawerProps) {
  const { t, locale } = useI18n()
  const { activeAddress } = useUnifiedWallet()
  const [calendar, setCalendar] = useState<any>(null)
  const [status, setStatus] = useState<any>(null)
  const [cfg, setCfg] = useState<any>(null)
  const [currentDate, setCurrentDate] = useState(new Date())
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (open && activeAddress) {
      const load = async () => {
        const [calRes, stRes, cfgRes] = await Promise.all([
          getRewardsCalendar(),
          getRewardsStatus(),
          getRewardsConfig()
        ])
        setCalendar(calRes?.data)
        setStatus(stRes?.data)
        setCfg(cfgRes?.data)
      }
      load()
    }
  }, [open, activeAddress])

  const isToday = (date: Date) => {
    const today = new Date()
    return date.getDate() === today.getDate() && date.getMonth() === today.getMonth() && date.getFullYear() === today.getFullYear()
  }

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear()
    const month = date.getMonth()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const days = [] as any[]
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

  const days = getDaysInMonth(currentDate)
  const streak = status?.streak ?? 0
  const multiplier = Number(status?.multiplier ?? 1)
  const base = Number(cfg?.dailyAmount ?? 0)
  const actual = Number(status?.actualAmount ?? base)
  const checkedToday = !!status?.checkedToday

  const changeMonth = (direction: 'prev' | 'next') => {
    setCurrentDate(prev => {
      const newDate = new Date(prev)
      if (direction === 'prev') {
        newDate.setMonth(prev.getMonth() - 1)
      } else {
        newDate.setMonth(prev.getMonth() + 1)
      }
      return newDate
    })
  }

  if (!activeAddress) {
    return null
  }

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        {children}
      </DrawerTrigger>
      <DrawerContent side="right" className="w-[400px] p-0">
        <div className="h-full bg-background flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b">
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-5 h-5 text-orange-500" />
              <h2 className="text-lg font-semibold">{t('rewards.calendarTitle')}</h2>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setOpen(false)}
              className="h-8 w-8"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>

          {/* Stats Cards */}
          <div className="p-4 space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <Card className="bg-gradient-to-br from-orange-500/10 to-orange-500/5 border-orange-500/20">
                <CardContent className="p-3 text-center">
                  <Trophy className="w-5 h-5 text-orange-500 mx-auto mb-1" />
                  <div className="text-lg font-bold text-white">{streak}</div>
                  <div className="text-xs text-muted-foreground">{t('rewards.streak')}</div>
                </CardContent>
              </Card>
              
              <Card className="bg-gradient-to-br from-blue-500/10 to-blue-500/5 border-blue-500/20">
                <CardContent className="p-3 text-center">
                  <TrendingUp className="w-5 h-5 text-blue-500 mx-auto mb-1" />
                  <div className="text-lg font-bold text-white">{multiplier}x</div>
                  <div className="text-xs text-muted-foreground">{t('rewards.multiplier')}</div>
                </CardContent>
              </Card>
              
              <Card className="bg-gradient-to-br from-green-500/10 to-green-500/5 border-green-500/20">
                <CardContent className="p-3 text-center">
                  <div className="text-lg font-bold text-white">{actual}</div>
                  <div className="text-xs text-muted-foreground">{t('rewards.todayReward')}</div>
                </CardContent>
              </Card>
            </div>

            {/* Today's Status */}
            <Card className={checkedToday ? "bg-gradient-to-r from-green-500/10 to-emerald-500/10 border-green-500/30" : "bg-gradient-to-r from-orange-500/10 to-amber-500/10 border-orange-500/30"}>
              <CardContent className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-3 h-3 rounded-full ${checkedToday ? "bg-green-500" : "bg-orange-500"}`} />
                  <div>
                    <div className="font-medium text-white">
                      {checkedToday ? t('rewards.todayCheckedInStatus') : t('rewards.todayNotCheckedInStatus')}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {checkedToday ? t('rewards.keepStreakHint') : t('rewards.rememberToCheckinHint')}
                    </div>
                  </div>
                </div>
                {checkedToday && (
                  <div className="text-sm text-green-400 font-medium">
                    +{actual} KMARK
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Calendar */}
          <div className="flex-1 px-4 pb-4">
            <Card className="h-full bg-gradient-to-br from-[#0f1420] to-[#1a1f2e] border-[#1d2535]">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <span className="inline-block w-2 h-2 rounded-full bg-orange-500" />
                    {new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : 'en-US', { year: 'numeric', month: 'long' }).format(currentDate)}
                  </CardTitle>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => changeMonth('prev')}
                      className="h-7 w-7"
                    >
                      ←
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => changeMonth('next')}
                      className="h-7 w-7"
                    >
                      →
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="grid grid-cols-7 gap-1 mb-2">
                  {t('common.weekdaysShort').split(',').map((day: string, i: number) => (
                    <div key={i} className="text-xs text-center text-muted-foreground py-1">
                      {day.trim()}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {days.map((d) => (
                    <div
                      key={d.date}
                      className={`
                        aspect-square rounded-lg flex items-center justify-center text-sm cursor-pointer transition-all
                        ${d.isChecked 
                          ? 'bg-gradient-to-br from-orange-500 to-amber-500 text-white font-medium shadow-lg' 
                          : 'bg-[#1a1f2e] text-muted-foreground hover:bg-[#252b3a]'
                        }
                        ${d.isToday ? 'ring-2 ring-orange-500 ring-opacity-50' : ''}
                      `}
                      title={d.isChecked ? t('rewards.checkedTooltip', { date: d.date }) : d.date}
                    >
                      {d.date.split('-')[2]}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Reward Tiers */}
          <div className="p-4 border-t">
            <div className="mb-3">
              <h3 className="font-medium text-white mb-2">{t('rewards.rewardsTiers')}</h3>
              <div className="grid grid-cols-3 gap-2">
                <div className="p-3 rounded-lg bg-gradient-to-br from-green-500/10 to-green-500/5 border border-green-500/20 text-center">
                  <div className="text-lg font-bold text-green-500">7</div>
                  <div className="text-xs text-muted-foreground">{t('rewards.days')}</div>
                  <div className="text-xs text-green-400">+20% {t('rewards.bonus')}</div>
                </div>
                <div className="p-3 rounded-lg bg-gradient-to-br from-blue-500/10 to-blue-500/5 border border-blue-500/20 text-center">
                  <div className="text-lg font-bold text-blue-500">14</div>
                  <div className="text-xs text-muted-foreground">{t('rewards.days')}</div>
                  <div className="text-xs text-blue-400">+50% {t('rewards.bonus')}</div>
                </div>
                <div className="p-3 rounded-lg bg-gradient-to-br from-purple-500/10 to-purple-500/5 border border-purple-500/20 text-center">
                  <div className="text-lg font-bold text-purple-500">30</div>
                  <div className="text-xs text-muted-foreground">{t('rewards.days')}</div>
                  <div className="text-xs text-purple-400">+100% {t('rewards.bonus')}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
