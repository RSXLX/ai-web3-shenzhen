'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Calendar } from 'lucide-react'
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider'
import { useChainId } from 'wagmi'
import { useI18n } from '@/lib/i18n/client'
import { getRewardsStatus, getRewardsConfig } from '@/lib/api/rewards'
import { useCheckin } from '@/lib/hooks/useCheckin'
import { getKmarkBalance } from '@/lib/api/wallet'
 

interface DirectCheckinButtonProps {
  className?: string
  variant?: 'outline' | 'default' | 'ghost' | 'secondary'
  size?: 'sm' | 'default' | 'lg' | 'icon'
  showIcon?: boolean
  showText?: boolean
}

export default function DirectCheckinButton({ 
  className = '', 
  variant = 'outline', 
  size = 'sm',
  showIcon = true,
  showText = true
}: DirectCheckinButtonProps) {
  const { t } = useI18n()
  const unified = useUnifiedWallet()
  const chainId = useChainId()
  const { loading, checkinFlow } = useCheckin(unified?.activeAddress, chainId)

  const requiredNetwork = 97
  const networkMismatch = false

  const onDirectCheckin = async () => { await checkinFlow() }

  return (
    <Button 
      variant={variant} 
      size={size} 
      className={className}
      onClick={onDirectCheckin}
      disabled={loading || !unified.activeAddress}
    >
      {showIcon && <Calendar className="w-4 h-4" />}
      {showText && (
        <span className={showIcon ? 'ml-2' : ''}>
          {loading ? (t('rewards.checkingIn') || 'Checking In...') : t('rewards.dailyCheckin')}
        </span>
      )}
    </Button>
  )
}
import { ensureAuth } from '@/lib/siwe'