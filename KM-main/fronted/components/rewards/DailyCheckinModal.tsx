'use client'

import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider'
import UnifiedConnectModal from '@/components/wallet/UnifiedConnectModal'
import { getRewardsConfig, getRewardsStatus, postRewardsCheckin, postRewardsClaim } from '@/lib/api/rewards'
import { useChainId } from 'wagmi'
import { signIn } from 'next-auth/react'

export default function DailyCheckinModal() {
  const unified = useUnifiedWallet()
  const chainId = useChainId()
  const [open, setOpen] = useState(false)
  const [cfg, setCfg] = useState<any>(null)
  const [status, setStatus] = useState<any>(null)
  const [step, setStep] = useState<'idle'|'loggingIn'|'checkingIn'|'claiming'|'success'|'error'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [txHash, setTxHash] = useState<string | null>(null)
  const [connectOpen, setConnectOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    ;(async () => {
      const c = await getRewardsConfig()
      const s = await getRewardsStatus()
      setCfg(c?.data)
      setStatus(s?.data)
    })()
  }, [open])

  const doLogin = async () => {
    setStep('loggingIn')
    setError(null)
    const k = unified.activeKind
    if (k !== 'EVM') { unified.ensureConnect('EVM'); throw new Error('请连接 EVM 钱包') }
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

  const onAction = async () => {
    try {
      await doLogin()
      setStep('checkingIn')
      const r1 = await postRewardsCheckin()
      if (!r1?.success) throw new Error(r1?.error?.message || '签到失败')
      setStep('claiming')
      const r2 = await postRewardsClaim({})
      if (!r2?.success) throw new Error(r2?.error?.message || '领取失败')
      setTxHash(r2?.data?.txHash || null)
      const s = await getRewardsStatus()
      setStatus(s?.data)
      setStep('success')
    } catch (e: any) {
      setError(String(e?.message || e))
      setStep('error')
    }
  }

  const networkOk = unified.activeKind === 'EVM' && (chainId === 56 || chainId === 97)
  const checked = !!status?.checkedToday
  const amt = cfg?.dailyAmount ?? 0

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="default">每日签到领取</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>每日签到领取 KMARK</DialogTitle>
          <DialogDescription>
            每日额度 {amt} KMARK，当前网络 {networkOk ? (chainId === 97 ? 'BSC 测试网' : 'BSC 主网') : '未连接或错误网络'}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="text-xs text-muted-foreground">
            步骤：1) 连接钱包 2) 钱包签名登录 3) 签到并领取
          </div>
          {!networkOk && (
            <div className="text-sm text-destructive">请连接 EVM 钱包并切换到 BSC 主/测试网</div>
          )}
          {step === 'idle' && (
            <div className="space-y-2">
              <div className="text-sm">今日状态：{checked ? '已签到' : '未签到'}</div>
              {(!networkOk || !unified.connected) ? (
                <div className="flex gap-2">
                  <Button onClick={() => setConnectOpen(true)}>连接钱包</Button>
                  <Button variant="outline" onClick={() => unified.switchNetwork(97)}>切换到 BSC 测试网</Button>
                </div>
              ) : (
                <Button disabled={cfg?.paused} onClick={onAction}>{checked ? '已签到' : '签到并领取'}</Button>
              )}
            </div>
          )}
          {step === 'loggingIn' && <div className="text-sm">正在登录...</div>}
          {step === 'checkingIn' && <div className="text-sm">正在签到...</div>}
          {step === 'claiming' && <div className="text-sm">正在领取并等待交易确认...</div>}
          {step === 'success' && (
            <div className="space-y-2">
              <div className="text-sm">领取成功</div>
              {txHash && <div className="text-xs break-all">交易哈希：{txHash}</div>}
              <Button onClick={() => setOpen(false)}>关闭</Button>
            </div>
          )}
          {step === 'error' && (
            <div className="space-y-2">
              {error && <div className="text-sm text-destructive">{error}</div>}
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => { setStep('idle'); setError(null); setTxHash(null) }}>返回</Button>
                <Button onClick={onAction}>重试</Button>
              </div>
            </div>
          )}
        </div>
        <DialogFooter>
          <div className="flex items-center justify-between w-full">
            <div className="text-xs text-muted-foreground">请先在测试网验证，确保 Gas 充足</div>
            <Button variant="outline" onClick={() => unified.switchNetwork(97)}>切换到 BSC 测试网</Button>
          </div>
        </DialogFooter>
      </DialogContent>
      <UnifiedConnectModal open={connectOpen} onClose={() => setConnectOpen(false)} />
    </Dialog>
  )
}