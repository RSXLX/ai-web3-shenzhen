'use client';

import React from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, ReferenceLine, Cell, ReferenceDot, Tooltip, Legend } from 'recharts';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { useSimpleTranslation } from '@/lib/i18n-simple';

// 自定义Tooltip组件
const CustomBarTooltip = ({ active, payload, label }: any) => {
  const { t } = useSimpleTranslation();
  
  if (active && payload && payload.length) {
    return (
      <div className="bg-popover text-popover-foreground p-3 border border-border rounded-md shadow-lg">
        <p className="font-semibold">{label}</p>
        <p className="text-sm">{t('sports.oddsChart.odds')}: <span className="font-bold">{payload[0].value.toFixed(2)}</span></p>
      </div>
    );
  }
  return null;
};

interface OddsChartProps {
  homeCode: string;
  awayCode: string;
  odds: { home: number; away: number; liquidation: number };
  selectedTeam: 'home' | 'away' | null;
}

export function OptimizedOddsChart({ homeCode, awayCode, odds, selectedTeam }: OddsChartProps) {
  const { t } = useSimpleTranslation();
  const data = [
    { name: homeCode, odds: odds.home },
    { name: awayCode, odds: odds.away }
  ];

  const ticks = [1.0, 1.5, 2.0, 2.5, 3.0, 3.5];

  return (
    <Card className="w-full min-w-0 border bg-card/50 backdrop-blur-sm shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-center text-lg">{t('sports.oddsChart.title')}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-[320px] min-w-0 md:h-[400px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart 
              data={data} 
              margin={{ 
                top: 10, 
                right: 20, 
                left: 10, 
                bottom: 30 
              }}
            >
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
                dataKey="name" 
                axisLine={false} 
                tickLine={false}
                tick={{ fontSize: 12 }}
              />
              <YAxis
                orientation="right"
                axisLine={false}
                tickLine={false}
                domain={[1, 3.5]}
                ticks={ticks}
                tickFormatter={(v: number) => v.toFixed(1)}
                tick={{ fontSize: 12 }}
              />
              <Tooltip content={<CustomBarTooltip />} />
              <Legend 
                verticalAlign="top" 
                align="center" 
                wrapperStyle={{ 
                  fontSize: 12,
                  paddingBottom: 10
                }} 
              />

              <Bar 
                dataKey="odds" 
                radius={[6, 6, 0, 0]}
                minPointSize={20}
              >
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
              <ReferenceDot 
                x={homeCode} 
                y={odds.home} 
                r={6} 
                fill="#A78BFA" 
                stroke="#ffffff" 
                strokeWidth={2}
              />
              <ReferenceDot 
                x={awayCode} 
                y={odds.away} 
                r={6} 
                fill="#34D399" 
                stroke="#ffffff" 
                strokeWidth={2}
              />

              {/* Liquidation dashed line with label */}
              <ReferenceLine
                y={odds.liquidation}
                stroke="#EF4444"
                strokeDasharray="6 6"
                ifOverflow="extendDomain"
              >
                <Label 
                  value={`${t('sports.oddsChart.liquidation')}: ${odds.liquidation.toFixed(2)}`} 
                  position="top" 
                  fill="#EF4444"
                  fontSize={12}
                />
              </ReferenceLine>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-center">
          <div className="bg-primary/5 p-2 rounded-md">
            <p className="text-xs text-muted-foreground">{homeCode} {t('sports.oddsChart.current')}</p>
            <p className="font-semibold">{odds.home.toFixed(2)}</p>
          </div>
          <div className="bg-secondary/5 p-2 rounded-md">
            <p className="text-xs text-muted-foreground">{awayCode} {t('sports.oddsChart.current')}</p>
            <p className="font-semibold">{odds.away.toFixed(2)}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// 为ReferenceLine添加Label类型
import { Label } from 'recharts';