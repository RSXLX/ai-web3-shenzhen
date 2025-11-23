"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import { getRewardsConfig, getRewardsStatus, getClaimStatus, postRewardsCheckin } from '@/lib/api/rewards'
import { ensureAuth } from '@/lib/siwe'

type RewardsConfig = { dailyAmount: number; paused: boolean; network: string }
type CleanStatus = { checkedToday: boolean; streak: number; multiplier: number; actualAmount: number }
type CheckinResult = { ok: boolean; error?: string }

export function useCheckin(activeAddress?: string, chainId?: number) {
  const [config, setConfig] = useState<RewardsConfig | null>(null)
  const [status, setStatus] = useState<CleanStatus | null>(null)
  const [latestClaim, setLatestClaim] = useState<any>(null)
  const [claiming, setClaiming] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lockRef = useRef(false)
  const pollRef = useRef<NodeJS.Timeout | null>(null)
  const claimToastIdRef = useRef<string | null>(null)

  const refresh = useCallback(async () => {
    const [cfg, st] = await Promise.all([getRewardsConfig(), getRewardsStatus()])
    setConfig(cfg?.data ?? null)
    setStatus(st?.data ?? null)
  }, [])

  useEffect(() => { refresh() }, [refresh])

  const startPolling = useCallback(() => {
    if (pollRef.current) return
    setClaiming(true)
    if (!claimToastIdRef.current) {
      const id = toast.loading('领取处理中')
      claimToastIdRef.current = id
    }
    pollRef.current = setInterval(async () => {
      try {
        const cs = await getClaimStatus()
        const c = cs?.data?.claim ?? null
        setLatestClaim(c)
        if (c && c.status === 'pending') {
          setClaiming(true)
        }
        if (c && c.status === 'succeeded') {
          if (claimToastIdRef.current) toast.success('领取成功', { id: claimToastIdRef.current });
          claimToastIdRef.current = null
          setClaiming(false)
          if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
          await refresh()
        }
        if (c && c.status === 'failed') {
          if (claimToastIdRef.current) toast.error('领取失败', { id: claimToastIdRef.current });
          claimToastIdRef.current = null
          setClaiming(false)
          if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
          await refresh()
        }
      } catch {}
    }, 3000)
  }, [refresh])

  const stopPolling = useCallback(() => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
    setClaiming(false)
    if (claimToastIdRef.current) {
      toast.dismiss(claimToastIdRef.current)
      claimToastIdRef.current = null
    }
  }, [])

  const checkinFlow = useCallback(async (): Promise<CheckinResult> => {
    if (lockRef.current) return { ok: false, error: 'LOCKED' }
    lockRef.current = true
    setLoading(true); setError(null)
    try {
      const st = await getRewardsStatus()
      if (st?.data?.checkedToday) {
        toast.error('今天已经签到过啦')
        return { ok: false, error: 'ALREADY_CHECKED_IN' }
      }
      try {
        const r = await postRewardsCheckin()
        if (!r?.success) throw new Error(r?.error?.message || 'Check-in failed')
      } catch (e: any) {
        const msg = (e?.raw && e?.raw?.error) ? String(e.raw.error) : String(e?.message || e)
        if ((e?.status === 401) || msg.toLowerCase().includes('unauthorized')) {
          if (activeAddress && chainId) {
            const ok = await ensureAuth(activeAddress, chainId, { force: true })
            if (!ok) throw new Error('Auth required')
            const r2 = await postRewardsCheckin(); if (!r2?.success) throw new Error(r2?.error?.message || 'Check-in failed')
          } else { throw new Error('Auth required') }
        } else { throw e }
      }
      toast.success('签到成功')
      setStatus((prev) => prev ? { ...prev, checkedToday: true } as CleanStatus : prev)
      await refresh()
      startPolling()
      return { ok: true }
    } catch (e: any) {
      setError(String(e?.message || e))
      toast.error('签到失败')
      return { ok: false, error: String(e?.message || e) }
    } finally { setLoading(false); lockRef.current = false }
  }, [activeAddress, chainId, refresh, startPolling])

  useEffect(() => () => { stopPolling() }, [stopPolling])

  return useMemo(() => ({ config, status, latestClaim, loading, error, claiming, refresh, checkinFlow, startPolling, stopPolling }), [config, status, latestClaim, loading, error, claiming, refresh, checkinFlow, startPolling, stopPolling])
}