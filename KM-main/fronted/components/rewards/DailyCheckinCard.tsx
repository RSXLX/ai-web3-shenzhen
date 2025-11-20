'use client'

import { useEffect, useState } from 'react'
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider'
import { getRewardsConfig, getRewardsStatus, postRewardsCheckin, postRewardsClaim } from '@/lib/api/rewards'
import { Button } from '@/components/ui/button'
import { useChainId } from 'wagmi'
import { signIn } from 'next-auth/react'

type Cfg = { dailyAmount: number; paused: boolean; network: string }

export default function DailyCheckinCard() {
  const unified = useUnifiedWallet()
  const chainId = useChainId()
  const [cfg, setCfg] = useState<Cfg | null>(null)
  const [status, setStatus] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [txHash, setTxHash] = useState<string | null>(null)

  useEffect(() => {
    ;(async () => {
      const c = await getRewardsConfig()
      const s = await getRewardsStatus()
      setCfg(c?.data)
      setStatus(s?.data)
    })()
  }, [])

  const doLogin = async () => {
    if (unified.activeKind !== 'EVM') { unified.ensureConnect('EVM'); throw new Error('请连接 EVM 钱包') }
    const addr = unified.activeAddress
    if (!addr) throw new Error('未检测到钱包地址')
    const w = (globalThis as any).ethereum
    if (!w) throw new Error('未检测到 EVM 提供者')
    const nonceResp = await fetch('/api/auth/siwe/nonce')
    const nonceData = await nonceResp.json()
    const nonce = nonceData?.nonce
    const chain = chainId || 97
    const domain = typeof window !== 'undefined' ? window.location.host : 'localhost:3000'
    const uri = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'
    const siwe = { domain, address: addr, statement: 'Sign-In With Ethereum', uri, version: '1', chainId: chain, nonce, expirationTime: new Date(Date.now() + 5 * 60 * 1000).toISOString() }
    const signature = await w.request({ method: 'personal_sign', params: [JSON.stringify(siwe), addr] })
    const res = await signIn('credentials', { message: JSON.stringify(siwe), signature, redirect: false })
    if (!res || (res as any).error) throw new Error('登录失败')
  }

  const onCheckinAndClaim = async () => {
    setLoading(true)
    setError(null)
    setTxHash(null)
    try {
      await doLogin()
      const r1 = await postRewardsCheckin()
      if (!r1?.success) throw new Error(r1?.error?.message || '签到失败')
      const r2 = await postRewardsClaim({})
      if (!r2?.success) throw new Error(r2?.error?.message || '领取失败')
      setTxHash(r2?.data?.txHash || null)
      const s = await getRewardsStatus()
      setStatus(s?.data)
    } catch (e: any) {
      setError(String(e?.message || e))
    } finally {
      setLoading(false)
    }
  }

  const checked = !!status?.checkedToday
  const amt = cfg?.dailyAmount ?? 0

  return (
    <div className="p-4 rounded-md border bg-card text-card-foreground space-y-3">
      <div className="text-lg font-semibold">每日签到领取 KMARK</div>
      <div className="text-sm">今日状态：{checked ? '已签到' : '未签到'}</div>
      <div className="text-sm">每日额度：{amt} KMARK</div>
      {txHash && <div className="text-xs break-all">交易哈希：{txHash}</div>}
      {error && <div className="text-sm text-destructive">{error}</div>}
      <Button disabled={loading || cfg?.paused} onClick={onCheckinAndClaim}>
        {loading ? '处理中...' : (checked ? '已签到' : '连接钱包并领取')}
      </Button>
    </div>
  )
}