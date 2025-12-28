'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { type LiveMatch } from '@/components/sports/LiveMatchCard';
import { fetchFixtures, type MockFixture } from '@/lib/sports/mockFixtures';
import { fixtureToLiveMatch } from '@/lib/sports/mapper';
import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from '@/components/ui/select';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getResponsiveWidthClasses } from '@/lib/constants/cardSizes';
import { formatDateTime } from '@/lib/utils';

type LeagueOption = {
  value: string;
  label: string;
};

const LEAGUES: LeagueOption[] = [
  { value: 'ALL', label: 'All Events' },
  { value: 'NFL', label: 'NFL' },
  { value: 'NBA', label: 'NBA' },
  { value: 'NCAA', label: 'NCAA' },
  { value: 'MLB', label: 'MLB' },
  { value: 'Premier League', label: 'Premier League' },
  { value: 'La Liga', label: 'La Liga' },
  { value: 'Serie A', label: 'Serie A' },
];

// 使用共享映射方法

function useFixturesSource(statusTab: 'ALL' | 'LIVE' | 'PRE' | 'FINAL', sportFilter: string) {
  const [matches, setMatches] = useState<LiveMatch[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);

  const load = async () => {
    // 取消上一轮未完成请求，确保最新响应不被旧响应覆盖
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seqLocal = ++seqRef.current;

    try {
      setLoading(true);
      const status = statusTab === 'ALL' ? undefined : statusTab.toLowerCase();
      const sport = sportFilter !== 'ALL' ? sportFilter : undefined;
      const fixtures = await fetchFixtures({ page: 1, limit: 50, status, sport }, { signal: controller.signal });
      const mm = fixtures.map(fixtureToLiveMatch);
      // 仅在仍为最新请求且未被取消时更新列表
      if (seqLocal === seqRef.current && !controller.signal.aborted) {
        setMatches(mm);
        setError(null);
      }
    } catch (e: any) {
      // 忽略手动取消（非超时导致的 AbortError）
      if (e?.name === 'AbortError' && e?.message !== 'Timeout') return;

      // 只有最新请求的错误才显示
      if (seqLocal === seqRef.current) {
        console.warn('[EventsQuickBar] load fixtures failed:', e);
        const msg = (e?.message === 'Timeout') ? '网络超时，请稍后重试' : (e?.message || '加载失败');
        setError(msg);
      }
    } finally {
      // 只有当这是最新请求时才关闭 loading
      if (seqLocal === seqRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    // 切换时清空旧数据并取消旧请求
    setMatches([]);
    if (abortRef.current) abortRef.current.abort();
    load();
    if (statusTab === 'LIVE') {
      const id = setInterval(load, 10000); // 10s 自动刷新，仅在 LIVE 下
      return () => { clearInterval(id); if (abortRef.current) abortRef.current.abort(); };
    }
    return () => { if (abortRef.current) abortRef.current.abort(); };
  }, [statusTab, sportFilter]);

  return { matches, loading, error, refresh: load };
}

export function EventsQuickBar() {
  
  // 状态筛选（ALL / LIVE / PRE / FINAL）与体育分类（ALL / sport）
  type StatusTab = 'ALL' | 'LIVE' | 'PRE' | 'FINAL';
  const [statusTab, setStatusTab] = useState<StatusTab>('ALL');
  const [selectedSport, setSelectedSport] = useState<string>('ALL');
  const { matches: allMatches, loading, error } = useFixturesSource(statusTab, selectedSport);

  const liveCount = useMemo(() => (allMatches || []).filter(m => m?.status?.isLive).length, [allMatches]);
  const finalCount = useMemo(() => (allMatches || []).filter(m => m?.status?.finished).length, [allMatches]);
  const preCount = useMemo(() => Math.max(0, (allMatches?.length || 0) - liveCount - finalCount), [allMatches, liveCount, finalCount]);

  // 根据选中状态与体育分类过滤
  const filteredItems = useMemo(() => {
    let base = [...(allMatches || [])];
    if (statusTab === 'LIVE') base = base.filter(m => m?.status?.isLive === true);
    else if (statusTab === 'FINAL') base = base.filter(m => m?.status?.finished === true);
    else if (statusTab === 'PRE') base = base.filter(m => !m?.status?.isLive && !m?.status?.finished);
    if (selectedSport !== 'ALL') base = base.filter(m => String(m.sport) === selectedSport);
    return base;
  }, [allMatches, statusTab, selectedSport]);

  // 分类（基于 sport）
  const categories = useMemo(() => Array.from(new Set(filteredItems.map(m => String(m.sport)))), [filteredItems]);
  const allSports = useMemo(() => Array.from(new Set((allMatches || []).map(m => String(m.sport)))), [allMatches]);

  // 按分类分组
  const grouped = useMemo(() => {
    const map: Record<string, LiveMatch[]> = {};
    categories.forEach(cat => { map[cat] = []; });
    filteredItems.forEach(m => {
      const cat = String(m.sport);
      (map[cat] ||= []).push(m);
    });
    return map;
  }, [filteredItems, categories]);

  const scrollerRef = useRef<HTMLDivElement>(null);
  const anchorsRef = useRef<Record<string, HTMLDivElement | null>>({});

  const scrollBy = (delta: number) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const scrollToCategory = (cat: string) => {
    const el = anchorsRef.current[cat];
    const scroller = scrollerRef.current;
    if (!el || !scroller) return;
    scroller.scrollTo({ left: el.offsetLeft - 12, behavior: 'smooth' });
  };

  // 抽屉交互
  const [open] = useState(false);

  return (
    <div className="w-full overflow-hidden">
      <div className="flex items-center justify-between mb-3 px-1">
        <Tabs value={statusTab} onValueChange={(v) => setStatusTab(v as StatusTab)}>
          <TabsList>
            <TabsTrigger value="ALL">全部 ({allMatches?.length || 0})</TabsTrigger>
            <TabsTrigger value="LIVE">直播 ({liveCount})</TabsTrigger>
            <TabsTrigger value="PRE">赛前 ({preCount})</TabsTrigger>
            <TabsTrigger value="FINAL">已结束 ({finalCount})</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="w-[160px]">
          <Select value={selectedSport} onValueChange={(v) => setSelectedSport(v)}>
            <SelectTrigger aria-label="选择体育分类">
              <SelectValue placeholder="All Sports" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Sports</SelectItem>
              {allSports.map((cat) => (
                <SelectItem key={`sport-${cat}`} value={cat}>{cat}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {error && (
        <Alert variant="destructive" className="mb-3">
          <AlertTitle>加载失败</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {/* 响应式滚动区域 */}
      <div className="relative w-full max-w-full overflow-hidden">
        <div className="absolute left-2 top-1/2 -translate-y-1/2 z-10">
          <Button variant="ghost" size="sm" aria-label="向左滚动" onClick={() => scrollBy(-400)}>
            <ChevronLeft className="w-4 h-4" />
          </Button>
        </div>
        <div className="absolute right-2 top-1/2 -translate-y-1/2 z-10">
          <Button variant="ghost" size="sm" aria-label="向右滚动" onClick={() => scrollBy(400)}>
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
        <div
          ref={scrollerRef}
          className="flex gap-2 w-full max-w-full overflow-x-auto scroll-smooth scrollbar-hide snap-x snap-mandatory pb-2 box-border"
        >
          {categories.map((cat) => (
            <React.Fragment key={`group-${cat}`}>
              <Card
                role="button"
                aria-label={`跳转 ${cat}`}
                onClick={() => scrollToCategory(cat)}
                className={`tech-card border rounded-md snap-start flex-shrink-0 ${getResponsiveWidthClasses('category')} h-[clamp(56px,12vw,80px)] cursor-pointer select-none transition-transform duration-300 ease-out hover:scale-[1.02] hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary`}
              >
                <CardContent className="p-2 flex items-center justify-center">
                  <span className="text-xs sm:text-sm font-semibold">{cat}</span>
                </CardContent>
              </Card>
              {(grouped[cat] || []).map((m, idx) => (
                <div
                  key={m.id}
                  ref={idx === 0 ? (el) => { anchorsRef.current[cat] = el; } : undefined}
                  className={`snap-start flex-shrink-0 ${getResponsiveWidthClasses('event')}`}
                >
                  <Link href={m.marketUrl} className="block">
                    <Card
                      className="tech-card border h-[clamp(80px,12vw,96px)] rounded-md cursor-pointer select-none transition-transform duration-300 ease-out hover:scale-[1.02] active:scale-[0.995] hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      <CardContent className="p-2">
                        <div className="text-[10px] md:text-xs text-muted-foreground mb-1 flex items-center justify-between leading-tight">
                          <div className="flex items-center gap-1">
                            <Badge variant="outline" className="px-1 py-0 text-[10px] uppercase">{String(m.sport)}</Badge>
                            {m.league && (
                              <Badge variant="secondary" className="px-1 py-0 text-[10px]">{String(m.league)}</Badge>
                            )}
                          </div>
                          <span className="font-medium">{formatDateTime(m.startTime || '')}</span>
                        </div>
                        
                        <div className="flex items-center justify-between">
                          <span className="text-primary font-semibold text-xs md:text-sm">{m.teams?.home?.code || ''}</span>
                          {m.status?.finished ? (
                            <span className="text-[11px] font-semibold">{m.teams?.home?.score ?? '-'}</span>
                          ) : m.status?.isLive ? (
                            <div className="flex items-center gap-1">
                              <span className="text-[11px] font-semibold">{m.teams?.home?.score ?? '-'}</span>
                              <span className="text-[11px] text-muted-foreground">({(m.liveOdds?.home != null ? Number(m.liveOdds.home).toFixed(2) : '-')})</span>
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">({(m.liveOdds?.home != null ? Number(m.liveOdds.home).toFixed(2) : '-')})</span>
                          )}
                          <span className="text-muted-foreground">-</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-emerald-400 font-semibold text-xs md:text-sm">{m.teams?.away?.code || ''}</span>
                          {m.status?.finished ? (
                            <span className="text-[11px] font-semibold">{m.teams?.away?.score ?? '-'}</span>
                          ) : m.status?.isLive ? (
                            <div className="flex items-center gap-1">
                              <span className="text-[11px] font-semibold">{m.teams?.away?.score ?? '-'}</span>
                              <span className="text-[11px] text-muted-foreground">({(m.liveOdds?.away != null ? Number(m.liveOdds.away).toFixed(2) : '-')})</span>
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">({(m.liveOdds?.away != null ? Number(m.liveOdds.away).toFixed(2) : '-')})</span>
                          )}
                          <span className="text-muted-foreground">-</span>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                </div>
              ))}
            </React.Fragment>
          ))}
          {loading && Array.from({ length: 3 }).map((_, i) => (
              <div key={`skeleton-${i}`} className={`snap-start flex-shrink-0 ${getResponsiveWidthClasses('event')}`}>
                <Card className="border bg-card text-card-foreground shadow-sm h-[clamp(56px,12vw,80px)] rounded-none">
                  <CardContent className="p-2">
                    <div className="w-full h-[clamp(40px,9vw,64px)] bg-muted animate-pulse rounded" />
                    <div className="mt-2 h-3 bg-muted animate-pulse rounded w-2/3" />
                  </CardContent>
                </Card>
              </div>
            ))}
          {!loading && filteredItems.length === 0 && (
            <div className="snap-start flex-shrink-0 px-4 py-2 text-sm text-muted-foreground">暂无相关赛事</div>
          )}
        </div>
      </div>

      
    </div>
  );
}

export default EventsQuickBar;
