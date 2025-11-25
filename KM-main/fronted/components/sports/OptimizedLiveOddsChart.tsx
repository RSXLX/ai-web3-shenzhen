'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine, Legend, Brush } from 'recharts';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { useSimpleTranslation } from '@/lib/i18n-simple';
import { Badge } from '@/components/ui/badge';

// 自定义Tooltip组件
const CustomLineTooltip = ({ active, payload, label }: any) => {
  const { t } = useSimpleTranslation();
  
  if (active && payload && payload.length) {
    return (
      <div className="bg-popover text-popover-foreground p-3 border border-border rounded-md shadow-lg">
        <p className="font-semibold">{t('sports.odds_live.minute', { minute: Math.floor(label) })}</p>
        {payload.map((entry: any, index: number) => (
          <div key={index} className="flex items-center gap-2 mt-1">
            <div 
              className="w-3 h-3 rounded-full" 
              style={{ backgroundColor: entry.color }}
            />
            <span className="text-sm">{entry.name}: <span className="font-medium">{entry.value.toFixed(2)}</span></span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

interface LiveOddsChartProps {
  homeCode: string;
  awayCode: string;
  data: { t: number; ts: number; home: number; away: number }[];
  liquidation: number;
  selectedTeam: 'home' | 'away' | null;
}

export function OptimizedLiveOddsChart({ homeCode, awayCode, data, liquidation, selectedTeam }: LiveOddsChartProps) {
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
    // 计算Y轴范围，确保液化线可见
    const min = liquidation > 0 ? Math.min(1, liquidation * 0.8) : 1;
    const max = liquidation > 0 ? Math.max(4, liquidation * 1.2) : 4;
    return [min, max];
  }, [liquidation]);

  const selectedLiquidation = useMemo(() => {
    if (!selectedTeam || !chartData.length) return null as number | null;
    const last = chartData[chartData.length - 1];
    const teamOdds = selectedTeam === 'home' ? Number(last.home || 0) : Number(last.away || 0);
    const otherOdds = selectedTeam === 'home' ? Number(last.away || 0) : Number(last.home || 0);
    const base = Math.max(teamOdds, otherOdds) * 0.85;
    const factor = (teamOdds > 0 && otherOdds > 0) ? (teamOdds / (teamOdds + otherOdds)) : 0.5;
    const min = yDomainMin;
    const max = yDomainMax;
    const val = base * (0.8 + 0.4 * factor);
    const clamp = (v: number) => Math.min(max, Math.max(min, Number(v.toFixed(2))));
    return clamp(val);
  }, [chartData, selectedTeam, yDomainMin, yDomainMax]);

  const [xDomain, setXDomain] = useState<[number, number]>([0, 0]);

  useEffect(() => {
    setXDomain([0, Number(lastX.toFixed(2))]);
  }, [lastX]);

  return (
    <Card className="w-full min-w-0 border bg-card/50 backdrop-blur-sm shadow-sm">
      <CardHeader className="pb-2">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <CardTitle className="text-lg">{t('sports.odds_live.title')}</CardTitle>
          <Badge variant="secondary" className="text-xs">
            {t('sports.odds_live.timeHeader', { end: Math.floor(lastX) as any })}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="h-[300px] min-w-0 md:h-[380px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart 
              data={chartData} 
              margin={{ 
                top: 10, 
                right: 20, 
                left: 10, 
                bottom: 40 
              }}
            >
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis
                dataKey="x"
                type="number"
                domain={xDomain}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => `${Math.floor(Number(v))}'`}
                minTickGap={32}
                height={40}
                tick={{ fontSize: 12 }}
              />
              <YAxis 
                domain={[yDomainMin, yDomainMax]} 
                axisLine={false} 
                tickLine={false} 
                tickMargin={8}
                tick={{ fontSize: 12 }}
              />
              <Tooltip content={<CustomLineTooltip />} />
              <Legend 
                verticalAlign="top" 
                align="center" 
                wrapperStyle={{ 
                  fontSize: 12,
                  paddingBottom: 10
                }} 
              />
              
              {selectedLiquidation !== null ? (
                <ReferenceLine 
                  y={selectedLiquidation as number} 
                  stroke="#EF4444" 
                  strokeDasharray="4 4" 
                  ifOverflow="extendDomain"
                >
                  <Label 
                    value={t('sports.odds_live.liquidation')} 
                    position="top" 
                    fill="#EF4444"
                    fontSize={12}
                  />
                </ReferenceLine>
              ) : null}
              
              <Line 
                type="monotone" 
                dataKey="home" 
                name={homeCode} 
                stroke={homeStroke} 
                strokeWidth={homeWidth} 
                strokeOpacity={homeOpacity} 
                dot={false} 
                isAnimationActive={false}
                activeDot={{ r: 6, strokeWidth: 0 }}
              />
              <Line 
                type="monotone" 
                dataKey="away" 
                name={awayCode} 
                stroke={awayStroke} 
                strokeWidth={awayWidth} 
                strokeOpacity={awayOpacity} 
                dot={false} 
                isAnimationActive={false}
                activeDot={{ r: 6, strokeWidth: 0 }}
              />
              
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
                  }
                }} 
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        
        {/* 添加当前赔率显示 */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className={`p-2 rounded-md ${selectedTeam === 'home' ? 'bg-primary/10 border border-primary/30' : 'bg-muted'}`}>
            <div className="flex justify-between items-center">
              <span className="text-sm font-medium">{homeCode}</span>
              <span className="font-bold">{chartData.length > 0 ? chartData[chartData.length - 1].home.toFixed(2) : Number(0).toFixed(2)}</span>
            </div>
          </div>
          <div className={`p-2 rounded-md ${selectedTeam === 'away' ? 'bg-primary/10 border border-primary/30' : 'bg-muted'}`}>
            <div className="flex justify-between items-center">
              <span className="text-sm font-medium">{awayCode}</span>
              <span className="font-bold">{chartData.length > 0 ? chartData[chartData.length - 1].away.toFixed(2) : Number(0).toFixed(2)}</span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function TravellerHandle(props: any) {
  const { x, y, width, height } = props;
  const bars = [-5, -1, 3];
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

// 为ReferenceLine添加Label类型
import { Label } from 'recharts';