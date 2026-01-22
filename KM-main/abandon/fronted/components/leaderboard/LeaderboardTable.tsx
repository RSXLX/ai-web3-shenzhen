'use client';

import { useEffect, useState } from 'react';
import { useSimpleTranslation } from '@/lib/i18n-simple';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

type LeaderboardItem = {
  rank: number
  address: string
  username?: string | null
  dollar_score: string
  ref_score: string
  pts_score: string
  multiplier: number
  total: string
}

export function LeaderboardTable() {
  const { t } = useSimpleTranslation();
  const [items, setItems] = useState<LeaderboardItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const formatNumber = (num: number) => {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(1) + 'M';
    }
    if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'k';
    }
    return num.toLocaleString();
  };

  const toNum = (s: string | number | null | undefined) => {
    const n = typeof s === 'number' ? s : Number(s || 0);
    return isFinite(n) ? n : 0;
  };

  useEffect(() => {
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const { apiClient } = await import('@/lib/apiClient');
        const res = await apiClient.get('/api/leaderboard', { timeoutMs: 8000 });
        const list: LeaderboardItem[] = (res?.items || res?.data?.items || []) as any;
        setItems(list);
      } catch (e: any) {
        setError(e?.message || '加载失败');
      } finally {
        setLoading(false);
      }
    };
    run();
  }, []);

  return (
    <div className="tech-card overflow-hidden">
      {/* Table Header */}
      <div className="bg-muted px-6 py-4">
        <div className="grid grid-cols-8 gap-4 text-sm font-semibold text-muted-foreground uppercase tracking-wider">
          <div>{t('leaderboard.rank')}</div>
          <div className="col-span-2">{t('leaderboard.user')}</div>
          <div className="text-right">$ SCORE</div>
          <div className="text-right">REF SCORE</div>
          <div className="text-right">PTS SCORE</div>
          <div className="text-right">MULTIPLIER</div>
          <div className="text-right">TOTAL</div>
        </div>
      </div>

      {/* Table Body */}
      <div className="space-y-2">
        {loading ? (
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="px-6 py-4">
              <div className="grid grid-cols-8 gap-4 items-center">
                <div className="h-6 w-8 bg-muted rounded animate-pulse" />
                <div className="col-span-2 flex items-center space-x-3">
                  <div className="w-10 h-10 bg-muted rounded-full animate-pulse" />
                  <div className="space-y-1">
                    <div className="h-4 w-28 bg-muted rounded animate-pulse" />
                    <div className="h-3 w-16 bg-muted rounded animate-pulse" />
                  </div>
                </div>
                {Array.from({ length: 5 }).map((_, j) => (
                  <div key={j} className="text-right"><div className="h-4 w-16 bg-muted rounded animate-pulse ml-auto" /></div>
                ))}
              </div>
            </div>
          ))
        ) : error ? (
          <div className="px-6 py-4 text-sm text-red-600">{error}</div>
        ) : items.length === 0 ? (
          <div className="px-6 py-4 text-sm text-muted-foreground">暂无数据</div>
        ) : (
        items.map((item) => (
          <div
            key={`${item.rank}-${item.address}`}
            className="px-6 py-4 hover:bg-accent transition-colors"
          >
            <div className="grid grid-cols-8 gap-4 items-center">
              {/* Rank */}
              <div className="flex items-center">
                <span
                  className={`text-2xl font-bold ${
                    Number(item.rank) === 1
                      ? 'text-yellow-500'
                      : Number(item.rank) === 2
                      ? 'text-gray-400'
                      : Number(item.rank) === 3
                      ? 'text-orange-600'
                      : 'text-gray-600'
                  }`}
                >
                  {Number(item.rank)}
                </span>
              </div>

              {/* User */}
              <div className="col-span-2 flex items-center space-x-3">
                <Avatar className="w-10 h-10">
                  <AvatarFallback className="bg-primary text-white">
                    {(item.username || item.address).slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <div className="font-semibold text-foreground">
                    {item.username || item.address}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    @{(item.username || item.address).toLowerCase()}
                  </div>
                </div>
              </div>

              {/* Dollar Score */}
              <div className="text-right">
                <div className="font-semibold text-foreground">
                  {formatNumber(toNum(item.dollar_score))}
                </div>
              </div>

              {/* Ref Score */}
              <div className="text-right">
                <div className="font-semibold text-foreground">
                  {formatNumber(toNum(item.ref_score))}
                </div>
              </div>

              {/* PTS Score */}
              <div className="text-right">
                <div className="font-semibold text-foreground">
                  {formatNumber(toNum(item.pts_score))}
                </div>
              </div>

              {/* Multiplier */}
              <div className="text-right">
                <div className="font-semibold text-primary">
                  {toNum(item.multiplier)}x
                </div>
              </div>

              {/* Total */}
              <div className="text-right">
                <div className="font-bold text-lg text-foreground">
                  {formatNumber(toNum(item.total))}
                </div>
                <div className="text-xs text-muted-foreground uppercase">
                  SC Score
                </div>
              </div>
            </div>
          </div>
        )))}
      </div>
    </div>
  );
}