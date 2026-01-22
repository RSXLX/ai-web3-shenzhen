'use client';

import React from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, ReferenceLine, Cell, ReferenceDot, Tooltip, Legend, Line, ComposedChart, Area } from 'recharts';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useSimpleTranslation } from '@/lib/i18n-simple';

interface EnhancedOddsChartProps {
  homeCode: string;
  awayCode: string;
  odds: { home: number; away: number; liquidation: number };
  selectedTeam: 'home' | 'away' | null;
  historicalData?: { timestamp: string; home: number; away: number }[];
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: any[];
  label?: string;
}

const CustomTooltip: React.FC<CustomTooltipProps> = ({ active, payload, label }) => {
  const { t } = useSimpleTranslation();
  
  if (active && payload && payload.length) {
    return (
      <div className="bg-background border border-border rounded-lg p-4 shadow-lg">
        <p className="font-bold text-foreground">{label}</p>
        {payload.map((entry, index) => (
          <div key={index} className="flex items-center gap-2 mt-2">
            <div 
              className="w-3 h-3 rounded-full" 
              style={{ backgroundColor: entry.color }}
            />
            <span className="text-foreground">
              {entry.dataKey === 'liquidation' ? t('sports.oddsChart.liquidation') : entry.name}: 
              <span className="font-semibold ml-2">{typeof entry.value === 'number' ? entry.value.toFixed(2) : entry.value}</span>
            </span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

export function EnhancedOddsChart({ homeCode, awayCode, odds, selectedTeam, historicalData }: EnhancedOddsChartProps) {
  const { t } = useSimpleTranslation();
  
  // 如果有历史数据，展示动态图表
  if (historicalData && historicalData.length > 0) {
    // 转换历史数据格式
    const chartData = historicalData.map(item => ({
      ...item,
      liquidation: odds.liquidation // 添加液化线数据
    }));
    
    return (
      <Card className="tech-card w-full min-w-0">
        <CardHeader>
          <CardTitle className="text-center text-lg flex justify-between items-center">
            <span>{t('sports.oddsChart.title')}</span>
            <Badge variant="outline" className="text-xs">
              {t('sports.oddsChart.live')}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-[420px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 40, left: 20, bottom: 30 }}>
                <defs>
                  <linearGradient id="homeGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7C5CFF" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#7C5CFF" stopOpacity={0.25} />
                  </linearGradient>
                  <linearGradient id="awayGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#10B981" stopOpacity={0.25} />
                  </linearGradient>
                </defs>
                
                <XAxis 
                  dataKey="timestamp" 
                  axisLine={false} 
                  tickLine={false} 
                  fontSize={12}
                  angle={-45}
                  textAnchor="end"
                  height={60}
                />
                <YAxis
                  orientation="right"
                  axisLine={false}
                  tickLine={false}
                  domain={[Math.min(...chartData.map(d => Math.min(d.home, d.away))) - 0.1, 
                          Math.max(...chartData.map(d => Math.max(d.home, d.away))) + 0.2]}
                  tickFormatter={(v: number) => v.toFixed(1)}
                />
                <Tooltip content={<CustomTooltip />} />
                <Legend verticalAlign="top" align="center" wrapperStyle={{ fontSize: 12 }} />
                
                {/* 历史赔率线 */}
                <Line 
                  type="monotone" 
                  dataKey="home" 
                  stroke="#7C5CFF" 
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  activeDot={{ r: 6 }}
                />
                <Line 
                  type="monotone" 
                  dataKey="away" 
                  stroke="#10B981" 
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  activeDot={{ r: 6 }}
                />
                
                {/* 液化线 */}
                <ReferenceLine
                  y={odds.liquidation}
                  stroke="#FF4757"
                  strokeDasharray="6 6"
                  label={{ 
                    value: `${t('sports.oddsChart.liquidation')}: ${odds.liquidation.toFixed(2)}`, 
                    position: 'top', 
                    fill: '#FF4757',
                    fontSize: 12
                  }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div className="text-center">
              <div className="text-sm text-muted-foreground">{homeCode} {t('sports.oddsChart.current')}</div>
              <div className="text-xl font-bold text-primary">{odds.home.toFixed(2)}</div>
            </div>
            <div className="text-center">
              <div className="text-sm text-muted-foreground">{awayCode} {t('sports.oddsChart.current')}</div>
              <div className="text-xl font-bold text-secondary-foreground">{odds.away.toFixed(2)}</div>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }
  
  // 如果没有历史数据，使用原始的静态图表
  const data = [
    { name: homeCode, odds: odds.home },
    { name: awayCode, odds: odds.away }
  ];

  const ticks = [1.0, 1.5, 2.0, 2.5, 3.0, 3.5];

  return (
    <Card className="tech-card w-full min-w-0">
      <CardHeader>
        <CardTitle className="text-center text-lg">{t('sports.oddsChart.title')}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-[420px] min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 10, right: 40, left: 0, bottom: 20 }}>
              <defs>
                <linearGradient id="homeGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#7C5CFF" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="#7C5CFF" stopOpacity={0.25} />
                </linearGradient>
                <linearGradient id="awayGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="#10B981" stopOpacity={0.25} />
                </linearGradient>
              </defs>

              <XAxis dataKey="name" axisLine={false} tickLine={false} />
              <YAxis
                orientation="right"
                axisLine={false}
                tickLine={false}
                domain={[1, 3.5]}
                ticks={ticks}
                tickFormatter={(v: number) => v.toFixed(1)}
              />
              <Tooltip formatter={(value: any, name: any) => [typeof value === 'number' ? value.toFixed(2) : value, name]} />
              <Legend verticalAlign="top" align="center" wrapperStyle={{ fontSize: 12 }} />

              <Bar dataKey="odds" radius={[6, 6, 0, 0]}>
                {data.map((entry, index) => {
                  const isHome = entry.name === homeCode;
                  const isSelected = (selectedTeam === 'home' && isHome) || (selectedTeam === 'away' && !isHome);
                  return (
                    <Cell
                      key={`cell-${index}`}
                      fill={isHome ? 'url(#homeGradient)' : 'url(#awayGradient)'}
                      opacity={selectedTeam ? (isSelected ? 1 : 0.6) : 1}
                      stroke={isSelected ? '#ffffff' : undefined}
                      strokeWidth={isSelected ? 2 : 0}
                    />
                  );
                })}
              </Bar>

              {/* Top circle markers */}
              <ReferenceDot x={homeCode} y={odds.home} r={8} fill="#A78BFA" stroke="#ffffff" />
              <ReferenceDot x={awayCode} y={odds.away} r={8} fill="#34D399" stroke="#ffffff" />

              {/* Liquidation dashed line with label on right */}
              <ReferenceLine
                y={odds.liquidation}
                stroke="#FF4757"
                strokeDasharray="6 6"
                ifOverflow="extendDomain"
                label={{ value: odds.liquidation.toFixed(2), position: 'right', fill: '#fff' }}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-4 text-center">
          <p className="text-sm text-destructive">{t('sports.oddsChart.liquidation')}: {odds.liquidation.toFixed(2)}</p>
        </div>
      </CardContent>
    </Card>
  );
}