"use client"

import { useEffect, useState } from 'react'
import { getRewardsCalendar, getRewardsStatus, getRewardsConfig } from '@/lib/api/rewards'
import { useI18n } from '@/lib/i18n/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default function RewardsCalendarPage() {
  const { t, locale } = useI18n()
  const [calendar, setCalendar] = useState<any>(null)
  const [status, setStatus] = useState<any>(null)
  const [cfg, setCfg] = useState<any>(null)
  const [currentDate, setCurrentDate] = useState(new Date())

  useEffect(() => {
    const load = async () => {
      const [calRes, stRes, cfgRes] = await Promise.all([getRewardsCalendar(), getRewardsStatus(), getRewardsConfig()])
      setCalendar(calRes?.data)
      setStatus(stRes?.data)
      setCfg(cfgRes?.data)
    }
    load()
  }, [])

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

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-xl mx-auto space-y-6">
        <Card className="bg-[#0f1420] border-[#1d2535]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><span className="inline-block w-5 h-5 rounded-full bg-yellow-500"></span>{t('rewards.currentStreak')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <div className="text-xs text-[#a3b1c6] mb-1">{t('rewards.streak')}</div>
                <div className="text-2xl font-bold text-white">{streak}</div>
              </div>
              <div>
                <div className="text-xs text-[#a3b1c6] mb-1">{t('rewards.multiplier')}</div>
                <div className="text-2xl font-bold text-white">{multiplier}x</div>
              </div>
              <div>
                <div className="text-xs text-[#a3b1c6] mb-1">{t('rewards.todayReward')}</div>
                <div className="text-2xl font-bold text-orange-400">{actual} KMARK</div>
              </div>
            </div>
            <div className="text-xs text-[#a3b1c6] mt-2">{t('rewards.baseReward')}: {base} KMARK</div>
          </CardContent>
        </Card>

        <Card className="bg-[#0f1420] border-[#1d2535]">
          <CardHeader className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2"><span className="inline-block w-5 h-5 rounded-full bg-orange-500"></span>{t('rewards.calendarTitle')}</CardTitle>
            <div className="text-sm text-[#a3b1c6]">{new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : 'en-US', { year: 'numeric', month: 'long' }).format(currentDate)}</div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-7 gap-2">
              {days.map((d) => (
                <div key={d.date} className={`w-10 h-10 rounded-full flex flex-col items-center justify-center text-center border ${d.isChecked ? 'bg-[#182136] border-[#24304a] text-white' : 'bg-[#0b0f18] border-[#1d2535] text-[#a3b1c6]'} ${d.isToday ? 'ring-2 ring-orange-500' : ''}`}>
                  <div className="text-xs">{d.date.split('-')[2]}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-[#0f1420] border-[#1d2535]">
          <CardHeader>
            <CardTitle>{t('rewards.tiers')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-3">
              <div className="p-4 rounded-xl bg-[#0b0f18] border border-[#1d2535] text-center">
                <div className="text-2xl font-bold text-green-500">7</div>
                <div className="text-xs text-[#a3b1c6] mb-1">{t('rewards.days')}</div>
                <div className="text-xs text-[#a3b1c6]">+20% {t('rewards.bonus')}</div>
                <div className="text-sm font-bold text-white mt-1">{Math.round(base*1.2)} KMARK</div>
              </div>
              <div className="p-4 rounded-xl bg-[#0b0f18] border border-[#1d2535] text-center">
                <div className="text-2xl font-bold text-blue-500">14</div>
                <div className="text-xs text-[#a3b1c6] mb-1">{t('rewards.days')}</div>
                <div className="text-xs text-[#a3b1c6]">+50% {t('rewards.bonus')}</div>
                <div className="text-sm font-bold text-white mt-1">{Math.round(base*1.5)} KMARK</div>
              </div>
              <div className="p-4 rounded-xl bg-[#0b0f18] border border-[#1d2535] text-center">
                <div className="text-2xl font-bold text-purple-500">30</div>
                <div className="text-xs text-[#a3b1c6] mb-1">{t('rewards.days')}</div>
                <div className="text-xs text-[#a3b1c6]">+100% {t('rewards.bonus')}</div>
                <div className="text-sm font-bold text-white mt-1">{Math.round(base*2.0)} KMARK</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}