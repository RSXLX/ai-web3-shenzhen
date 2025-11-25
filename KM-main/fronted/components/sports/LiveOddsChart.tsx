'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine, Legend, Brush } from 'recharts';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { useSimpleTranslation } from '@/lib/i18n-simple';
import { ChartTooltipContent } from '@/components/ui/chart';
import { LiveMatchTicker } from '@/components/sports/LiveMatchTicker';

interface LiveOddsChartProps {
  homeCode: string;
  awayCode: string;
  data: { t: number; ts: number; home: number; away: number }[];
  liquidation: number;
  selectedTeam: 'home' | 'away' | null;
  fixtureId?: string;
}

export function LiveOddsChart({ homeCode, awayCode, data, liquidation, selectedTeam, fixtureId }: LiveOddsChartProps) {
  const { t } = useSimpleTranslation();
  const homeStroke = '#6A4BFF';
  const awayStroke = '#00E0A8';

  const homeWidth = selectedTeam === 'home' ? 3 : 2;
  const awayWidth = selectedTeam === 'away' ? 3 : 2;
  const homeOpacity = selectedTeam ? (selectedTeam === 'home' ? 1 : 0.8) : 1;
  const awayOpacity = selectedTeam ? (selectedTeam === 'away' ? 1 : 0.8) : 1;

  const startTs = data.length ? data[0].ts : 0;
  const endTs = data.length ? data[data.length - 1].ts : 0;
  const totalMinutes = Math.max(0, Math.floor((endTs - startTs) / 60000));

  const chartData = useMemo(() => {
    if (!data.length) return [] as { x: number; home: number; away: number }[];
    const s = data[0].ts;
    return data.map(p => ({ x: Math.max(0, (p.ts - s) / 60000), home: p.home, away: p.away }));
  }, [data]);

  const lastX = useMemo(() => {
    if (!chartData.length) return 0;
    const v = chartData[chartData.length - 1].x;
    return Number.isFinite(Number(v)) ? Number(v) : 0;
  }, [chartData]);

  const [yDomainMin, yDomainMax] = useMemo(() => {
    const vals: number[] = [];
    for (const p of chartData) { if (typeof p.home === 'number') vals.push(p.home); if (typeof p.away === 'number') vals.push(p.away); }
    if (typeof liquidation === 'number' && liquidation > 0) vals.push(liquidation);
    const baseMin = vals.length ? Math.min(...vals) : 1;
    const baseMax = vals.length ? Math.max(...vals) : 4;
    const pad = 0.1;
    const min = Math.max(1, Number((baseMin - pad).toFixed(2)));
    const max = Math.min(6, Number((baseMax + pad).toFixed(2)));
    return [min, Math.max(min + 0.5, max)];
  }, [chartData, liquidation]);

  const selectedLiquidation = useMemo(() => {
    if (!selectedTeam || !chartData.length) return null as number | null;
    const last = chartData[chartData.length - 1];
    const teamOdds = selectedTeam === 'home' ? Number(last.home || 0) : Number(last.away || 0);
    const otherOdds = selectedTeam === 'home' ? Number(last.away || 0) : Number(last.home || 0);
    const base = Math.max(teamOdds, otherOdds) * 0.85;
    const factor = (teamOdds > 0 && otherOdds > 0) ? (teamOdds / (teamOdds + otherOdds)) : 0.5;
    const val = base * (0.8 + 0.4 * factor);
    const clamp = (v: number) => Math.min(yDomainMax, Math.max(yDomainMin, Number(v.toFixed(2))));
    return clamp(val);
  }, [chartData, selectedTeam, yDomainMin, yDomainMax]);

  const [xDomain, setXDomain] = useState<[number, number]>([0, 0]);
  const [autoFollow, setAutoFollow] = useState<boolean>(true);

  useEffect(() => {
    if (autoFollow) {
      setXDomain([0, Number(lastX.toFixed(2))]);
    }
  }, [lastX, autoFollow]);

  return (
    <Card className="tech-card w-full min-w-0">
      <CardHeader>
        <CardTitle className="text-center text-lg">{t('sports.odds_live.title')}</CardTitle>
        <div className="text-xs text-muted-foreground text-center">{t('sports.odds_live.timeHeader', { end: Math.floor(lastX) as any })}</div>
        {fixtureId ? (
          <div className="mt-2">
            <LiveMatchTicker fixtureId={fixtureId} />
          </div>
        ) : null}
      </CardHeader>
      <CardContent>
        <div className="h-[360px] min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis
                dataKey="x"
                type="number"
                domain={xDomain}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => `${Math.floor(Number(v))}'`}
                minTickGap={32}
              />
              <YAxis domain={[yDomainMin, yDomainMax]} axisLine={false} tickLine={false} tickMargin={8} />
              <Tooltip
                content={({ active, payload, label }) => {
                  if (!active || !payload || payload.length === 0) return null
                  const items = payload.map((p: any) => ({ name: p.name, value: typeof p.value === 'number' ? p.value.toFixed(2) : p.value, color: p.color }))
                  return <ChartTooltipContent label={`${Math.floor(Number(label))}'`} items={items} />
                }}
              />
              <Legend verticalAlign="top" align="center" wrapperStyle={{ fontSize: 12 }} />
              {selectedLiquidation !== null ? (
                <ReferenceLine y={selectedLiquidation as number} stroke="#9CA3AF" strokeDasharray="4 4" ifOverflow="extendDomain" label={{ position: 'right', value: t('sports.odds_live.liquidation'), fill: '#9CA3AF', fontSize: 10 }} />
              ) : null}
              <Line type="monotone" dataKey="home" name={homeCode} stroke={homeStroke} strokeWidth={homeWidth} strokeOpacity={homeOpacity} dot={false} isAnimationActive={false} />
              <Line type="monotone" dataKey="away" name={awayCode} stroke={awayStroke} strokeWidth={awayWidth} strokeOpacity={awayOpacity} dot={false} isAnimationActive={false} />
              <Brush
                dataKey="x"
                height={24}
                travellerWidth={12}
                stroke={"hsl(var(--ring))"}
                fill={"hsl(var(--secondary) / 0.35)"}
                traveller={<TravellerHandle />}
                onChange={(range: any) => {
                  if (!range) return;
                  const start = typeof range.startIndex === 'number' ? chartData[range.startIndex]?.x ?? xDomain[0] : xDomain[0];
                  const end = typeof range.endIndex === 'number' ? chartData[range.endIndex]?.x ?? xDomain[1] : xDomain[1];
                  if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
                    setXDomain([Number(start.toFixed(2)), Number(end.toFixed(2))]);
                    setAutoFollow(false);
                  }
                }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

function TravellerHandle(props: any) {
  const { x, y, width, height } = props;
  const bars = [ -5, -1, 3 ];
  const r = 6;
  return (
    <g transform={`translate(${x},${y})`} className="recharts-brush-traveller">
      <rect width={width} height={height} rx={r} fill={'hsl(var(--primary))'} stroke={'hsl(var(--ring))'} />
      {bars.map((dx, i) => (
        <rect key={i} x={width / 2 + dx} y={6} width={2} height={height - 12} fill={'hsl(var(--primary-foreground))'} opacity={0.6} />
      ))}
    </g>
  );
}
