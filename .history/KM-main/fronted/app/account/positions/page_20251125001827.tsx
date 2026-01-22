'use client';
export const dynamic = 'force-dynamic';

import { useEffect, useState, useMemo } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider';
import { useSearchParams, useRouter } from 'next/navigation';
import { useChainId } from 'wagmi';
import { ensureAuth } from '@/lib/siwe';
import { ResponsiveLayout } from '@/components/layout/ResponsiveLayout';
import { useI18n } from '@/lib/i18n/client';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { AlertCircle, TrendingUp, TrendingDown, Clock, DollarSign } from 'lucide-react';
import { formatKMARK, formatDateTime } from '@/lib/utils';
import { Alert, AlertDescription } from '@/components/ui/alert';

interface Position {
  id: number;
  wallet_address: string;
  market_address: string;
  bet_address?: string;
  position_type: 'OPEN' | 'CLOSE';
  selected_team: number;
  amount: number;
  multiplier_bps: number;
  odds_home_bps?: number;
  odds_away_bps?: number;
  payout_expected: number;
  status: number;
  is_claimed: boolean;
  pnl: number;
  fee_paid: number;
  close_price?: number;
  close_pnl?: number;
  timestamp: string;
  created_at: string;
  updated_at: string;
  closed_at?: string;
  transaction_signature?: string;
  confirmation_status: string;
  market?: {
    fixture_id: string;
    home_team: string;
    away_team: string;
    status: number;
  };
}

interface UserStats {
  total_positions: number;
  open_positions: number;
  closed_positions: number;
  won_positions: number;
  lost_positions: number;
  total_volume: number;
  total_pnl: number;
  total_fees_paid: number;
  win_rate: number;
}

const STATUS_LABELS = {
  1: t('positions.status.1'),
  2: t('positions.status.2'),
  3: t('positions.status.3'),
  4: t('positions.status.4'),
  5: t('positions.status.5'),
  6: t('positions.status.6')
};

const STATUS_COLORS = {
  1: 'bg-blue-100 text-blue-800',
  2: 'bg-green-100 text-green-800',
  3: 'bg-red-100 text-red-800',
  4: 'bg-gray-100 text-gray-800',
  5: 'bg-yellow-100 text-yellow-800',
  6: 'bg-purple-100 text-purple-800'
};


function bpsToMultiplier(bps: number): number {
  return bps / 10000;
}

export default function PositionsPage() {
  const { t } = useI18n();
  const wallet = useWallet();
  const uw = useUnifiedWallet();
  const { t } = useI18n();
  const searchParams = useSearchParams();
  const router = useRouter();
  const paramAddr = searchParams.get('wallet_address') || null;
  const walletAddr = paramAddr || uw.activeAddress || uw.address || (wallet.publicKey ? wallet.publicKey.toBase58() : null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [userStats, setUserStats] = useState<UserStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closingPosition, setClosingPosition] = useState<number | null>(null);
  const [closePrice, setClosePrice] = useState('');
  // 顶部筛选：状态与赛事ID
  const [filterStatus, setFilterStatus] = useState<'all' | 'open' | 'closed'>('all');
  const [fixtureIdFilter, setFixtureIdFilter] = useState<string>('');
  const chainId = useChainId();
  const [needLogin, setNeedLogin] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(false);

  const checkAuth = async () => {
    if (!walletAddr) return;
    setCheckingAuth(true);
    try {
      const r = await fetch('/api/debug/auth', { cache: 'no-store' });
      const j = await r.json();
      const has = !!(j?.data?.user_token_present ?? j?.user_token_present);
      setNeedLogin(!has);
    } catch {}
    setCheckingAuth(false);
  };

  // 首次进入页面时：若没有查询参数且未连接，但本地存在已登录地址，则自动回显并尝试连接
  useEffect(() => {
    let done = false;
    const tryAutoFillAndConnect = () => {
      if (done) return;
      const hasParam = !!paramAddr;
      const isConnected = !!uw.activeAddress || !!uw.address || !!wallet.publicKey;
      if (hasParam || isConnected) return;
      try {
        if (typeof window !== 'undefined') {
          const cachedAddr = localStorage.getItem('unified_wallet_address') || '';
          const cachedKind = localStorage.getItem('unified_wallet_kind') || '';
          if (cachedAddr && /^[0-9a-zA-Z]{20,}$/.test(cachedAddr)) {
            const url = new URL(window.location.href);
            url.searchParams.set('wallet_address', cachedAddr);
            router.replace(url.pathname + '?' + url.searchParams.toString());
            done = true;
          }
          if (cachedKind === 'EVM') {
            uw.ensureConnect('EVM');
          }
        }
      } catch {}
    };
    tryAutoFillAndConnect();
    // 仅在初次渲染时尝试一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 获取持仓数据
  const fetchPositions = async () => {
    if (!walletAddr) return;
    
    setLoading(true);
    setError(null);
    
    try {
      const { apiClient } = await import('@/lib/apiClient');
      const data = await apiClient.get(`/api/positions`, {
        query: {
          wallet_address: walletAddr,
          limit: 100,
          ...(filterStatus !== 'all' ? { status: filterStatus } : {}),
          ...(fixtureIdFilter ? { fixture_id: fixtureIdFilter } : {}),
        },
        timeoutMs: 10000,
      });
      
      if (!data || data.ok === false) {
        throw new Error(data.error || '获取持仓数据失败');
      }
      
      setPositions(data.positions || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // 获取用户统计
  const fetchUserStats = async () => {
    if (!walletAddr) return;
    
    try {
      const { apiClient } = await import('@/lib/apiClient');
      const data = await apiClient.get(`/api/users/stats`, {
        query: { wallet_address: walletAddr },
        timeoutMs: 8000,
      });
      
      if (data && data.ok !== false) {
        setUserStats(data.stats);
      }
    } catch (err) {
      console.error('获取用户统计失败:', err);
    }
  };

  useEffect(() => {
    fetchPositions();
    fetchUserStats();
    checkAuth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallet.publicKey, uw.activeAddress, uw.address, paramAddr, filterStatus, fixtureIdFilter]);

  // 处理平仓
  const handleClosePosition = async (positionId: number) => {
    if (!walletAddr) return;
    
    try {
      const { apiClient } = await import('@/lib/apiClient');
      const data = await apiClient.post('/api/v1/compat/positions/close', {
        position_id: positionId,
        wallet_address: walletAddr,
        close_price: closePrice ? parseFloat(closePrice) : null,
      }, { timeoutMs: 10000 });
      
      if (!data || data.ok === false) {
        throw new Error(data.error || '平仓失败');
      }

      // 刷新数据
      await fetchPositions();
      await fetchUserStats();
      
      setClosingPosition(null);
      setClosePrice('');
      
    } catch (err: any) {
      setError(err.message);
    }
  };

  // 分离开仓和平仓记录
  const { openPositions, closedPositions } = useMemo(() => {
    const open = positions.filter(p => p.position_type === 'OPEN' && p.status === 1);
    const closed = positions.filter(p => p.position_type === 'CLOSE' || p.status !== 1);
    return { openPositions: open, closedPositions: closed };
  }, [positions]);

  // 本地聚合兜底统计（当后端 stats 缺失时使用）
  const aggStats = useMemo(() => {
    const total_positions = positions.length;
    const open_positions = openPositions.length;
    const closed_positions = closedPositions.length;
    const won_positions = positions.filter(p => p.status === 2).length;
    const lost_positions = positions.filter(p => p.status === 3).length;
    const total_volume = positions.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const total_pnl = positions.reduce((sum, p) => sum + (Number(p.pnl) || 0), 0);
    const total_fees_paid = positions.reduce((sum, p) => sum + (Number(p.fee_paid) || 0), 0);
    const win_rate = total_positions ? won_positions / total_positions : 0;
    return { total_positions, open_positions, closed_positions, won_positions, lost_positions, total_volume, total_pnl, total_fees_paid, win_rate } as UserStats;
  }, [positions, openPositions, closedPositions]);

  const renderPositionCard = (position: Position, showCloseButton = false) => (
    <Card key={position.id} className="mb-4">
      <CardContent className="p-4">
        <div className="flex justify-between items-start mb-3">
          <div>
            <h3 className="font-semibold">
                {(position.market?.home_team ?? (position as any).market?.home_name ?? t('positions.card.home'))} {t('positions.card.vs')} {(position.market?.away_team ?? (position as any).market?.away_name ?? t('positions.card.away'))}
              </h3>
            <p className="text-sm text-muted-foreground">
                {t('positions.card.choice')}: {position.selected_team === 1 ? (position.market?.home_team ?? (position as any).market?.home_name ?? t('positions.card.home')) : (position.market?.away_team ?? (position as any).market?.away_name ?? t('positions.card.away'))}
            </p>
          </div>
          <Badge className={STATUS_COLORS[position.status as keyof typeof STATUS_COLORS]}>
            {STATUS_LABELS[position.status as keyof typeof STATUS_LABELS]}
          </Badge>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-6 gap-4 mb-3">
          <div>
            <p className="text-xs text-muted-foreground">{t('positions.card.betAmount')}</p>
            <p className="font-medium">{formatKMARK(Number(position.amount))}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t('positions.card.leverage')}</p>
            <p className="font-medium">{bpsToMultiplier(position.multiplier_bps)}x</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t('positions.card.expectedReturn')}</p>
            <p className="font-medium">{formatKMARK(Number(position.payout_expected))}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t('positions.card.pnl')}</p>
            <p className={`font-medium flex items-center ${position.pnl >= 0 ? 'text-green-600' : 'text-red-600'}`}>
              {position.pnl >= 0 ? <TrendingUp className="w-3 h-3 mr-1" /> : <TrendingDown className="w-3 h-3 mr-1" />}
              {formatKMARK(Number(position.pnl))}
            </p>
          </div>
          {typeof position.odds_home_bps === 'number' && (
            <div>
              <p className="text-xs text-muted-foreground">{t('positions.card.homeOdds')}</p>
              <p className="font-medium">{bpsToMultiplier(position.odds_home_bps)}x</p>
            </div>
          )}
          {typeof position.odds_away_bps === 'number' && (
            <div>
              <p className="text-xs text-muted-foreground">{t('positions.card.awayOdds')}</p>
              <p className="font-medium">{bpsToMultiplier(position.odds_away_bps)}x</p>
            </div>
          )}
          {typeof position.odds_home_bps === 'number' || typeof position.odds_away_bps === 'number' ? (
            <div>
              <p className="text-xs text-muted-foreground">{t('positions.card.selectedOdds')}</p>
              <p className="font-medium">
                {position.selected_team === 1 && typeof position.odds_home_bps === 'number' ? `${bpsToMultiplier(position.odds_home_bps)}x` :
                 position.selected_team !== 1 && typeof position.odds_away_bps === 'number' ? `${bpsToMultiplier(position.odds_away_bps)}x` : '--'}
              </p>
            </div>
          ) : null}
        </div>

        <div className="flex justify-between items-center text-xs text-muted-foreground">
          <span>{t('positions.card.created')}: {formatDateTime(position.created_at)}</span>
          {position.transaction_signature && (
            <a 
              href={`https://explorer.solana.com/tx/${position.transaction_signature}?cluster=devnet`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:underline"
            >
              {t('positions.card.viewTx')}
            </a>
          )}
        </div>

        {showCloseButton && position.status === 1 && (
          <div className="mt-3 pt-3 border-t">
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm" onClick={() => setClosingPosition(position.id)}>
                  {t('positions.card.close')}
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t('positions.card.confirmClose')}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <p className="text-sm text-muted-foreground mb-2">
                      {t('positions.card.confirmDesc')}
                    </p>
                    <div className="bg-muted p-3 rounded">
                      <p className="text-sm">
                        <strong>{t('positions.card.match')}:</strong> {position.market?.home_team} {t('positions.card.vs')} {position.market?.away_team}
                      </p>
                      <p className="text-sm">
                        <strong>{t('positions.card.betAmount')}:</strong> {formatKMARK(Number(position.amount))}
                      </p>
                      <p className="text-sm">
                        <strong>{t('positions.card.currentPnL')}:</strong> 
                        <span className={position.pnl >= 0 ? 'text-green-600' : 'text-red-600'}>
                          {formatKMARK(Number(position.pnl))}
                        </span>
                      </p>
                    </div>
                  </div>
                  
                  <div>
                    <Label htmlFor="closePrice">{t('positions.card.closePriceOptional')}</Label>
                    <Input
                      id="closePrice"
                      type="number"
                      step="0.0001"
                      placeholder={t('positions.card.closePricePlaceholder')}
                      value={closePrice}
                      onChange={(e) => setClosePrice(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      {t('positions.card.closePricePlaceholder')}
                    </p>
                  </div>

                  <div className="flex justify-end space-x-2">
                    <Button variant="outline" onClick={() => setClosingPosition(null)}>
                      {t('positions.card.cancel')}
                    </Button>
                    <Button 
                      onClick={() => handleClosePosition(position.id)}
                      disabled={closingPosition === position.id}
                    >
                      {closingPosition === position.id ? t('positions.card.processing') : t('positions.card.confirm')}
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        )}
      </CardContent>
    </Card>
  );

  if (!walletAddr) {
    return (
      <ResponsiveLayout>
        <div className="p-6">
          <Card>
            <CardContent className="p-6 text-center">
              <AlertCircle className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <h2 className="text-xl font-semibold mb-2">{t('positions.connectWallet')}</h2>
              <p className="text-muted-foreground">
                {t('positions.connectWallet')}<br/>{t('positions.orDebug')}
              </p>
            </CardContent>
          </Card>
        </div>
      </ResponsiveLayout>
    );
  }

  return (
    <ResponsiveLayout>
      <div className="p-6 space-y-6">
        {walletAddr && needLogin && (
          <Alert>
            <AlertDescription>
              需要登录后端会话以解锁完整功能
            </AlertDescription>
            <div className="mt-2">
              <Button
                size="sm"
                onClick={async () => {
                  try {
                    await ensureAuth(String(walletAddr), chainId as any, { force: true } as any);
                  } catch {}
                  await checkAuth();
                  await fetchPositions();
                  await fetchUserStats();
                }}
              >{t('auth.connectAndLogin')}</Button>
            </div>
          </Alert>
        )}
        {/* 顶部筛选：状态与赛事ID */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">{t('positions.filter.status')}:</span>
            <Button variant={filterStatus === 'all' ? 'default' : 'outline'} size="sm" onClick={() => setFilterStatus('all')}>{t('positions.filter.all')}</Button>
            <Button variant={filterStatus === 'open' ? 'default' : 'outline'} size="sm" onClick={() => setFilterStatus('open')}>{t('positions.filter.open')}</Button>
            <Button variant={filterStatus === 'closed' ? 'default' : 'outline'} size="sm" onClick={() => setFilterStatus('closed')}>{t('positions.filter.closed')}</Button>
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="fixtureIdFilter" className="text-sm">{t('positions.filter.fixtureId')}</Label>
            <Input id="fixtureIdFilter" value={fixtureIdFilter} onChange={(e) => setFixtureIdFilter(e.target.value)} placeholder={t('positions.filter.placeholder')} className="w-48" />
            {fixtureIdFilter && (
              <Button variant="outline" size="sm" onClick={() => setFixtureIdFilter('')}>{t('common.clear')}</Button>
            )}
          </div>
        </div>
        {/* 用户统计 */}
        {(() => {
          const stats = userStats ?? aggStats;
          return (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <DollarSign className="w-5 h-5 mr-2" />
                {t('positions.stats.title')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                <div className="text-center">
                  <p className="text-2xl font-bold">{stats.total_positions}</p>
                  <p className="text-sm text-muted-foreground">{t('positions.stats.totalPositions')}</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold">{stats.open_positions}</p>
                  <p className="text-sm text-muted-foreground">{t('positions.stats.openPositions')}</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold">{stats.closed_positions}</p>
                  <p className="text-sm text-muted-foreground">{t('positions.stats.closedPositions')}</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold">{(stats.win_rate * 100).toFixed(1)}%</p>
                  <p className="text-sm text-muted-foreground">{t('positions.stats.winRate')}</p>
                </div>
                <div className="text-center">
                  <p className={`text-2xl font-bold ${stats.total_pnl >= 0 ? 'text-green-600' : 'text-red-600'}`}>{formatKMARK(Number(stats.total_pnl))}</p>
                  <p className="text-sm text-muted-foreground">{t('positions.stats.totalPnL')}</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold">{formatKMARK(Number(stats.total_volume))}</p>
                  <p className="text-sm text-muted-foreground">{t('positions.stats.totalVolume')}</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold">{formatKMARK(Number(stats.total_fees_paid))}</p>
                  <p className="text-sm text-muted-foreground">{t('positions.stats.totalFees')}</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold text-green-600">{stats.won_positions}</p>
                  <p className="text-sm text-muted-foreground">{t('positions.stats.wonCount')}</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold text-red-600">{stats.lost_positions}</p>
                  <p className="text-sm text-muted-foreground">{t('positions.stats.lostCount')}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ); })()}

        {/* 错误提示 */}
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* 持仓标签页 */}
        <Tabs defaultValue="open" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="open" className="flex items-center">
              <Clock className="w-4 h-4 mr-2" />
              {t('positions.tabs.open')} ({openPositions.length})
            </TabsTrigger>
            <TabsTrigger value="history">
              {t('positions.tabs.history')} ({closedPositions.length})
            </TabsTrigger>
          </TabsList>

      <TabsContent value="open" className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>{t('positions.tabs.open')}</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-center text-muted-foreground">{t('common.loading')}</p>
            ) : openPositions.length === 0 ? (
              <p className="text-center text-muted-foreground">{t('positions.empty.open')}</p>
            ) : (
              <div className="space-y-4">
                {openPositions.map(position => renderPositionCard(position, true))}
              </div>
            )}
          </CardContent>
        </Card>
      </TabsContent>

          <TabsContent value="history" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>{t('positions.tabs.history')}</CardTitle>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <p className="text-center text-muted-foreground">加载中...</p>
                ) : closedPositions.length === 0 ? (
                  <p className="text-center text-muted-foreground">{t('positions.empty.history')}</p>
                ) : (
                  <div className="space-y-4">
                    {closedPositions.map(position => renderPositionCard(position, false))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </ResponsiveLayout>
  );
}
