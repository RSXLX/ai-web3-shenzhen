'use client';

import React from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/lib/apiClient';
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider';
import { useSearchParams } from 'next/navigation';
import { LiveOddsChart } from '@/components/sports/LiveOddsChart';
import { useSimpleTranslation } from '@/lib/i18n-simple';
import { TeamDetailsSection } from '@/components/sports/TeamDetailsSection';

type ViewData = {
  ok: boolean;
  fixture_id: string;
  title?: string;
  teams?: { home?: { name?: string; }; away?: { name?: string; } };
  homeScore?: number;
  awayScore?: number;
  finishedAt?: string | number | null;
  resultCode?: 'home' | 'away' | 'draw' | null;
  winningOption?: 'home' | 'away' | 'draw' | null;
  highlights?: string[];
  status?: string;
};

export function PostMatchView({ fixtureId, hookData }: { fixtureId?: string; hookData?: any }) {
  const { t } = useSimpleTranslation();
  const [loading, setLoading] = React.useState<boolean>(true);
  const [view, setView] = React.useState<ViewData | null>(null);
  const [positions, setPositions] = React.useState<any[]>([]);
  const [claiming, setClaiming] = React.useState<number | null>(null);
  const [history, setHistory] = React.useState<Array<{ t: number; ts: number; home: number; away: number }>>([]);
  const uw = useUnifiedWallet();
  const searchParams = useSearchParams();
  const paramAddr = searchParams.get('wallet_address') || null;

  const loadAll = React.useCallback(async () => {
    if (!fixtureId) return;
    setLoading(true);
    try {
      const v = await apiClient.get('/api/v1/sports/live/view', { query: { fixture_id: String(fixtureId) }, timeoutMs: 8000 });
      setView(v as ViewData);
      try {
        const ended = String((v as any)?.status || '').toLowerCase() === 'final' || Boolean((hookData as any)?.isFinal);
        if (ended) {
          let used = 'odds_ticks/history';
          let arr: any[] = [];
          const h1 = await apiClient.get('/api/v1/odds_ticks/history', { query: { market_id: String(fixtureId), limit: 20000 }, timeoutMs: 15000 });
          arr = Array.isArray(h1?.series) ? h1.series : [];
          const series = arr.map((p: any, i: number) => {
            const tsRaw = p.ts;
            const tsNum = (typeof tsRaw === 'number' && Number.isFinite(tsRaw)) ? tsRaw : (typeof tsRaw === 'string' ? Date.parse(tsRaw) : NaN);
            const ts = Number.isFinite(tsNum) ? tsNum : Date.now();
            const home = Number(p.home ?? p.home_odds ?? 0);
            const away = Number(p.away ?? p.away_odds ?? 0);
            return { t: i + 1, ts, home, away };
          });
          try {
            console.debug('[postmatch:history]', { used, count: series.length });
            if (series.length > 0) {
              const s0 = series[0];
              console.debug('[postmatch:history:first]', { ts: s0.ts, home: s0.home, away: s0.away });
            }
          } catch {}
          setHistory(series);
        } else {
          setHistory([]);
        }
      } catch {}
      const addr = (paramAddr || uw.activeAddress || '')?.toLowerCase();
      if (addr) {
        const list = await apiClient.get(`/api/v1/compat/users/${encodeURIComponent(addr)}/positions`, {
          query: { fixture_id: String(fixtureId), limit: '100' },
          timeoutMs: 10000
        });
        const arr = Array.isArray(list?.data?.positions || list?.positions) ? (list?.data?.positions || list?.positions) : [];
        setPositions(arr);
      } else {
        setPositions([]);
      }
    } catch (e) {
    } finally {
      setLoading(false);
    }
  }, [fixtureId, uw.activeAddress, paramAddr]);

  React.useEffect(() => { loadAll(); }, [loadAll]);

  const settled = positions.filter(p => Number(p.status) === 2);

  const claim = async (orderId: number) => {
    const addr = paramAddr || uw.activeAddress;
    if (!addr) return;
    try {
      setClaiming(orderId);
      const resp = await apiClient.post(`/api/v1/orders/${encodeURIComponent(String(orderId))}/claim`, { wallet_address: addr }, { timeoutMs: 60000 });
      await loadAll();
      const txh = (resp as any)?.data?.txHash || (resp as any)?.txHash;
      if (txh) {
        alert(`${t('sports.claim.success')}: ${txh}`);
      } else {
        alert(t('sports.claim.success'));
      }
    } catch (e: any) {
      alert(e?.message || t('sports.claim.failed'));
    } finally {
      setClaiming(null);
    }
  };

  if (loading) {
    return (
      <Card className="mt-4">
        <CardContent className="p-6 text-center text-muted-foreground">{t('sports.post.loading')}</CardContent>
      </Card>
    );
  }

  const home = view?.teams?.home?.name || String(hookData?.matchData?.teams?.home?.name || 'Home');
  const away = view?.teams?.away?.name || String(hookData?.matchData?.teams?.away?.name || 'Away');
  const hs = (() => {
    const v = Number(view?.homeScore);
    if (Number.isFinite(v) && v > 0) return v;
    const s1 = Number(hookData?.matchData?.homeScore);
    if (Number.isFinite(s1) && s1 >= 0) return s1;
    const s2 = Number(hookData?.matchData?.score?.home);
    return Number.isFinite(s2) ? s2 : 0;
  })();
  const as = (() => {
    const v = Number(view?.awayScore);
    if (Number.isFinite(v) && v > 0) return v;
    const s1 = Number(hookData?.matchData?.awayScore);
    if (Number.isFinite(s1) && s1 >= 0) return s1;
    const s2 = Number(hookData?.matchData?.score?.away);
    return Number.isFinite(s2) ? s2 : 0;
  })();
  const finished = view?.finishedAt ? (() => { try { return new Date(view!.finishedAt as any).toLocaleString(); } catch { return String(view!.finishedAt); } })() : '';

  const winner = (() => {
    if (view?.winningOption) return view.winningOption;
    if (typeof hs === 'number' && typeof as === 'number') {
      if (hs > as) return 'home';
      if (hs < as) return 'away';
      return 'draw';
    }
    return null;
  })();

  return (
    <div className="mt-4 space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-center text-lg">{t('sports.post.title')}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center gap-8">
            <div className="text-center">
              <div className="text-sm text-muted-foreground">{home}</div>
              <div className="text-2xl font-semibold">{hs}</div>
            </div>
            <div className="text-center text-muted-foreground">—</div>
            <div className="text-center">
              <div className="text-sm text-muted-foreground">{away}</div>
              <div className="text-2xl font-semibold">{as}</div>
            </div>
          </div>
          <div className="mt-2 text-center text-xs text-muted-foreground">{t('sports.post.finishedAtLabel')}{finished || '-'}</div>
          {(winner === 'home' || winner === 'away') && (
            <div className="mt-2 text-center text-sm">{t('sports.post.winnerLabel')}{view.winningOption === 'home' ? home : away}</div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t('sports.post.mySettlementTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          {(!(paramAddr || uw.activeAddress)) && (
            <div className="text-sm text-muted-foreground">{t('sports.post.connectWalletHint')}</div>
          )}
          {((paramAddr || uw.activeAddress) && !settled.length) && (
            <div className="text-sm text-muted-foreground">{t('sports.post.noSettled')}</div>
          )}
          {(paramAddr || uw.activeAddress) && settled.length > 0 && (
            <div className="space-y-3">
              {settled.map((p) => {
                const addr = paramAddr || uw.activeAddress;
                const claimed = Boolean(p.is_claimed);
                const pnl = Number(p.close_pnl ?? 0);
                const canClaim = !!addr && !claimed && pnl > 0;
                const reason = !addr ? '未连接钱包' : claimed ? '已领取' : !(pnl > 0) ? '无盈利' : '';
                return (
                  <div key={p.id} className="flex items-center justify-between border rounded p-3 text-sm">
                    <div className="flex-1">
                      <div className="font-medium">{t('sports.post.orderId')} #{p.id}</div>
                      <div className="text-muted-foreground text-xs">金额 {p.amount} / 返还 {p.close_price ?? p.payout_expected ?? '-'} / 队伍 {p.selected_team === 1 ? home : away}</div>
                      {reason && (
                        <div className="text-xs text-red-600 mt-1">不可领取：{reason}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button size="sm" disabled={!canClaim || claiming === Number(p.id)} onClick={() => canClaim && claim(Number(p.id))}>
                        {claiming === Number(p.id) ? t('sports.post.claiming') : canClaim ? t('sports.post.claim') : '不可领取'}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t('sports.post.reviewTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          {(history?.length || 0) > 0 ? (
            <LiveOddsChart
              homeCode={String(hookData?.matchData?.teams?.home?.code || 'HOME')}
              awayCode={String(hookData?.matchData?.teams?.away?.code || 'AWAY')}
              data={history}
              liquidation={Number(hookData?.matchData?.odds?.liquidation || 0)}
              selectedTeam={hookData?.matchData?.wager?.selectedTeam || null}
            />
          ) : hookData?.liveChartData?.length > 0 ? (
            <LiveOddsChart
              homeCode={String(hookData.matchData?.teams?.home?.code || 'HOME')}
              awayCode={String(hookData.matchData?.teams?.away?.code || 'AWAY')}
              data={hookData.liveChartData}
              liquidation={Number(hookData.matchData?.odds?.liquidation || 0)}
              selectedTeam={hookData.matchData?.wager?.selectedTeam || null}
            />
          ) : (
            <div className="text-sm text-muted-foreground">{t('sports.post.noChart')}</div>
          )}
        </CardContent>
      </Card>

      {/* Team Details Section */}
      {hookData?.matchData?.teams && (
          <TeamDetailsSection match={{
            id: hookData.matchData.matchId,
            sport: 'Sports',
            teams: { 
              home: { name: hookData.matchData.teams.home.name, code: hookData.matchData.teams.home.code, id: hookData.matchData.teams.home.teamId }, 
              away: { name: hookData.matchData.teams.away.name, code: hookData.matchData.teams.away.code, id: hookData.matchData.teams.away.teamId } 
            },
            status: { isLive: false, finished: true },
            liveOdds: { home: hookData.matchData.odds.home, away: hookData.matchData.odds.away },
            marketUrl: '/sports-betting',
            startTime: hookData.matchData.kickoffAt ? new Date(hookData.matchData.kickoffAt).toISOString() : undefined,
          } as any} />
      )}
    </div>
  );
}

export default PostMatchView