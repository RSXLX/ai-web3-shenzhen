'use client';

import React, { useMemo, useState } from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { useSimpleTranslation } from '@/lib/i18n-simple';
import { LiveMatchTicker } from '@/components/sports/LiveMatchTicker';
import { format } from 'date-fns';

interface ProbabilityChartProps {
  homeCode: string;
  awayCode: string;
  data: { ts: number; home: number; away: number }[];
  selectedTeam: 'home' | 'away' | null;
  fixtureId?: string;
  isLive?: boolean;
}

export function ProbabilityChart({ homeCode, awayCode, data, selectedTeam, fixtureId, isLive }: ProbabilityChartProps) {
  const { t } = useSimpleTranslation();

  // Polymarket-like colors
  const homeColor = '#00E0A8'; // Green-ish (Yes/Home)
  const awayColor = '#FF4757'; // Red-ish (No/Away)

  const chartData = useMemo(() => {
    if (!data.length) return [];
    return data.map(p => ({
      ts: p.ts,
      homeProb: Math.round((1 / p.home) * 100),
      awayProb: Math.round((1 / p.away) * 100),
      homeOdds: p.home,
      awayOdds: p.away,
    }));
  }, [data]);

  const [hoverData, setHoverData] = useState<any>(null);

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const dateStr = format(new Date(label), 'MMM dd, HH:mm:ss');
      return (
        <div className="bg-popover border border-border p-2 rounded shadow-md text-xs z-50">
          <p className="mb-2 font-mono text-muted-foreground">{dateStr}</p>
          {payload.map((entry: any) => (
            <div key={entry.name} className="flex items-center gap-2 mb-1 last:mb-0">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
              <span className="font-semibold">{entry.name}</span>
              <span className="font-mono">{entry.value}%</span>
              <span className="text-muted-foreground text-[10px] ml-auto">({(100/entry.value).toFixed(2)}x)</span>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  const currentHome = chartData.length ? chartData[chartData.length-1].homeProb : 0;
  const currentAway = chartData.length ? chartData[chartData.length-1].awayProb : 0;

  return (
    <Card className="tech-card w-full min-w-0 border-none shadow-none bg-transparent">
      <CardHeader className="pb-0 px-0 pt-2">
        <div className="flex justify-between items-center mb-4 px-4">
            <div className="flex flex-col">
                 <CardTitle className="text-lg font-medium flex items-center gap-2">
                    {isLive ? t('sports.odds_live.title') : t('sports.oddsChart.title')}
                    {isLive && <span className="inline-block w-2 h-2 bg-red-500 rounded-full animate-pulse" />}
                 </CardTitle>
                 <div className="text-sm text-muted-foreground mt-1">
                    {hoverData ? (
                        <span className="font-mono">
                            {format(new Date(hoverData.ts), 'HH:mm:ss')}
                        </span>
                    ) : (
                        <span>Market Probability</span>
                    )}
                 </div>
            </div>
             {fixtureId && isLive && <LiveMatchTicker fixtureId={fixtureId} />}
        </div>
        <div className="flex items-center gap-6 px-4 pb-2">
            <div className="flex flex-col">
                <span className="text-xs text-muted-foreground">{homeCode}</span>
                <span className="text-2xl font-bold" style={{ color: homeColor }}>
                    {hoverData ? hoverData.homeProb : currentHome}%
                </span>
            </div>
            <div className="flex flex-col">
                <span className="text-xs text-muted-foreground">{awayCode}</span>
                <span className="text-2xl font-bold" style={{ color: awayColor }}>
                    {hoverData ? hoverData.awayProb : currentAway}%
                </span>
            </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="h-[320px] w-full mt-2">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{ top: 5, right: 0, left: 0, bottom: 0 }}
              onMouseMove={(e: any) => {
                if (e.activePayload && e.activePayload.length) {
                    setHoverData(e.activePayload[0].payload);
                }
              }}
              onMouseLeave={() => setHoverData(null)}
            >
              <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.1} stroke="#888" />
              <XAxis
                dataKey="ts"
                type="number"
                domain={['dataMin', 'dataMax']}
                tickFormatter={(ts) => format(new Date(ts), 'HH:mm')}
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 10, fill: '#666' }}
                minTickGap={50}
                dy={10}
              />
              <YAxis
                domain={[0, 100]}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${v}%`}
                orientation="right"
                tick={{ fontSize: 10, fill: '#666' }}
                dx={-5}
              />
              <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#888', strokeWidth: 1, strokeDasharray: '4 4' }} />
              <Line
                type="monotone" 
                dataKey="homeProb"
                name={homeCode}
                stroke={homeColor}
                strokeWidth={selectedTeam === 'home' ? 3 : 2}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 0 }}
                isAnimationActive={false}
                opacity={selectedTeam && selectedTeam !== 'home' ? 0.3 : 1}
              />
              <Line
                type="monotone"
                dataKey="awayProb"
                name={awayCode}
                stroke={awayColor}
                strokeWidth={selectedTeam === 'away' ? 3 : 2}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 0 }}
                isAnimationActive={false}
                opacity={selectedTeam && selectedTeam !== 'away' ? 0.3 : 1}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
