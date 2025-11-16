import SportsBettingPageClient from '@/components/sports/SportsBettingPageClient';

type SportsBettingSearchParams = {
  fixtureId?: string;
  inplay?: string;
  autoOpen?: string;
  team?: 'home' | 'away';
  amount?: string;
  multiplier?: string;
};

export default function SportsBettingPage({ searchParams }: { searchParams?: SportsBettingSearchParams }) {
  const fixtureId = searchParams?.fixtureId ?? searchParams?.inplay;
  const isLiveSignal = String(searchParams?.inplay ?? '').length > 0;
  const team = (searchParams?.team === 'home' || searchParams?.team === 'away') ? searchParams?.team : undefined;
  const amount = (() => { const v = Number(searchParams?.amount); return Number.isFinite(v) && v > 0 ? v : undefined; })();
  const multiplier = (() => { const v = Number(searchParams?.multiplier); return Number.isFinite(v) && v > 0 ? v : undefined; })();
  const autoOpen = String(searchParams?.autoOpen ?? '').length > 0;
  return (
    <div className="min-h-screen bg-background relative z-[200]">
      <SportsBettingPageClient
        fixtureId={fixtureId}
        isLiveSignal={isLiveSignal}
        preset={{ team, amount, multiplier, autoOpen }}
      />
    </div>
  );
}
