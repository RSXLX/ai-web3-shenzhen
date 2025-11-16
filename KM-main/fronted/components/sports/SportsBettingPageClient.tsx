'use client';

import React, { useMemo } from 'react';
import { SportsBettingClient } from '@/components/sports/SportsBettingClient';
import { TeamDetailsSection } from '@/components/sports/TeamDetailsSection';
import { MyBet } from '@/components/sports/MyBet';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { LiveMatchIndicator } from '@/components/sports/LiveMatchIndicator';
import { useSportsBetting } from '@/hooks/useSportsBetting';
import { Button } from '@/components/ui/button';
import { PostMatchView } from '@/components/sports/PostMatchView';
import apiClient from '@/lib/apiClient';

export function SportsBettingPageClient(
  { fixtureId, isLiveSignal, preset }: {
    fixtureId?: string,
    isLiveSignal?: boolean,
    preset?: { team?: 'home' | 'away'; amount?: number; multiplier?: number; autoOpen?: boolean }
  }
) {
  const hook = useSportsBetting(fixtureId);
  const { matchData, isLive, startLive, stopLive, loadFixtureById, events, settlement, resetSimulation, settleBets } = hook;
  const [starting, setStarting] = React.useState(false);
  React.useEffect(() => {
    if (typeof isLiveSignal === 'boolean') {
      if (!isLiveSignal && isLive) stopLive();
    }
  }, [isLiveSignal]);
  React.useEffect(() => {
    // 保留加载逻辑由 hook 内处理；不在页面强制 startLive，避免按钮被禁用
  }, [fixtureId]);
  const [nowTick, setNowTick] = React.useState(Date.now());
  React.useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const elapsed = useMemo(() => {
    const ts = matchData.kickoffAt;
    if (!ts) return '00:00';
    const diff = Math.max(0, nowTick - ts);
    const mm = String(Math.floor(diff / 60000)).padStart(2, '0');
    const ss = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
    return `${mm}:${ss}`;
  }, [matchData.kickoffAt, nowTick]);
  const remaining = useMemo(() => {
    const se = matchData.simEndsAt;
    if (!se) return null;
    const diff = Math.max(0, se - nowTick);
    const mm = String(Math.floor(diff / 60000)).padStart(2, '0');
    const ss = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
    return `${mm}:${ss}`;
  }, [matchData.simEndsAt, nowTick]);

  const handleStartSim = async () => {
    const fid = fixtureId || matchData.matchId;
    if (!fid) return;
    try {
      setStarting(true);
      await apiClient.post('/api/v1/sports/live/sim/start', { fixture_id: String(fid), duration_secs: 60, tick_ms: 1000, step_min: 2, step_max: 5 }, { timeoutMs: 8000 });
      if (!isLive) startLive();
      await loadFixtureById(String(fid), true);
    } catch (e) {
      console.error(e);
    } finally {
      setStarting(false);
    }
  };

  const [isFinal, setIsFinal] = React.useState<boolean>(false);
  React.useEffect(() => {
    const fid = fixtureId || matchData.matchId;
    if (!fid) return;
    let alive = true;
    (async () => {
      try {
        const res = await apiClient.get('/api/v1/sports/live/view', { query: { fixture_id: String(fid) }, timeoutMs: 8000 });
        if (!alive) return;
        setIsFinal(String(res?.status || '').toLowerCase() === 'final');
      } catch {}
    })();
    const t = setInterval(async () => {
      try {
        const res = await apiClient.get('/api/v1/sports/live/view', { query: { fixture_id: String(fid) }, timeoutMs: 8000 });
        if (!alive) return;
        setIsFinal(String(res?.status || '').toLowerCase() === 'final');
      } catch {}
    }, 3000);
    return () => { alive = false; clearInterval(t); };
  }, [fixtureId, matchData.matchId]);

  return (
    <div className="container mx-auto px-4">
      {!!matchData?.teams?.home?.code && (
        <Card className="tech-card mb-4">
          <CardHeader>
            <CardTitle className="text-center text-xl flex items-center justify-center gap-2">
              {isLive ? 'Live In-Play' : 'Pre-Game'}
              <LiveMatchIndicator isLive={isLive} />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex justify-center items-center gap-8">
              <div className="text-center">
                <div className={`w-16 h-16 bg-primary rounded-full flex items-center justify-center mb-2 mx-auto`}>
                  <span className="text-xl font-bold">{matchData.teams.home.code}</span>
                </div>
                <p className="text-sm text-muted-foreground">{matchData.teams.home.name}</p>
              </div>
              <Separator orientation="vertical" className="h-12" />
              <div className="text-center">
                <p className="text-muted-foreground">{Number(matchData.homeScore ?? 0)} — {Number(matchData.awayScore ?? 0)}</p>
                <p className="text-sm text-muted-foreground mt-1">{remaining ? `剩余 ${remaining}` : elapsed}</p>
              </div>
              <Separator orientation="vertical" className="h-12" />
              <div className="text-center">
                <div className={`w-16 h-16 bg-secondary rounded-full flex items-center justify-center mb-2 mx-auto`}>
                  <span className="text-xl font-bold">{matchData.teams.away.code}</span>
                </div>
                <p className="text-sm text-muted-foreground">{matchData.teams.away.name}</p>
              </div>
            </div>
          <div className="mt-4 text-center text-sm text-muted-foreground">
            Odds: H {matchData.odds.home?.toFixed(2) ?? '-'} / A {matchData.odds.away?.toFixed(2) ?? '-'}
          </div>
          {settlement?.finished && (
            <div className="mt-4 border rounded-md p-4 bg-muted/30">
              <div className="text-center font-semibold mb-2">比赛结束 / 结算</div>
              <div className="text-center text-sm mb-2">最终比分：{settlement.finalScore.home} - {settlement.finalScore.away}（赢家：{settlement.winner === 'home' ? matchData.teams.home.name : matchData.teams.away.name}）</div>
              {settlement.finalOdds && (
                <div className="text-center text-sm mb-2">收盘赔率：H {settlement.finalOdds.home?.toFixed(2)} / A {settlement.finalOdds.away?.toFixed(2)}</div>
              )}
              <div className="max-h-40 overflow-auto text-sm">
                {settlement.results.map(r => (
                  <div key={r.idx} className="flex justify-between px-2 py-1">
                    <span>{r.team === 'home' ? matchData.teams.home.code : matchData.teams.away.code}</span>
                    <span>金额 {r.amount}</span>
                    <span>赔率 {r.odds.toFixed(2)}×{r.multiplier}</span>
                    <span className={r.won ? 'text-green-600' : 'text-red-600'}>{r.won ? `+${r.payout}` : '0'}</span>
                  </div>
                ))}
              </div>
              <div className="flex justify-center gap-6 mt-3 text-sm">
                <span>总下注：{settlement.totals.stake}</span>
                <span>总返还：{settlement.totals.returned}</span>
                <span>净收益：{settlement.totals.net}</span>
              </div>
              <div className="mt-4 flex justify-center gap-4">
                <Button size="sm" variant="default" onClick={() => settleBets()}>确认结算</Button>
                <Button size="sm" variant="secondary" onClick={() => resetSimulation()}>再来一局</Button>
              </div>
            </div>
          )}
          {isLive && events && events.length > 0 && (
            <div className="mt-3 text-center">
              <div className="inline-flex flex-wrap gap-2 justify-center">
                {events.slice(0, 3).map((e, idx) => (
                  <span key={idx} className="px-2 py-1 rounded bg-muted text-xs text-muted-foreground">
                      {e.type}
                    </span>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-4 flex justify-center">
              <Button size="sm" onClick={handleStartSim} disabled={isLive || starting}>{starting ? '启动中...' : '开始模拟'}</Button>
            </div>
          </CardContent>
        </Card>
      )}
      {isFinal ? (
        <PostMatchView fixtureId={fixtureId || matchData.matchId} hookData={hook} />
      ) : (
        <SportsBettingClient fixtureId={fixtureId} isLiveSignal={isLiveSignal} hookData={hook} preset={preset} />
      )}
      {matchData?.teams && (
        <TeamDetailsSection match={{
          id: matchData.matchId,
          sport: 'Sports',
          teams: { home: { name: matchData.teams.home.name, code: matchData.teams.home.code }, away: { name: matchData.teams.away.name, code: matchData.teams.away.code } },
          status: { isLive },
          liveOdds: { home: matchData.odds.home, away: matchData.odds.away },
          marketUrl: '/sports-betting',
          startTime: matchData.kickoffAt ? new Date(matchData.kickoffAt).toISOString() : undefined,
        } as any} />
      )}
      <MyBet fixtureId={fixtureId} className="mt-4" />
    </div>
  );
}

export default SportsBettingPageClient
