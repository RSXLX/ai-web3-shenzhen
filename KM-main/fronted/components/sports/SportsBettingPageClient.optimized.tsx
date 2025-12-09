'use client';

import React, { useMemo } from 'react';
import { SportsBettingClient } from '@/components/sports/SportsBettingClient';
import { TeamDetailsSection } from '@/components/sports/TeamDetailsSection';
import { MyBet } from '@/components/sports/MyBet';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { LiveMatchIndicator } from '@/components/sports/LiveMatchIndicator';
import { useSportsBetting } from '@/hooks/useSportsBetting';
import { Button } from '@/components/ui/button';
import { PostMatchView } from '@/components/sports/PostMatchView';
import { apiClient } from '@/lib/apiClient';
import { useSimpleTranslation } from '@/lib/i18n-simple';
import { Badge } from '@/components/ui/badge';
import { Clock, TrendingUp, TrendingDown } from 'lucide-react';

export function SportsBettingPageClient(
  { fixtureId, isLiveSignal, preset }: {
    fixtureId?: string,
    isLiveSignal?: boolean,
    preset?: { team?: 'home' | 'away'; amount?: number; multiplier?: number; autoOpen?: boolean }
  }
) {
  const hook = useSportsBetting(fixtureId);
  const { t } = useSimpleTranslation();
  const { matchData, isLive, startLive, stopLive, loadFixtureById, events, settlement, resetSimulation, settleBets, sseConnected, isFinal } = hook as any;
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
  const [refreshTrigger, setRefreshTrigger] = React.useState(0);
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

  React.useEffect(() => {
    if (isFinal && isLive) {
      stopLive();
    }
  }, [isFinal, isLive]);

  return (
    <div className="container mx-auto px-4 mt-16 max-w-6xl">
      {/* 主要比赛信息卡片 - 更清晰的视觉层级 */}
      <Card className="mb-6 shadow-lg border-0 bg-gradient-to-br from-card to-muted">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-2xl flex items-center gap-3">
              <div className="flex items-center gap-2">
                {isLive ? (
                  <Badge variant="default" className="bg-red-500 hover:bg-red-600">
                    {t('sports.live')}
                  </Badge>
                ) : (
                  <Badge variant="secondary">
                    {t('sports.pre_game')}
                  </Badge>
                )}
                <LiveMatchIndicator isLive={isLive} />
              </div>
              <span className="text-muted-foreground text-base font-normal">
                {matchData?.competition?.name || 'Sports Event'}
              </span>
            </CardTitle>
            <div className="text-sm text-muted-foreground">
              {matchData.kickoffAt ? new Date(matchData.kickoffAt).toLocaleDateString() : ''}
            </div>
          </div>
        </CardHeader>
        
        <CardContent className="pb-4">
          {/* 队伍信息和比分 */}
          <div className="flex items-center justify-center gap-12 mb-6">
            <div className="text-center w-40">
              <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mb-3 mx-auto border-2 border-primary/20">
                <span className="text-2xl font-bold text-primary">{matchData.teams?.home?.code}</span>
              </div>
              <p className="font-medium">{matchData.teams?.home?.name}</p>
            </div>
            
            <div className="text-center">
              <div className="text-4xl font-bold mb-1">{Number(matchData.homeScore ?? 0)} — {Number(matchData.awayScore ?? 0)}</div>
              <div className="flex items-center justify-center gap-2 text-muted-foreground">
                <Clock className="w-4 h-4" />
                <span className="text-sm" suppressHydrationWarning={true}>
                  {remaining ? t('sports.remaining', { time: remaining }) : elapsed}
                </span>
              </div>
            </div>
            
            <div className="text-center w-40">
              <div className="w-20 h-20 bg-secondary/10 rounded-full flex items-center justify-center mb-3 mx-auto border-2 border-secondary/20">
                <span className="text-2xl font-bold text-secondary-foreground">{matchData.teams?.away?.code}</span>
              </div>
              <p className="font-medium">{matchData.teams?.away?.name}</p>
            </div>
          </div>
          
          {/* 赔率信息 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div className="bg-muted/50 p-4 rounded-lg">
              <h4 className="font-medium mb-2 text-center">{t('sports.oddsLabel')}</h4>
              <div className="flex justify-center gap-8">
                <div className="text-center">
                  <div className="text-sm text-muted-foreground">{matchData.teams?.home?.code}</div>
                  <div className="text-xl font-bold text-primary">{matchData.odds.home?.toFixed(2) ?? '-'}</div>
                </div>
                <div className="text-center">
                  <div className="text-sm text-muted-foreground">Draw</div>
                  <div className="text-xl font-bold">{matchData.odds.draw?.toFixed(2) ?? '-'}</div>
                </div>
                <div className="text-center">
                  <div className="text-sm text-muted-foreground">{matchData.teams?.away?.code}</div>
                  <div className="text-xl font-bold text-secondary-foreground">{matchData.odds.away?.toFixed(2) ?? '-'}</div>
                </div>
              </div>
            </div>
            
            {/* 潜在收益计算 */}
            <div className="bg-muted/50 p-4 rounded-lg">
              <h4 className="font-medium mb-2 text-center">Potential Returns</h4>
              <div className="flex justify-center gap-8">
                <div className="text-center">
                  <div className="text-sm text-muted-foreground">Home Win</div>
                  <div className="text-lg font-semibold text-green-600">+{(matchData.odds.home || 0) * 100} USDC</div>
                </div>
                <div className="text-center">
                  <div className="text-sm text-muted-foreground">Away Win</div>
                  <div className="text-lg font-semibold text-green-600">+{(matchData.odds.away || 0) * 100} USDC</div>
                </div>
              </div>
            </div>
          </div>
          
          {/* 结算信息（如果存在） */}
          {settlement?.finished && (
            <div className="border rounded-lg p-4 bg-background/50 mb-4">
              <div className="flex justify-between items-center mb-3">
                <h4 className="font-semibold flex items-center gap-2">
                  <TrendingUp className="w-4 h-4" />
                  {t('sports.settlement.title')}
                </h4>
                <Badge variant="outline">Final</Badge>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div>
                  <div className="text-muted-foreground">{t('sports.finalScoreLabel')}</div>
                  <div>{settlement.finalScore.home} - {settlement.finalScore.away}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">{t('sports.winnerLabel')}</div>
                  <div>{settlement.winner === 'home' ? matchData.teams.home.name : matchData.teams.away.name}</div>
                </div>
                <div>
                  {settlement.finalOdds && (
                    <>
                      <div className="text-muted-foreground">{t('sports.finalOddsLabel')}</div>
                      <div>H {settlement.finalOdds.home?.toFixed(2)} / A {settlement.finalOdds.away?.toFixed(2)}</div>
                    </>
                  )}
                </div>
              </div>
              
              {settlement.results && settlement.results.length > 0 && (
                <div className="mt-3">
                  <div className="font-medium mb-2">Settlement Results</div>
                  <div className="max-h-32 overflow-auto">
                    {settlement.results.map((r: any, idx: number) => (
                      <div key={idx} className="flex justify-between text-sm py-1 border-b">
                        <span>{r.team === 'home' ? matchData.teams.home.code : matchData.teams.away.code}</span>
                        <span>Amount: {r.amount}</span>
                        <span>Odds: {r.odds.toFixed(2)}×{r.multiplier}</span>
                        <span className={r.won ? 'text-green-600 font-medium' : 'text-red-600'}>
                          {r.won ? `+${r.payout}` : '0'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          
          {/* 实时事件 */}
          {isLive && events && events.length > 0 && (
            <div className="mt-4">
              <h4 className="font-medium mb-2">Recent Events</h4>
              <div className="flex flex-wrap gap-2 justify-center">
                {events.slice(0, 5).map((e: any, idx: number) => (
                  <Badge key={idx} variant="secondary" className="text-xs">
                    {e.type} {e.time && `(${e.time})`}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </CardContent>
        
        <CardFooter className="flex justify-center">
          <Button 
            size="lg" 
            onClick={handleStartSim} 
            disabled={isLive || starting}
            className="px-8"
          >
            {starting ? (
              <span className="flex items-center gap-2">
                <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                {t('sports.sim.starting')}
              </span>
            ) : (
              <span>{t('sports.sim.start')}</span>
            )}
          </Button>
        </CardFooter>
      </Card>

      {/* 投注区域 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <div className="lg:col-span-2">
          {isFinal ? (
            <PostMatchView fixtureId={fixtureId || matchData.matchId} hookData={hook} />
          ) : (
            <SportsBettingClient
              fixtureId={fixtureId}
              isLiveSignal={isLiveSignal}
              hookData={hook}
              preset={preset}
              onBetSuccess={() => setRefreshTrigger(prev => prev + 1)}
            />
          )}
        </div>
        
        {/* 投注历史侧边栏 */}
        <div>
          <MyBet fixtureId={fixtureId} className="shadow" refreshTrigger={refreshTrigger} />
        </div>
      </div>

      {/* 队伍详细信息 */}
      {matchData?.teams && (
        <div className="mb-6">
          <TeamDetailsSection match={{
            id: matchData.matchId,
            sport: 'Sports',
            teams: { home: { name: matchData.teams.home.name, code: matchData.teams.home.code }, away: { name: matchData.teams.away.name, code: matchData.teams.away.code } },
            status: { isLive: Boolean(isLive) },
            liveOdds: { home: matchData.odds.home, away: matchData.odds.away },
            marketUrl: '/sports-betting',
            startTime: matchData.kickoffAt ? new Date(matchData.kickoffAt).toISOString() : undefined,
          } as any} />
        </div>
      )}
    </div>
  );
}

export default SportsBettingPageClient;
