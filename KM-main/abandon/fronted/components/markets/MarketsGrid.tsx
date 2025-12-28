'use client';

import { useMarkets } from '@/hooks/useMarkets';
import { MarketCard } from '@/components/market/MarketCard';
import { useSimpleTranslation } from '@/lib/i18n-simple';

export function MarketsGrid() {
  const { markets, isLoading, error } = useMarkets({ limit: 24, trending: true });
  const { t } = useSimpleTranslation();

  if (isLoading) {
    return <div className="py-10 text-sm text-muted-foreground">{t('markets.grid.loading')}</div>;
  }
  if (error) {
    return <div className="py-10 text-sm text-red-500">{t('markets.grid.error')}: {String(error)}</div>;
  }

  if (!markets.length) {
    return <div className="py-10 text-sm text-muted-foreground">{t('markets.grid.empty')}</div>;
  }

  const handleUp = (id: string) => {};
  const handleDown = (id: string) => {};
  const handleClick = (id: string) => {};

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
      {markets.map((m) => (
        <MarketCard
          key={m.id}
          market={m}
          onUpVote={handleUp}
          onDownVote={handleDown}
          onCardClick={handleClick}
        />
      ))}
    </div>
  );
}