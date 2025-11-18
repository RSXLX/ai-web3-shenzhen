'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { LiveInPlayGrid } from '@/components/sports/LiveInPlayGrid';
import type { LiveMatch } from '@/components/sports/LiveMatchCard';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { useSimpleTranslation } from '@/lib/i18n-simple';
import { fetchFixtures, type MockFixture } from '@/lib/sports/mockFixtures';
import { enrichFixture, normalizeStatus } from '@/lib/sports/classification';
import { fixtureToLiveMatch } from '@/lib/sports/mapper';

export function SportsClassifiedGrid() {
  const { t } = useSimpleTranslation();
  // 从后端加载 fixtures，失败时回退到本地 mock
  const [fixtures, setFixtures] = useState<MockFixture[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeSport, setActiveSport] = useState<string>('All');
  const [activeLeagues, setActiveLeagues] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState<string>('');
  const [activeStatus, setActiveStatus] = useState<'pre' | 'live' | 'final'>('pre');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true); setError(null);
      try {
        const apiFixtures = await fetchFixtures({ status: activeStatus, sport: activeSport !== 'All' ? activeSport : undefined, page: 1, limit: 50 });
        if (!cancelled) setFixtures(apiFixtures);
      } catch (e) {
        console.warn('[SportsClassifiedGrid] load fixtures failed:', e);
        if (!cancelled) setError('加载后端赛程失败');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [activeStatus, activeSport]);

  // 当处于 In-Play（live）状态时，周期刷新赛程，确保后端 Active 改动能及时反映到列表
  useEffect(() => {
    if (activeStatus !== 'live') return;
    let cancelled = false;
    const interval = setInterval(async () => {
      try {
        const apiFixtures = await fetchFixtures({ status: 'live', sport: activeSport !== 'All' ? activeSport : undefined, page: 1, limit: 50 });
        if (!cancelled) setFixtures(apiFixtures);
      } catch (e) {
        // 静默失败，保留现有列表
      }
    }, 5000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [activeStatus, activeSport]);

  const enriched = useMemo(() => fixtures.map(f => ({ f, c: enrichFixture(f) })), [fixtures]);

  const sports = useMemo(() => {
    const set = new Set<string>();
    enriched.forEach(({ c }) => set.add(c.sport));
    return Array.from(set);
  }, [enriched]);

  const leagues = useMemo(() => {
    const set = new Set<string>();
    enriched.forEach(({ c }) => c.league && set.add(c.league));
    return Array.from(set);
  }, [enriched]);

  // 状态声明已上移以便触发后端加载

  const toggleLeague = (lg: string) => {
    const next = new Set(activeLeagues);
    if (next.has(lg)) next.delete(lg); else next.add(lg);
    setActiveLeagues(next);
  };

  const filtered = useMemo(() => {
    return enriched.filter(({ f, c }) => {
      const s = normalizeStatus(f.status);
      const statusOk = s === activeStatus;
      const sportOk = activeSport === 'All' ? true : c.sport === activeSport;
      const leagueOk = activeLeagues.size === 0 ? true : (c.league ? activeLeagues.has(c.league) : false);
      const text = `${f.title} ${f.homeTeam} ${f.awayTeam}`.toLowerCase();
      const qOk = query ? text.includes(query.toLowerCase()) : true;
      return statusOk && sportOk && leagueOk && qOk;
    });
  }, [enriched, activeStatus, activeSport, activeLeagues, query]);

  const matches: LiveMatch[] = useMemo(() => {
    return filtered.map(({ f }) => fixtureToLiveMatch(f));
  }, [filtered]);

  return (
    <div className="space-y-6">
      {/* 筛选区 */}
      <Card className="tech-card">
        <CardHeader>
       
        </CardHeader>
        <CardContent>
          {loading && (<div className="text-sm text-muted-foreground mb-2">{t('sports.classified.loading')}</div>)}
          {error && (<div className="text-sm text-red-600 mb-2">{t('sports.classified.loadFailed')}</div>)}
          {/* 状态切换：Pre / In-Play / Final */}
          <div className="flex flex-wrap gap-2 mb-4">
            <Button className="whitespace-nowrap" variant={activeStatus === 'pre' ? 'default' : 'outline'} size="sm" onClick={() => setActiveStatus('pre')}>{t('sports.pre_game')}</Button>
            <Button className="whitespace-nowrap" variant={activeStatus === 'live' ? 'default' : 'outline'} size="sm" onClick={() => setActiveStatus('live')}>{t('sports.live')}</Button>
            <Button className="whitespace-nowrap" variant={activeStatus === 'final' ? 'default' : 'outline'} size="sm" onClick={() => setActiveStatus('final')}>{t('sports.status.final')}</Button>
          </div>

          {/* 一级：运动类型 Tabs */}
          <div className="flex flex-wrap gap-2 mb-4">
            <Button className="whitespace-nowrap" variant={activeSport === 'All' ? 'default' : 'outline'} size="sm" onClick={() => setActiveSport('All')}>{t('sports.classified.all')}</Button>
            {sports.map(sp => (
              <Button key={sp} className="whitespace-nowrap" variant={activeSport === sp ? 'default' : 'outline'} size="sm" onClick={() => setActiveSport(sp)}>{sp}</Button>
            ))}
          </div>



          {/* 搜索框 */}
          <div className="flex items-center gap-3">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('sports.classified.searchPlaceholder')}
            />
          </div>

    

        </CardContent>
      </Card>

      {/* 列表区：仅显示当前状态对应的数据 */}
       <div className="flex items-center gap-2">
        <Badge variant="outline">{t('sports.classified.matches', { count: matches.length as any })}</Badge>
        <Badge variant={activeStatus === 'live' ? 'default' : activeStatus === 'final' ? 'outline' : 'secondary'}>
          {activeStatus === 'live' ? t('sports.live') : activeStatus === 'final' ? t('sports.status.final') : t('sports.pre_game')}
        </Badge>
      </div>
      <LiveInPlayGrid matches={matches.length ? matches : undefined} status={activeStatus} />
    </div>
  ); 

}
