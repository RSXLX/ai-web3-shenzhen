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

interface ProfileDTO {
  id: number;
  address: string;
  username?: string | null;
  email?: string | null;
  version: number;
  created_at: string;
  updated_at: string;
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
    // trim trailing zeros then limit
    frac = frac.replace(/0+$/g, '').slice(0, maxFrac);
    const intFmt = Number(intPart).toLocaleString();
    return frac ? `${intFmt}.${frac}` : intFmt;
  };

  const baseUsername = profile?.username || '';
  const baseEmail = profile?.email || '';
  const dirty = useMemo(() => {
    return (username ?? '') !== baseUsername || (email ?? '') !== baseEmail;
  }, [username, email, baseUsername, baseEmail]);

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
        { expected_version: profile?.version ?? 0, username, email },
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
      <div className="p-6 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><User className="w-5 h-5" /> 个人空间</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col lg:flex-row gap-6">
              <div className="flex-1 space-y-3">
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4" />
                  <span className="text-sm text-muted-foreground">激活钱包</span>
                  <select
                    aria-label="选择激活钱包地址"
                    className="border rounded px-2 py-1 text-sm bg-black text-white"
                    value={activeAddress}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (dirty && typeof window !== 'undefined') {
                        const ok = window.confirm('当前表单有未保存的修改，确定切换地址吗？');
                        if (!ok) return;
                      }
                      setActiveAddress(next);
                    }}
                  >
                    {candidates.map((a) => (<option key={a} value={a}>{a.slice(0,6)}…{a.slice(-4)}</option>))}
                  </select>
                  <Button aria-label="刷新数据" title="刷新数据" variant="outline" size="sm" className="ml-2" onClick={() => activeAddress && fetchAll(activeAddress)} disabled={loading}>
                    {loading ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-1" />} {loading ? '加载中' : '刷新'}
                  </Button>
                  <Button
                    aria-label="复制地址"
                    variant="outline"
                    size="sm"
                    className="ml-2"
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
                      className="text-sm underline text-muted-foreground ml-2"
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
                    className="ml-2"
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
                {!activeAddress ? (
                  <p className="text-sm text-muted-foreground">请先连接钱包以加载个人信息</p>
                ) : loading ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div key={i} className="space-y-2">
                        <div className="h-3 w-20 bg-muted rounded animate-pulse" />
                        <div className="h-4 w-40 bg-muted rounded animate-pulse" />
                      </div>
                    ))}
                  </div>
                ) : profile ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-muted-foreground">用户名</p>
                      <p className="font-medium">{profile.username || '-'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">注册邮箱</p>
                      <p className="font-medium">{profile.email || '-'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">注册时间</p>
                      <p className="font-medium">{formatDateTime(profile.created_at)}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">尚未创建用户记录，保存信息时将自动创建。</p>
                )}
                {lastUpdated ? (
                  <p className="text-xs text-muted-foreground">最近更新：{formatDateTime(lastUpdated)}</p>
                ) : null}
              </div>
              <Separator orientation="vertical" className="hidden lg:block" />
              <div className="flex-1 space-y-3">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">我的排行榜</Badge>
                </div>
                {!activeAddress ? (
                  <p className="text-sm text-muted-foreground">请先连接钱包</p>
                ) : loading ? (
                  <div className="grid grid-cols-2 gap-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="border rounded p-2 space-y-2">
                        <div className="h-3 w-24 bg-muted rounded animate-pulse" />
                        <div className="h-4 w-16 bg-muted rounded animate-pulse" />
                      </div>
                    ))}
                  </div>
                ) : leaderRow ? (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    <div className="border rounded p-2">
                      <p className="text-xs text-muted-foreground">排名</p>
                      <p className="font-medium">{leaderRow.rank || 0}</p>
                    </div>
                    <div className="border rounded p-2">
                      <p className="text-xs text-muted-foreground">$ SCORE</p>
                      <p className="font-medium">{Number(leaderRow.dollar_score || 0).toLocaleString()}</p>
                    </div>
                    <div className="border rounded p-2">
                      <p className="text-xs text-muted-foreground">REF SCORE</p>
                      <p className="font-medium">{Number(leaderRow.ref_score || 0).toLocaleString()}</p>
                    </div>
                    <div className="border rounded p-2">
                      <p className="text-xs text-muted-foreground">PTS SCORE</p>
                      <p className="font-medium">{Number(leaderRow.pts_score || 0).toLocaleString()}</p>
                    </div>
                    <div className="border rounded p-2">
                      <p className="text-xs text-muted-foreground">MULTIPLIER</p>
                      <p className="font-medium">{leaderRow.multiplier}x</p>
                    </div>
                    <div className="border rounded p-2">
                      <p className="text-xs text-muted-foreground">TOTAL</p>
                      <p className="font-bold">{Number(leaderRow.total || 0).toLocaleString()}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">暂无排行榜数据</p>
                )}

                <div className="flex items-center gap-2">
                  <Badge variant="secondary">链上实时余额</Badge>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {!activeAddress ? (
                    <p className="text-sm text-muted-foreground">请先连接钱包</p>
                  ) : loading ? (
                    Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="border rounded p-2 space-y-2">
                        <div className="h-3 w-32 bg-muted rounded animate-pulse" />
                        <div className="h-4 w-24 bg-muted rounded animate-pulse" />
                        <div className="h-3 w-16 bg-muted rounded animate-pulse" />
                      </div>
                    ))
                  ) : onchainBalances.length === 0 ? (
                    <p className="text-sm text-muted-foreground">暂无</p>
                  ) : onchainBalances.map((b) => (
                    <div key={`on-${b.mint}`} className="border rounded p-2">
                      <p className="text-xs text-muted-foreground" title={b.mint}>{truncateAddress(b.mint, 4)}</p>
                      <p className="font-medium">{formatWithDecimals(b.amount, b.decimals)}</p>
                      <p className="text-xs text-muted-foreground">decimals: {b.decimals}</p>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-2 mt-4">
                  <Badge variant="secondary">本地余额记录</Badge>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {!activeAddress ? (
                    <p className="text-sm text-muted-foreground">请先连接钱包</p>
                  ) : loading ? (
                    Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="border rounded p-2 space-y-2">
                        <div className="h-3 w-32 bg-muted rounded animate-pulse" />
                        <div className="h-4 w-24 bg-muted rounded animate-pulse" />
                        <div className="h-3 w-16 bg-muted rounded animate-pulse" />
                      </div>
                    ))
                  ) : dbBalances.length === 0 ? (
                    <p className="text-sm text-muted-foreground">暂无</p>
                  ) : dbBalances.map((b) => (
                    <div key={`db-${b.mint}`} className="border rounded p-2">
                      <p className="text-xs text-muted-foreground" title={b.mint}>{truncateAddress(b.mint, 4)}</p>
                      <p className="font-medium">{formatWithDecimals(b.amount, b.decimals)}</p>
                      <p className="text-xs text-muted-foreground">decimals: {b.decimals}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {error && (
          <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>
        )}

        <Card>
          <CardHeader>
            <CardTitle>编辑个人信息</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="username">用户名</Label>
                <Input id="username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="输入用户名" aria-invalid={!!errors.username} aria-describedby="username-err" />
                {errors.username ? (
                  <p id="username-err" className="text-xs text-red-500 mt-1">{errors.username}</p>
                ) : null}
              </div>
              <div>
                <Label htmlFor="email">邮箱</Label>
                <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="输入邮箱" aria-invalid={!!errors.email} aria-describedby="email-err" />
                {errors.email ? (
                  <p id="email-err" className="text-xs text-red-500 mt-1">{errors.email}</p>
                ) : null}
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              {success ? (
                <span className="flex items-center text-green-600 text-sm mr-auto"><CheckCircle2 className="w-4 h-4 mr-1" /> {success}</span>
              ) : null}
              <Button onClick={handleSave} disabled={!activeAddress || loading || saving || !dirty || !!errors.username || !!errors.email} aria-disabled={!activeAddress || loading || saving || !dirty || !!errors.username || !!errors.email}>
                {saving ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : null}
                {saving ? '保存中…' : '保存'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </ResponsiveLayout>
  );
}