'use client';

import React, { useEffect, useState, useRef } from 'react';
import { LiveMatchCard, LiveMatch } from './LiveMatchCard';
import { PregameMatchCard } from '@/components/sports/PregameMatchCard';
import { FinalMatchCard } from '@/components/sports/FinalMatchCard';
import { useRouter, useSearchParams } from 'next/navigation';
import { subscribeFixtureStream } from '@/lib/sports/liveClient';
import { useLiveDataSimulator } from '@/hooks/useLiveDataSimulator';
import { useSimpleTranslation } from '@/lib/i18n-simple';

interface LiveInPlayGridProps {
  matches?: LiveMatch[];
  status?: 'live' | 'pre' | 'final';
}

// API 返回可能包含额外信息（name、createdAt、state），与前端结构兼容
type ApiMatch = LiveMatch & { name?: string; createdAt?: string; state?: string };

export function LiveInPlayGrid({ matches, status = 'live' }: LiveInPlayGridProps) {
  const { t } = useSimpleTranslation();
  const [data, setData] = useState<LiveMatch[] | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // 侧边栏状态
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<LiveMatch | null>(null);

  const router = useRouter();
  const searchParams = useSearchParams();
  
  
  
  // 根据状态选择合适的数据源（优先使用外部传入的 matches）
  const baseData = Array.isArray(matches) ? matches : [];
  
  // 只对 live 状态使用实时数据模拟器
  const { matches: simulatedMatches } = useLiveDataSimulator(
    baseData,
    {
      enabled: false,
      updateInterval: 1000,
      autoStart: false,
    }
  );

  // 将赛程数据转换为 LiveMatch 用于列表展示与模拟器推进
  const toLiveMatchFromFixture = (fx: any): LiveMatch => {
    const id = String(fx?.id ?? `fx_${Date.now()}`);
    const sport = String(fx?.sport ?? 'Sports');
    const home = String(fx?.homeTeam ?? 'Home');
    const away = String(fx?.awayTeam ?? 'Away');
    const liveOdds = fx?.liveOdds ?? fx?.preOdds ?? {};
    const odds = {
      home: Number(liveOdds?.home ?? liveOdds?.Home ?? 0) || undefined,
      draw: Number(liveOdds?.draw ?? liveOdds?.Draw ?? 0) || undefined,
      away: Number(liveOdds?.away ?? liveOdds?.Away ?? 0) || undefined,
      lastUpdated: Date.now(),
      trend: 'stable' as const,
    };
    return {
      id,
      sport,
      teams: {
        home: { name: home, score: 0 },
        away: { name: away, score: 0 },
      },
      status: {
        time: "00'",
        isLive: true,
        phase: 'Live',
        minute: 0,
        period: 1,
      },
      liveOdds: odds,
      marketUrl: '/sports-betting',
      startTime: String(fx?.kickoffTime ?? ''),
      league: fx?.league ?? undefined,
    };
  };

  

  

  

  

  


  // 不再请求或回退到 mock 数据：无真实数据时显示空页

  // 确定最终显示的数据：live 状态优先显示模拟推进后的列表
  const items = (data && data.length) ? data : (Array.isArray(matches) ? matches : baseData);
  const mappedItems = (items ?? []).map((m) => ({ ...m, marketUrl: '/sports-betting' }));

  // 根据 URL 参数恢复抽屉状态
  useEffect(() => {
    const inplayId = searchParams?.get('inplay');
    if (!inplayId || !items) return;
    const found = items.find(m => m.id === inplayId);
    if (found) {
      setSelected(found);
      setOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, items]);

  const onOpen = (_m: LiveMatch) => {};

  useEffect(() => {
    if (!open || !selected || status !== 'live') return;
    const base = '';
    const rawId = String(selected.id);
    const norm1 = rawId.replace(/^market_/i, '').replace(/^0+/, '');
    const fid = norm1.match(/\d+$/)?.[0] || norm1;
    const stop = subscribeFixtureStream(base, fid, (d: any) => {
      setSelected((prev) => {
        if (!prev) return prev;
        if (d.kind === 'scores') {
          return { ...prev, teams: { home: { ...prev.teams.home, score: d.home }, away: { ...prev.teams.away, score: d.away } } };
        }
        if (d.kind === 'odds') {
          return { ...prev, liveOdds: { home: d.home, away: d.away, draw: d.draw ?? prev.liveOdds?.draw } };
        }
        return prev;
      });
    });
    return () => { stop && stop(); };
  }, [open, selected, status]);

  useEffect(() => {
    if (status !== 'live') return;
    const arr = Array.isArray(matches) ? matches : [];
    if (!arr.length) return;
    setData(arr);
    const base = '';
    const SUBSCRIBE_TOP_N = 8;
    const subs = arr.slice(0, SUBSCRIBE_TOP_N).map((m) => {
      const rawId = String(m.id);
      const norm1 = rawId.replace(/^market_/i, '').replace(/^0+/, '');
      const fid = norm1.match(/\d+$/)?.[0] || norm1;
      return subscribeFixtureStream(base, fid, (d: any) => {
        setData((prev) => {
          if (!prev) return prev;
          return prev.map((it) => {
            if (String(it.id) !== String(m.id)) return it;
            if (d.kind === 'scores') {
              return { ...it, teams: { home: { ...it.teams.home, score: d.home }, away: { ...it.teams.away, score: d.away } } };
            }
            if (d.kind === 'odds') {
              const existed = it.liveOdds || {} as any;
              return { ...it, liveOdds: { home: d.home ?? existed.home, away: d.away ?? existed.away, draw: d.draw ?? existed.draw } };
            }
            return it;
          });
        });
      });
    });
    return () => { subs.forEach((s) => s && s()); };
  }, [status, matches]);

  const onClose = () => {
    setOpen(false);
    // 清除 URL 中的 inplay 参数
    const params = new URLSearchParams(searchParams?.toString());
    params.delete('inplay');
    const qs = params.toString();
    router.replace(qs ? `?${qs}` : '', { scroll: false });
  };

  if (!items || items.length === 0) {
    if (loading) {
      return <div className="text-muted-foreground">{t('sports.live_grid.loading')}</div>;
    }
    // 无数据或错误时显示空页
    return <div className="text-sm text-muted-foreground">{t('sports.live_grid.empty')}</div>;
  }

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {(mappedItems ?? []).map((m) => (
          status === 'pre' ? (
            <PregameMatchCard key={m.id} match={m} />
          ) : status === 'final' ? (
            <FinalMatchCard key={m.id} match={m} />
          ) : (
            <LiveMatchCard key={m.id} match={m} />
          )
        ))}
      </div>
    </>
  );
}
