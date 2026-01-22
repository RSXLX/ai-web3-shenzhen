'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Calendar } from 'lucide-react'
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider'
import { useChainId } from 'wagmi'
import { useI18n } from '@/lib/i18n/client'
import { getRewardsStatus, getRewardsConfig } from '@/lib/api/rewards'
import { useCheckin } from '@/lib/hooks/useCheckin'
import { getKmarkBalance } from '@/lib/api/wallet'
 
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Loader2, Sparkles, Trophy, CheckCircle, AlertCircle } from 'lucide-react'

interface CompleteCheckinFlowProps {
  className?: string
  variant?: 'outline' | 'default' | 'ghost' | 'secondary'
  size?: 'sm' | 'default' | 'lg' | 'icon'
  showIcon?: boolean
  showText?: boolean
  onComplete?: () => void
}

interface CheckinStatus {
  checkedToday: boolean
  streak: number
  actualAmount: number
  latestClaim?: {
    status: string
    txHash?: string
  }
  canClaim?: boolean
}

export default function CompleteCheckinFlow({ 
  className = '', 
  variant = 'outline', 
  size = 'sm',
  showIcon = true,
  showText = true,
  onComplete
}: CompleteCheckinFlowProps) {
  const { t } = useI18n()
  const unified = useUnifiedWallet()
  const chainId = useChainId()
  const { latestClaim, checkinFlow } = useCheckin(unified?.activeAddress, chainId)
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState<CheckinStatus | null>(null)
  const [showProcessingModal, setShowProcessingModal] = useState(false)
  const [showResultModal, setShowResultModal] = useState(false)
  const [resultType, setResultType] = useState<'success' | 'already_claimed' | 'error'>('success')
  const [resultMessage, setResultMessage] = useState('')
  const [txHash, setTxHash] = useState<string | null>(null)

  const requiredNetwork = 97
  const networkMismatch = false

  // Check current status before processing
  const checkStatus = async (): Promise<CheckinStatus | null> => {
    try {
      const [statusRes, configRes] = await Promise.all([
        getRewardsStatus(),
        getRewardsConfig()
      ])
      
      const statusData = statusRes?.data
      const configData = configRes?.data
      
      if (!statusData || !configData) return null
      
      // Determine if user can claim (has checked in but not claimed)
      const canClaim = statusData.checkedToday && 
                       statusData.latestClaim?.status === 'pending'
      
      return {
        checkedToday: statusData.checkedToday,
        streak: statusData.streak || 0,
        actualAmount: statusData.actualAmount || configData.dailyAmount || 100,
        latestClaim: statusData.latestClaim,
        canClaim
      }
    } catch (error) {
      console.error('Failed to check status:', error)
      return null
    }
  }

  const onCompleteCheckin = async () => {
    if (loading || !unified.activeAddress) return
    setLoading(true)
    try {
      const res = await checkinFlow()
      if (res?.ok) {
        // 组件不再自行展示弹窗，由 Hook 的 toast 统一提示
        onComplete?.()
      } else {
        // 保持界面不动
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Button 
        variant={variant} 
        size={size} 
        className={className}
        onClick={onCompleteCheckin}
        disabled={loading || !unified.activeAddress}
      >
        {showIcon && <Calendar className="w-4 h-4" />}
        {showText && (
          <span className={showIcon ? 'ml-2' : ''}>
            {loading ? (t('rewards.checkingIn') || '签到中...') : t('rewards.dailyCheckin')}
          </span>
        )}
      </Button>

      {/* Processing Modal */}
      <Dialog open={showProcessingModal} onOpenChange={setShowProcessingModal}>
        <DialogContent className="sm:max-w-md">
          <div className="flex flex-col items-center justify-center py-8">
            <Loader2 className="w-12 h-12 animate-spin text-primary mb-4" />
            <DialogTitle className="text-center text-lg font-semibold mb-2">
              正在处理签到...
            </DialogTitle>
            <DialogDescription className="text-center">
              请稍候，正在验证您的签到状态
            </DialogDescription>
          </div>
        </DialogContent>
      </Dialog>

      {/* Result Modal */}
      <Dialog open={showResultModal} onOpenChange={setShowResultModal}>
        <DialogContent className="sm:max-w-md">
          <div className="flex flex-col items-center justify-center py-6">
            {resultType === 'success' && (
              <>
                <CheckCircle className="w-16 h-16 text-green-500 mb-4" />
                <DialogTitle className="text-center text-xl font-bold mb-2">
                  签到成功！
                </DialogTitle>
                <DialogDescription className="text-center text-base mb-4">
                  {resultMessage}
                </DialogDescription>
                {txHash && (
                  <div className="text-xs text-muted-foreground text-center break-all bg-muted rounded p-2 w-full">
                    交易哈希: {txHash}
                  </div>
                )}
              </>
            )}
            
            {resultType === 'already_claimed' && (
              <>
                <Sparkles className="w-16 h-16 text-yellow-500 mb-4" />
                <DialogTitle className="text-center text-xl font-bold mb-2">
                  今日已签到
                </DialogTitle>
                <DialogDescription className="text-center text-base mb-4">
                  {resultMessage}
                </DialogDescription>
                <div className="text-sm text-muted-foreground text-center">
                  连续签到天数: {status?.streak || 0} 天
                </div>
              </>
            )}
            
            {resultType === 'error' && (
              <>
                <AlertCircle className="w-16 h-16 text-red-500 mb-4" />
                <DialogTitle className="text-center text-xl font-bold mb-2">
                  签到失败
                </DialogTitle>
                <DialogDescription className="text-center text-base mb-4">
                  {resultMessage}
                </DialogDescription>
              </>
            )}
            
            <Button 
              onClick={() => setShowResultModal(false)} 
              className="mt-6 w-full"
              variant={resultType === 'error' ? 'destructive' : 'default'}
            >
              确定
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
