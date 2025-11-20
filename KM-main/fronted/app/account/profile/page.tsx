'use client';
export const dynamic = 'force-dynamic';

import { useEffect, useMemo, useState } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { useAccount } from 'wagmi';
import { useSearchParams } from 'next/navigation';
import { ResponsiveLayout } from '@/components/layout/ResponsiveLayout';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { User, Wallet, RefreshCw, Loader2, CheckCircle2 } from 'lucide-react';
import { truncateAddress, formatDateTime } from '@/lib/utils';
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider';
import XLogo from '@/components/ui/x-logo';
import { useI18n } from '@/lib/i18n/client';

interface ProfileDTO {
  id: number;
  address: string;
  username?: string | null;
  email?: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  twitter_username?: string | null;
  social_connections?: any;
}

interface MintBalanceItem { mint: string; amount: string; decimals: number }

export default function ProfilePage() {
  const solana = useWallet();
  const evm = useAccount();
  const unified = useUnifiedWallet();
  const searchParams = useSearchParams();
  const paramAddr = searchParams.get('wallet_address') || '';
  const solAddr = solana.publicKey ? solana.publicKey.toBase58() : '';
  const evmAddr = evm.address || '';

  const candidates = useMemo(() => {
    const arr = [paramAddr, unified.activeAddress, unified.address, solAddr, evmAddr].filter((s) => !!s);
    const uniq = Array.from(new Set(arr));
    return uniq;
  }, [paramAddr, unified.activeAddress, unified.address, solAddr, evmAddr]);

  const [activeAddress, setActiveAddress] = useState<string>('');
  const [profile, setProfile] = useState<ProfileDTO | null>(null);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [twitterUsername, setTwitterUsername] = useState('');
  const [onchainBalances, setOnchainBalances] = useState<MintBalanceItem[]>([]);
  const [dbBalances, setDbBalances] = useState<MintBalanceItem[]>([]);
  const [leaderRow, setLeaderRow] = useState<{ rank: number; address: string; username?: string | null; dollar_score: string; ref_score: string; pts_score: string; multiplier: number; total: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ username?: string; email?: string }>({});
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const { t } = useI18n();

  useEffect(() => {
    const initial = candidates[0] || (typeof window !== 'undefined' ? localStorage.getItem('unified_wallet_address') || '' : '');
    setActiveAddress(initial);
  }, [candidates]);

  const fetchAll = async (addr: string) => {
    if (!addr) return;
    setLoading(true);
    setError(null);
    try {
      const { apiClient } = await import('@/lib/apiClient');
      const prof = await apiClient.get('/api/user/profile', { query: { wallet_address: addr }, timeoutMs: 8000 });
      if (prof && prof.ok !== false) {
        setProfile(prof.data || prof);
        const p = prof.data || prof;
        setUsername(p.username || '');
        setEmail(p.email || '');
        setTwitterUsername(p.twitter_username || '');
      } else {
        setProfile(null);
      }

      const bal = await apiClient.get('/api/user/balance', { query: { wallet_address: addr }, timeoutMs: 12000 });
      if (bal && bal.ok !== false) {
        const onRaw = (bal.onchain && Array.isArray(bal.onchain) ? bal.onchain : bal.onchain?.balances) || [];
        const dbRaw = (bal.db && Array.isArray(bal.db) ? bal.db : bal.db?.balances) || [];
        setOnchainBalances(onRaw as MintBalanceItem[]);
        setDbBalances(dbRaw as MintBalanceItem[]);
      }

      const lb = await apiClient.get('/api/leaderboard/user', { query: { wallet_address: addr }, timeoutMs: 8000 });
      if (lb && lb.ok !== false) {
        const row = lb.row || lb.data?.row || lb.data || null;
        setLeaderRow(row);
      } else {
        setLeaderRow(null);
      }
      setLastUpdated(Date.now());
    } catch (e: any) {
      setError(e.message || '加载失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (activeAddress) fetchAll(activeAddress); }, [activeAddress]);

  const formatWithDecimals = (amountStr: string, decimals: number, maxFrac = 6): string => {
    if (!/^[0-9]+$/.test(amountStr)) return amountStr;
    if (decimals === 0) return Number(amountStr).toLocaleString();
    const s = amountStr.padStart(decimals + 1, '0');
    const intPart = s.slice(0, s.length - decimals) || '0';
    let frac = s.slice(-decimals);
    frac = frac.replace(/0+$/g, '').slice(0, maxFrac);
    const intFmt = Number(intPart).toLocaleString();
    return frac ? `${intFmt}.${frac}` : intFmt;
  };

  const baseUsername = profile?.username || '';
  const baseEmail = profile?.email || '';
  const baseTwitterUsername = profile?.twitter_username || '';
  const dirty = useMemo(() => {
    return (username ?? '') !== baseUsername || (email ?? '') !== baseEmail || (twitterUsername ?? '') !== baseTwitterUsername;
  }, [username, email, twitterUsername, baseUsername, baseEmail, baseTwitterUsername]);

  useEffect(() => {
    const nextErrors: { username?: string; email?: string } = {};
    const nameTrim = (username || '').trim();
    if (nameTrim && (nameTrim.length < 2 || nameTrim.length > 20)) {
      nextErrors.username = '用户名长度应为 2-20 个字符';
    }
    const emailTrim = (email || '').trim();
    if (emailTrim) {
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim);
      if (!emailOk) nextErrors.email = '邮箱格式不正确';
    }
    setErrors(nextErrors);
  }, [username, email]);

  const handleSave = async () => {
    if (!activeAddress) return;
    try {
      setSaving(true);
      setError(null);
      setSuccess(null);
      const { apiClient } = await import('@/lib/apiClient');
      const data = await apiClient.put(
        '/api/user/profile',
        { expected_version: profile?.version ?? 0, username, email, twitter_username: twitterUsername },
        { timeoutMs: 8000, query: { wallet_address: activeAddress } }
      );
      if (data && data.ok !== false) {
        await fetchAll(activeAddress);
        setSuccess('已保存');
        setTimeout(() => setSuccess(null), 2000);
      }
    } catch (e: any) {
      setError(e?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveLayout>
      <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-6">
        <Card className="overflow-hidden">
          <div className="bg-gradient-to-r from-blue-500 to-purple-600 p-6 text-white">
            <div className="flex flex-col md:flex-row items-center md:items-start gap-4">
              <div className="flex-shrink-0">
                <div className="w-16 h-16 rounded-full bg-white/20 flex items-center justify-center">
                  <User className="w-8 h-8 text-white" />
                </div>
              </div>
              <div className="text-center md:text-left">
                <h1 className="text-2xl font-bold">{profile?.username || '未设置用户名'}</h1>
                <p className="text-blue-100 mt-1">
                  {activeAddress ? truncateAddress(activeAddress, 6) : '未连接钱包'}
                </p>
                {profile?.twitter_username && (
                  <div className="flex items-center justify-center md:justify-start gap-1 mt-2 text-blue-100">
                    <span>X:</span>
                    <span className="font-medium">@{profile.twitter_username}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <CardContent className="p-4 -mt-10 pt-14">
            <div className="flex flex-col sm:flex-row flex-wrap items-center gap-2 justify-center md:justify-start">
              <div className="flex items-center gap-2 text-sm">
                <Wallet className="w-4 h-4" />
                <span className="text-muted-foreground">激活钱包</span>
              </div>
              <select
                aria-label="选择激活钱包地址"
                className="border rounded px-2 py-1 text-sm bg-black text-white flex-grow min-w-[120px] max-w-[200px]"
                value={activeAddress}
                onChange={(e) => {
                  const next = e.target.value;
                  if (dirty && typeof window !== 'undefined') {
                    const shouldSwitch = confirm('您有未保存的更改，切换钱包地址将丢失这些更改。\n\n是否要继续切换？');
                    if (!shouldSwitch) return;
                  }
                  setActiveAddress(next);
                }}
              >
                {candidates.map((a) => (<option key={a} value={a}>{a.slice(0,6)}…{a.slice(-4)}</option>))}
              </select>
              <div className="flex flex-wrap gap-1">
                <Button aria-label="刷新数据" title="刷新数据" variant="outline" size="sm" onClick={() => activeAddress && fetchAll(activeAddress)} disabled={loading}>
                  {loading ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-1" />} {loading ? '加载中' : '刷新'}
                </Button>
                <Button
                  aria-label="复制地址"
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    if (!activeAddress || typeof navigator === 'undefined') return;
                    try {
                      await navigator.clipboard.writeText(activeAddress);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    } catch {}
                  }}
                  disabled={!activeAddress}
                >
                  {copied ? '已复制' : '复制地址'}
                </Button>
                {activeAddress ? (
                  <a
                    className="text-sm underline text-muted-foreground"
                    href={(activeAddress.startsWith('0x') && activeAddress.length === 42)
                      ? `https://etherscan.io/address/${activeAddress}`
                      : `https://solscan.io/account/${activeAddress}`}
                    target="_blank" rel="noreferrer"
                    title="链上浏览"
                  >
                    链上浏览
                  </a>
                ) : null}
                <Button
                  aria-label="设为默认地址"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (!activeAddress || typeof window === 'undefined') return;
                    try {
                      localStorage.setItem('unified_wallet_address', activeAddress);
                      setSuccess('已设为默认');
                      setTimeout(() => setSuccess(null), 1500);
                    } catch {}
                  }}
                  disabled={!activeAddress}
                >
                  设为默认
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="w-5 h-5" /> 个人信息
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!activeAddress ? (
                  <p className="text-sm text-muted-foreground">请先连接钱包以加载个人信息</p>
                ) : loading ? (
                  <div className="space-y-4">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div key={i} className="space-y-2">
                        <div className="h-3 w-20 bg-muted rounded animate-pulse" />
                        <div className="h-4 w-40 bg-muted rounded animate-pulse" />
                      </div>
                    ))}
                  </div>
                ) : profile ? (
                  <div className="space-y-4">
                    <div className="flex justify-between items-center pb-2 border-b">
                      <span className="text-sm text-muted-foreground">用户名</span>
                      <p className="font-medium text-right">{profile.username || '-'}</p>
                    </div>
                    <div className="flex justify-between items-center pb-2 border-b">
                      <span className="text-sm text-muted-foreground">邮箱</span>
                      <p className="font-medium text-right max-w-[60%] truncate" title={profile.email || ''}>{profile.email || '-'}</p>
                    </div>
                    <div className="flex justify-between items-center pb-2 border-b">
                      <span className="text-sm text-muted-foreground">注册时间</span>
                      <p className="font-medium text-right text-sm">{formatDateTime(profile.created_at)}</p>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-muted-foreground">{t('social.x.label')}</span>
                      <p className="font-medium text-right">{profile.twitter_username ? `@${profile.twitter_username}` : '-'}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">尚未创建用户记录，保存信息时将自动创建。</p>
                )}
                {lastUpdated && (
                  <p className="text-xs text-muted-foreground mt-4">最近更新：{formatDateTime(lastUpdated)}</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <XLogo className="w-5 h-5 text-blue-400" />
                  {t('social.x.label')}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {profile?.twitter_username ? (
                    <div className="flex items-center justify-between p-3 rounded-lg border bg-blue-50">
                      <div className="flex items-center gap-2">
                        <XLogo className="w-5 h-5 text-blue-500" />
                        <span className="font-medium">@{profile.twitter_username}</span>
                      </div>
                      <Button 
                        variant="destructive" 
                        size="sm"
                        onClick={async () => {
                          if (typeof window !== 'undefined') {
                          const shouldDisconnect = confirm(t('social.x.disconnectConfirm'));
                            if (!shouldDisconnect) return;
                          }
                          try {
                            const { apiClient } = await import('@/lib/apiClient');
                            const result = await apiClient.delete(
                              '/api/user/social/twitter',
                              {},
                              { query: { wallet_address: activeAddress } }
                            );
                            if (result && result.ok !== false) {
                              setTwitterUsername('');
                              if (profile) {
                                setProfile({...profile, twitter_username: null});
                              }
                              setSuccess(t('social.x.disconnectSuccess'));
                              setTimeout(() => setSuccess(null), 3000);
                            }
                          } catch (e: any) {
                          setError(e?.message || t('social.x.disconnectFailed'));
                          }
                        }}
                      >
                        {t('social.x.disconnectButton')}
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <Button 
                        className="w-full"
                        variant="outline"
                        onClick={async () => {
                          if (typeof window !== 'undefined') {
                          const shouldConnect = confirm(t('social.x.connectBenefits'));
                            if (!shouldConnect) return;
                          }
                          try {
                            const { apiClient } = await import('@/lib/apiClient');
                            const result = await apiClient.get(
                              '/api/user/social/twitter',
                              { query: { wallet_address: activeAddress, action: 'connect' }, timeoutMs: 8000 }
                            );
                            if (result && result.ok) {
                              alert(t('social.x.connectRedirecting'));
                            }
                          } catch (e: any) {
                            setError(e?.message || t('social.x.connectFailed'));
                          }
                        }}
                      >
                        <XLogo className="w-4 h-4 mr-2" />
                        {t('social.x.connectLabel')}
                      </Button>
                      <p className="text-xs text-muted-foreground text-center">{t('social.x.connectHint')}</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <svg className="w-5 h-5 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                  我的排行榜
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!activeAddress ? (
                  <p className="text-sm text-muted-foreground">请先连接钱包</p>
                ) : loading ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="border rounded p-3 space-y-2">
                        <div className="h-3 w-16 bg-muted rounded animate-pulse" />
                        <div className="h-5 w-12 bg-muted rounded animate-pulse" />
                      </div>
                    ))}
                  </div>
                ) : leaderRow ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div className="border rounded p-3 text-center">
                      <p className="text-xs text-muted-foreground">排名</p>
                      <p className="font-medium text-lg">{leaderRow.rank || 0}</p>
                    </div>
                    <div className="border rounded p-3 text-center">
                      <p className="text-xs text-muted-foreground">$ SCORE</p>
                      <p className="font-medium">{Number(leaderRow.dollar_score || 0).toLocaleString()}</p>
                    </div>
                    <div className="border rounded p-3 text-center">
                      <p className="text-xs text-muted-foreground">REF SCORE</p>
                      <p className="font-medium">{Number(leaderRow.ref_score || 0).toLocaleString()}</p>
                    </div>
                    <div className="border rounded p-3 text-center">
                      <p className="text-xs text-muted-foreground">PTS SCORE</p>
                      <p className="font-medium">{Number(leaderRow.pts_score || 0).toLocaleString()}</p>
                    </div>
                    <div className="border rounded p-3 text-center">
                      <p className="text-xs text-muted-foreground">倍数</p>
                      <p className="font-medium">{leaderRow.multiplier}x</p>
                    </div>
                    <div className="border rounded p-3 text-center bg-muted">
                      <p className="text-xs text-muted-foreground">总计</p>
                      <p className="font-bold text-lg">{Number(leaderRow.total || 0).toLocaleString()}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">暂无排行榜数据</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  余额信息
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-6">
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <svg className="w-4 h-4 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5.121 17.804A13.937 13.937 0 0112 16c2.5 0 4.847.655 6.879 1.804M15 10a3 3 0 11-6 0 3 3 0 016 0zm6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <h3 className="font-medium">链上实时余额</h3>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3">
                      {!activeAddress ? (
                        <p className="text-sm text-muted-foreground">请先连接钱包</p>
                      ) : loading ? (
                        Array.from({ length: 4 }).map((_, i) => (
                          <div key={i} className="border rounded p-3 space-y-2">
                            <div className="h-3 w-24 bg-muted rounded animate-pulse" />
                            <div className="h-5 w-16 bg-muted rounded animate-pulse" />
                            <div className="h-2 w-12 bg-muted rounded animate-pulse" />
                          </div>
                        ))
                      ) : onchainBalances.length === 0 ? (
                        <p className="text-sm text-muted-foreground">暂无</p>
                      ) : onchainBalances.map((b) => (
                        <div key={`on-${b.mint}`} className="border rounded p-3">
                          <p className="text-xs text-muted-foreground truncate" title={b.mint}>{truncateAddress(b.mint, 4)}</p>
                          <p className="font-medium text-lg">{formatWithDecimals(b.amount, b.decimals)}</p>
                          <p className="text-xs text-muted-foreground mt-1">小数位: {b.decimals}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <svg className="w-4 h-4 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                      </svg>
                      <h3 className="font-medium">本地余额记录</h3>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3">
                      {!activeAddress ? (
                        <p className="text-sm text-muted-foreground">请先连接钱包</p>
                      ) : loading ? (
                        Array.from({ length: 4 }).map((_, i) => (
                          <div key={i} className="border rounded p-3 space-y-2">
                            <div className="h-3 w-24 bg-muted rounded animate-pulse" />
                            <div className="h-5 w-16 bg-muted rounded animate-pulse" />
                            <div className="h-2 w-12 bg-muted rounded animate-pulse" />
                          </div>
                        ))
                      ) : dbBalances.length === 0 ? (
                        <p className="text-sm text-muted-foreground">暂无</p>
                      ) : dbBalances.map((b) => (
                        <div key={`db-${b.mint}`} className="border rounded p-3">
                          <p className="text-xs text-muted-foreground truncate" title={b.mint}>{truncateAddress(b.mint, 4)}</p>
                          <p className="font-medium text-lg">{formatWithDecimals(b.amount, b.decimals)}</p>
                          <p className="text-xs text-muted-foreground mt-1">小数位: {b.decimals}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <svg className="w-5 h-5 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
              编辑个人信息
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="username">用户名</Label>
                <Input 
                  id="username" 
                  value={username} 
                  onChange={(e) => setUsername(e.target.value)} 
                  placeholder="输入用户名" 
                  aria-invalid={!!errors.username} 
                  aria-describedby="username-err" 
                />
                {errors.username ? (
                  <p id="username-err" className="text-xs text-red-500 mt-1 flex items-center gap-1">
                    <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                    </svg>
                    {errors.username}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                    <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                    </svg>
                    设置您的显示名称
                  </p>
                )}
              </div>
              <div>
                <Label htmlFor="email">邮箱</Label>
                <Input 
                  id="email" 
                  type="email" 
                  value={email} 
                  onChange={(e) => setEmail(e.target.value)} 
                  placeholder="输入邮箱" 
                  aria-invalid={!!errors.email} 
                  aria-describedby="email-err" 
                />
                {errors.email ? (
                  <p id="email-err" className="text-xs text-red-500 mt-1 flex items-center gap-1">
                    <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                    </svg>
                    {errors.email}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                    <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                    </svg>
                    用于接收重要通知
                  </p>
                )}
              </div>
              <div>
                <Label htmlFor="twitter">{t('social.x.label')}</Label>
                <div className="flex">
                  <span className="inline-flex items-center px-3 rounded-l-md border border-r-0 border-gray-300 bg-gray-50 text-gray-500 text-sm">@</span>
                  <Input 
                    id="twitter" 
                    value={twitterUsername} 
                    onChange={(e) => setTwitterUsername(e.target.value)} 
                    placeholder={t('social.x.usernamePlaceholder')} 
                    className="rounded-l-none" 
                  />
                </div>
                <p className="text-xs text-muted-foreground mt-1">{t('social.x.connectHint')}</p>
              </div>
            </div>
            <div className="mt-6 flex flex-col sm:flex-row justify-between gap-4">
              {success && (
                <span className="flex items-center text-green-600 text-sm">
                  <CheckCircle2 className="w-4 h-4 mr-1" /> {success}
                </span>
              )}
              <div className="flex flex-col sm:flex-row gap-2 ml-auto sm:ml-0">
                <Button 
                  onClick={handleSave} 
                  disabled={!activeAddress || loading || saving || !dirty || !!errors.username || !!errors.email} 
                  aria-disabled={!activeAddress || loading || saving || !dirty || !!errors.username || !!errors.email}
                  className="min-w-[120px]"
                >
                  {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : (
                    <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                  {saving ? '保存中…' : '保存更改'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </div>
    </ResponsiveLayout>
  );
}