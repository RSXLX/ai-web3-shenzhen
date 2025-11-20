'use client'

import { Button } from '@/components/ui/button'
import dynamic from 'next/dynamic'
import { CalendarIcon } from 'lucide-react'
import { useI18n } from '@/lib/i18n/client'

const DailyCheckinDrawer = dynamic(() => import('@/components/rewards/DailyCheckinDrawer'), { ssr: false })

export default function RewardsPage() {
  const { t } = useI18n()
  
  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-md mx-auto text-center">
        <h1 className="text-2xl font-bold mb-6">{t('rewards.dailyCheckinRewards')}</h1>
        <p className="text-muted-foreground mb-8">{t('rewards.dailyCheckinDescription')}</p>
        
        <DailyCheckinDrawer>
          <Button className="bg-primary hover:bg-primary/90">
            <CalendarIcon className="w-4 h-4 mr-2" />
            {t('rewards.checkInNow')}
          </Button>
        </DailyCheckinDrawer>
      </div>
    </div>
  )
}