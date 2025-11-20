'use client';

import React from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { LiveMatch } from './LiveMatchCard';
import { LiveOddsChart } from '@/components/sports/LiveOddsChart';

function getFixtureId(url?: string) {
  if (!url) return undefined;
  const m = url.match(/(?:\?|&)fixtureId=([^&]+)/);
  return m ? decodeURIComponent(m[1]) : undefined;
}

export function FinalMatchCard({ match }: { match: LiveMatch }) {
  const { sport, teams, status, liveOdds, marketUrl, oddsHistory } = match;

  const baseHref = marketUrl || '/sports-betting';
  const hasFixture = /[?&]fixtureId=/.test(baseHref);
  const sep = baseHref.includes('?') ? '&' : '?';
  const href = hasFixture
    ? `${baseHref}${sep}inplay=${encodeURIComponent(match.id)}`
    : `${baseHref}${sep}fixtureId=${encodeURIComponent(match.id)}&inplay=${encodeURIComponent(match.id)}`;

  const fixtureId = getFixtureId(marketUrl);

  const CardInner = (
    <Card className="min-w-0 group cursor-pointer select-none transition-transform duration-200 ease-in-out hover:scale-[1.02] active:scale-[0.99] hover:shadow-lg">
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>{sport}</span>
          <div className="flex items-center gap-2">
            <span className="text-xs text-blue-500">FT</span>
            <span className="text-xs font-semibold text-muted-foreground">
              {(teams.home.score ?? '-')}
              <span className="px-1">-</span>
              {(teams.away.score ?? '-')}
            </span>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-medium">{teams.home.name}</span>
            <span className="font-bold text-lg">{teams.home.score ?? '-'}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-medium">{teams.away.name}</span>
            <span className="font-bold text-lg">{teams.away.score ?? '-'}</span>
          </div>
        </div>
        {liveOdds && (
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="rounded bg-muted px-2 py-1 text-center">
              <div className="text-xs text-muted-foreground">{teams.home.code || 'H'}</div>
              <div className="font-medium">{liveOdds.home?.toFixed(2) ?? '-'}</div>
            </div>
            {'draw' in liveOdds && liveOdds.draw && (
              <div className="rounded bg-muted px-2 py-1 text-center">
                <div className="text-xs text-muted-foreground">D</div>
                <div className="font-medium">{liveOdds.draw.toFixed(2)}</div>
              </div>
            )}
            <div className="rounded bg-muted px-2 py-1 text-center">
              <div className="text-xs text-muted-foreground">{teams.away.code || 'A'}</div>
              <div className="font-medium">{liveOdds.away?.toFixed(2) ?? '-'}</div>
            </div>
          </div>
        )}
        {Array.isArray(oddsHistory) && oddsHistory.length > 0 && (
          <div className="pt-2">
            <LiveOddsChart
              homeCode={teams.home.code || 'HOME'}
              awayCode={teams.away.code || 'AWAY'}
              data={oddsHistory.map((p: any, i: number) => ({ t: i, ts: p.ts, home: p.home, away: p.away }))}
              liquidation={2}
              selectedTeam={null}
              fixtureId={fixtureId}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );

  return (
    <Link href={href} className="block">
      {CardInner}
    </Link>
  );
}