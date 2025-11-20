'use client';

import React from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { LiveMatch } from './LiveMatchCard';

export function PregameMatchCard({ match }: { match: LiveMatch }) {
  const { sport, teams, status, liveOdds, marketUrl } = match;

  const baseHref = marketUrl || '/sports-betting';
  const hasFixture = /[?&]fixtureId=/.test(baseHref);
  const sep = baseHref.includes('?') ? '&' : '?';
  const href = hasFixture
    ? `${baseHref}${sep}inplay=${encodeURIComponent(match.id)}`
    : `${baseHref}${sep}fixtureId=${encodeURIComponent(match.id)}&inplay=${encodeURIComponent(match.id)}`;

  const statusText = status.time || 'Scheduled';

  const CardInner = (
    <Card className="min-w-0 group cursor-pointer select-none transition-transform duration-200 ease-in-out hover:scale-[1.02] active:scale-[0.99] hover:shadow-lg">
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>{sport}</span>
          <div className="flex items-center gap-2">
            <span className={`text-xs text-muted-foreground`}>{statusText}</span>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-medium">{teams.home.name}</span>
          <span className="font-bold text-lg">—</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-medium">{teams.away.name}</span>
          <span className="font-bold text-lg">—</span>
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
      </CardContent>
    </Card>
  );

  return (
    <Link href={href} className="block">
      {CardInner}
    </Link>
  );
}