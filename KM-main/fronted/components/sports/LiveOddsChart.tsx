'use client';

import React, { useMemo } from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine } from 'recharts';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { ChartTooltipContent } from '@/components/ui/chart';

interface LiveOddsChartProps {
  homeCode: string;
  awayCode: string;
  data: { t: number; ts: number; home: number; away: number }[];
  liquidation: number;
  selectedTeam: 'home' | 'away' | null;
}

export function LiveOddsChart({ homeCode, awayCode, data, liquidation, selectedTeam }: LiveOddsChartProps) {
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

  const [yDomainMin, yDomainMax] = useMemo(() => {
    if (!data.length) return [1, 4];
    const min = Math.min(...data.map(p => Math.min(p.home, p.away)));
    const max = Math.max(...data.map(p => Math.max(p.home, p.away)));
    const paddedMin = Math.max(1, Number((min - 0.1).toFixed(2)));
    const paddedMax = Math.min(4, Number((max + 0.1).toFixed(2)));
    return [paddedMin, paddedMax];
  }, [data]);

  return (
    <Card className="tech-card w-full min-w-0">
      <CardHeader>
        <CardTitle className="text-center text-lg">Live Odds</CardTitle>
        <div className="text-xs text-muted-foreground text-center">0' — {totalMinutes}'</div>
      </CardHeader>
      <CardContent>
        <div className="h-[360px] min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis
                dataKey="x"
                type="number"
                domain={[0, Math.max(1, totalMinutes)]}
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
              <ReferenceLine y={liquidation} stroke="#9CA3AF" strokeDasharray="4 4" ifOverflow="extendDomain" label={{ position: 'right', value: 'Liquidation', fill: '#9CA3AF', fontSize: 10 }} />
              <Line type="monotone" dataKey="home" name={homeCode} stroke={homeStroke} strokeWidth={homeWidth} strokeOpacity={homeOpacity} dot={false} isAnimationActive={true} animationDuration={300} />
              <Line type="monotone" dataKey="away" name={awayCode} stroke={awayStroke} strokeWidth={awayWidth} strokeOpacity={awayOpacity} dot={false} isAnimationActive={true} animationDuration={300} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
