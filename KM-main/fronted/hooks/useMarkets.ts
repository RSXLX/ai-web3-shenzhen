'use client';

import { useState, useEffect } from 'react';
import { Market } from '@/types';
import { apiClient } from '@/lib/apiClient';
import { mapBackendToUiMarket } from '@/lib/markets/mapper';

interface UseMarketsOptions {
  category?: string;
  limit?: number;
  trending?: boolean;
}

export function useMarkets(options: UseMarketsOptions = {}) {
  const [markets, setMarkets] = useState<Market[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    const fetchMarkets = async () => {
      try {
        setIsLoading(true);
        // 后端兼容接口
        const base = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1';
        const json = await apiClient.get(`/compat/markets`, {
          baseUrl: base,
          query: { page: 1, limit: options.limit ?? 20 },
          timeoutMs: 10000,
          signal: controller.signal,
        });
        const list: any[] = json?.data ?? [];
        const mapped: Market[] = list.map(mapBackendToUiMarket);

        // Filter by category if specified
        let filteredMarkets = mapped;
        if (options.category) {
          filteredMarkets = mapped.filter(market => market.category === options.category);
        }

        // Sort by trending if specified
        if (options.trending) {
          filteredMarkets.sort((a, b) => b.totalVolume - a.totalVolume);
        }

        if (!cancelled) {
          setMarkets(filteredMarkets);
          setError(null);
        }
      } catch (err) {
        const isAbort = (err as any)?.name === 'AbortError';
        if (!cancelled && !isAbort) {
          setError(err instanceof Error ? err.message : 'Failed to fetch markets');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    fetchMarkets();
    return () => { cancelled = true; controller.abort(); };
  }, [options.category, options.limit, options.trending]);

  return { markets, isLoading, error };
}