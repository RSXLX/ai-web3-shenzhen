<template>
  <div class="odds-chart-panel">
    <!-- 顶部区域：图例 + 时间选择器 -->
    <div class="chart-header">
      <div class="chart-legend-inline">
        <div class="legend-item home">
          <span class="legend-dot"></span>
          <span class="team-name">{{ homeTeam }} {{ t('common.odds') }}</span>
        </div>
        <div class="legend-item away">
          <span class="legend-dot"></span>
          <span class="team-name">{{ awayTeam }} {{ t('common.odds') }}</span>
        </div>
      </div>
      
      <div class="time-range-tabs">
        <button 
          v-for="range in timeRanges" 
          :key="range.value"
          class="time-tab"
          :class="{ active: selectedRange === range.value }"
          @click="selectedRange = range.value"
        >
          {{ range.label }}
        </button>
      </div>
    </div>
    
    <!-- 图表类型切换（紧凑风格） -->
    <div class="chart-type-bar">
      <button 
        class="type-btn" 
        :class="{ active: chartType === 'line' }"
        @click="chartType = 'line'"
      >
        <svg class="type-icon" viewBox="0 0 16 16" fill="currentColor">
          <path d="M1 13L5 8L9 11L15 3" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        {{ t('common.lineChart') }}
      </button>
      <button 
        class="type-btn" 
        :class="{ active: chartType === 'candlestick' }"
        @click="chartType = 'candlestick'"
      >
        <svg class="type-icon" viewBox="0 0 16 16" fill="currentColor">
          <rect x="2" y="4" width="3" height="8" rx="0.5"/>
          <rect x="7" y="2" width="3" height="12" rx="0.5"/>
          <rect x="12" y="5" width="3" height="6" rx="0.5"/>
        </svg>
        {{ t('common.candleChart') }}
      </button>
    </div>

    <!-- 图表主体 -->
    <div class="chart-wrapper">
      <div v-if="isLoading" class="loading-state">
        <span class="loading-spinner"></span>
        {{ t('common.loading') }}
      </div>
      <div v-else-if="error" class="error-state">
        {{ error }}
      </div>
      <div v-else ref="chartRef" class="chart"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, nextTick, toRef } from 'vue';
import { useI18n } from 'vue-i18n';
import * as echarts from 'echarts';
import { useOddsStream, type OddsTick } from '../../composables/useOddsStream';

const { t, locale } = useI18n();

const props = defineProps<{
  marketId: string;
  homeTeam: string;
  awayTeam: string;
}>();

// 使用 WebSocket 统一数据流
const { 
  isLoading, 
  error: wsError, 
  oddsHistory: oddsData,
  latestOdds 
} = useOddsStream(toRef(props, 'marketId'), {
  autoConnect: true,
  autoSubscribe: true,
  includeHistory: true,
  reconnectInterval: 60000, // 60秒重连间隔
});

const chartRef = ref<HTMLElement | null>(null);
const error = ref('');
const selectedRange = ref('all');
const chartType = ref<'line' | 'candlestick'>('line');

let chartInstance: echarts.ECharts | null = null;

const timeRanges = computed(() => [
  { value: 'all', label: locale.value === 'zh' ? '全部' : 'All' },
  { value: '1h', label: '1H' },
  { value: '30m', label: '30M' },
  { value: '10m', label: '10M' }
]);


interface OHLC {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

// 原始数据过滤
const filteredRawData = computed(() => {
  if (selectedRange.value === 'all' || oddsData.value.length === 0) {
    return oddsData.value;
  }
  
  const now = new Date();
  let cutoff: Date;
  
  switch (selectedRange.value) {
    case '1h':
      cutoff = new Date(now.getTime() - 60 * 60 * 1000);
      break;
    case '30m':
      cutoff = new Date(now.getTime() - 30 * 60 * 1000);
      break;
    case '10m':
      cutoff = new Date(now.getTime() - 10 * 60 * 1000);
      break;
    default:
      return oddsData.value;
  }
  
  return oddsData.value.filter(tick => new Date(tick.ts) >= cutoff);
});

// 计算 OHLC 数据
const ohlcData = computed(() => {
  const raw = filteredRawData.value;
  if (!raw.length) return { home: [], away: [], times: [] };
  
  // 决定聚合粒度：根据数据量动态调整
  // 例如：如果数据超过 100 点，减少粒度
  let intervalMs = 60 * 1000; // 默认 1 分钟
  
  if (selectedRange.value === '10m') intervalMs = 30 * 1000; // 30s
  else if (selectedRange.value === 'all') intervalMs = 5 * 60 * 1000; // 5min
  
  const grouped: Record<string, OddsTick[]> = {};
  
  raw.forEach(tick => {
    const ts = new Date(tick.ts).getTime();
    const bucket = Math.floor(ts / intervalMs) * intervalMs;
    if (!grouped[bucket]) grouped[bucket] = [];
    grouped[bucket].push(tick);
  });
  
  const sortedBuckets = Object.keys(grouped).sort((a, b) => Number(a) - Number(b));
  
  const homeOHLC: OHLC[] = [];
  const awayOHLC: OHLC[] = [];
  const times: string[] = [];
  
  sortedBuckets.forEach(bucket => {
    const ticks = grouped[bucket];
    if (!ticks || ticks.length === 0) return;
    
    const date = new Date(Number(bucket));
    const timeStr = `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
    times.push(timeStr);
    
    // Home OHLC
    const homeVals: number[] = ticks.map((t: any) => Number(t.home || 0));
    if (homeVals.length > 0) {
      homeOHLC.push({
        time: timeStr,
        open: homeVals[0]!,
        high: Math.max(...homeVals),
        low: Math.min(...homeVals),
        close: homeVals[homeVals.length - 1]!
      });
    }
    
    // Away OHLC
    const awayVals: number[] = ticks.map((t: any) => Number(t.away || 0));
    if (awayVals.length > 0) {
      awayOHLC.push({
        time: timeStr,
        open: awayVals[0]!,
        high: Math.max(...awayVals),
        low: Math.min(...awayVals),
        close: awayVals[awayVals.length - 1]!
      });
    }
  });
  
  return { home: homeOHLC, away: awayOHLC, times };
});

// fetchOddsHistory 已被 useOddsStream 替代
// 数据通过 WebSocket 自动加载

// 生成 Mock 赔率历史数据
const generateMockData = (): OddsTick[] => {
  const data: OddsTick[] = [];
  const now = new Date();
  const baseHome = 1.85;
  const baseAway = 2.10;
  
  // 生成过去 2 小时的数据，每分钟一个点
  for (let i = 120; i >= 0; i--) {
    const ts = new Date(now.getTime() - i * 60 * 1000);
    // 添加随机波动
    const homeVariation = (Math.random() - 0.5) * 0.2;
    const awayVariation = (Math.random() - 0.5) * 0.2;
    
    data.push({
      ts: ts.toISOString(),
      home: Math.max(1.1, baseHome + homeVariation),
      away: Math.max(1.1, baseAway + awayVariation)
    });
  }
  
  return data;
};

const initChart = () => {
  if (!chartRef.value || filteredRawData.value.length === 0) return;
  
  if (chartInstance) {
    chartInstance.dispose();
  }
  
  chartInstance = echarts.init(chartRef.value);
  
  const isCandle = chartType.value === 'candlestick';
  const data = ohlcData.value;
  
  // 折线图直接使用原始过滤数据，K线图使用聚合数据
  const times = isCandle 
    ? data.times 
    : filteredRawData.value.map(d => {
        const date = new Date(d.ts);
        return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
      });
      
  const series: any[] = [];
  
  if (isCandle) {
    // K线图 Series
    series.push({
      name: props.homeTeam,
      type: 'candlestick',
      data: data.home.map(d => [d.open, d.close, d.low, d.high]),
      itemStyle: {
        color: '#22C55E',
        color0: 'rgba(34, 197, 94, 0.3)',
        borderColor: '#22C55E',
        borderColor0: '#22C55E'
      }
    });
    series.push({
      name: props.awayTeam,
      type: 'candlestick',
      data: data.away.map(d => [d.open, d.close, d.low, d.high]),
      itemStyle: {
        color: '#EF4444',
        color0: 'rgba(239, 68, 68, 0.3)',
        borderColor: '#EF4444',
        borderColor0: '#EF4444'
      }
    });
  } else {
    // 折线图 Series
    series.push({
      name: props.homeTeam,
      type: 'line',
      data: filteredRawData.value.map(d => d.home),
      smooth: true,
      symbol: 'circle',
      symbolSize: 0,
      showSymbol: false,
      emphasis: {
        focus: 'series',
        itemStyle: {
          borderWidth: 2
        }
      },
      lineStyle: {
        color: '#22C55E',
        width: 2.5
      },
      areaStyle: {
        color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: 'rgba(34, 197, 94, 0.25)' },
          { offset: 1, color: 'rgba(34, 197, 94, 0)' }
        ])
      }
    });
    series.push({
      name: props.awayTeam,
      type: 'line',
      data: filteredRawData.value.map(d => d.away),
      smooth: true,
      symbol: 'circle',
      symbolSize: 0,
      showSymbol: false,
      emphasis: {
        focus: 'series',
        itemStyle: {
          borderWidth: 2
        }
      },
      lineStyle: {
        color: '#EF4444',
        width: 2.5
      },
      areaStyle: {
        color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: 'rgba(239, 68, 68, 0.25)' },
          { offset: 1, color: 'rgba(239, 68, 68, 0)' }
        ])
      }
    });
  }
  
  // 计算赔率变化百分比
  const calcChange = (data: number[]) => {
    if (data.length < 2) return 0;
    const first = data[0] ?? 0;
    const last = data[data.length - 1] ?? 0;
    if (first === 0) return 0;
    return ((last - first) / first * 100);
  };

  const homeData = filteredRawData.value.map(d => d.home);
  const awayData = filteredRawData.value.map(d => d.away);
  const homeChange = calcChange(homeData);
  const awayChange = calcChange(awayData);

  const option: echarts.EChartsOption = {
    backgroundColor: 'transparent',
    grid: {
      left: '3%',
      right: '4%',
      bottom: '8%',
      top: '8%',
      containLabel: true
    },
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(20, 21, 23, 0.98)',
      borderColor: 'rgba(232, 165, 102, 0.4)',
      borderWidth: 1,
      borderRadius: 8,
      padding: [12, 16],
      textStyle: {
        color: '#fff',
        fontSize: 13
      },
      extraCssText: 'box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);',
      formatter: (params: any) => {
        const time = params[0].axisValue;
        let html = `
          <div style="font-size: 11px; color: #9AA0A6; margin-bottom: 10px; font-weight: 500;">
            ${time}
          </div>
        `;
        
        params.forEach((param: any, index: number) => {
          const isHome = param.seriesName === props.homeTeam;
          const color = isHome ? '#22C55E' : '#EF4444';
          const bgColor = isHome ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)';
          const change = isHome ? homeChange : awayChange;
          const changeColor = change >= 0 ? '#22C55E' : '#EF4444';
          const changeSymbol = change >= 0 ? '+' : '';
          
          if (param.seriesType === 'candlestick') {
            const [o, c, l, h] = param.value.slice(1);
            const candleChange = ((c - o) / o * 100);
            const candleColor = candleChange >= 0 ? '#22C55E' : '#EF4444';
            html += `
              <div style="display: flex; align-items: center; justify-content: space-between; margin-top: ${index > 0 ? '8px' : '0'}; padding: 8px 10px; background: ${bgColor}; border-radius: 6px; min-width: 180px;">
                <div style="display: flex; align-items: center; gap: 8px;">
                  <span style="width: 8px; height: 8px; border-radius: 50%; background: ${color};"></span>
                  <span style="font-size: 12px; color: #fff;">${param.seriesName}</span>
                </div>
                <div style="text-align: right;">
                  <div style="font-size: 14px; font-weight: 600; color: #fff;">${c.toFixed(2)}</div>
                  <div style="font-size: 10px; color: ${candleColor};">${candleChange >= 0 ? '+' : ''}${candleChange.toFixed(2)}%</div>
                </div>
              </div>
              <div style="margin-top: 4px; padding: 4px 10px; font-size: 10px; color: #5F6368; font-family: monospace;">
                O:${o.toFixed(2)} H:${h.toFixed(2)} L:${l.toFixed(2)} C:${c.toFixed(2)}
              </div>
            `;
          } else {
            html += `
              <div style="display: flex; align-items: center; justify-content: space-between; margin-top: ${index > 0 ? '8px' : '0'}; padding: 8px 10px; background: ${bgColor}; border-radius: 6px; min-width: 180px;">
                <div style="display: flex; align-items: center; gap: 8px;">
                  <span style="width: 8px; height: 8px; border-radius: 50%; background: ${color};"></span>
                  <span style="font-size: 12px; color: #fff;">${param.seriesName}</span>
                </div>
                <div style="text-align: right;">
                  <div style="font-size: 14px; font-weight: 600; color: #fff;">${param.value.toFixed(2)}</div>
                  <div style="font-size: 10px; color: ${changeColor};">${changeSymbol}${change.toFixed(2)}%</div>
                </div>
              </div>
            `;
          }
        });
        return html;
      }
    },
    xAxis: {
      type: 'category',
      data: times,
      axisLine: {
        lineStyle: {
          color: 'rgba(255, 255, 255, 0.08)'
        }
      },
      axisLabel: {
        color: 'rgba(255, 255, 255, 0.4)',
        fontSize: 10,
        interval: 'auto',
        showMaxLabel: true,
        showMinLabel: true
      },
      axisTick: { show: false },
      splitLine: { show: false }
    },
    yAxis: {
      type: 'value',
      scale: true,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: 'rgba(255, 255, 255, 0.4)',
        fontSize: 10,
        formatter: (value: number) => value.toFixed(2)
      },
      splitLine: {
        lineStyle: {
          color: 'rgba(255, 255, 255, 0.04)',
          type: 'dashed'
        }
      }
    },
    series: series
  };
  
  chartInstance.setOption(option);
};

// 监听类型变化
watch(chartType, () => {
  initChart();
});

// 监听时间范围变化
watch(selectedRange, () => {
  initChart();
});

// 监听窗口大小变化
const handleResize = () => {
  chartInstance?.resize();
};

// 监听数据变化，初始化/更新图表
watch(oddsData, async (newData) => {
  if (newData && newData.length > 0) {
    await nextTick();
    initChart();
  }
}, { deep: true });

// 监听实时更新，增量追加
watch(latestOdds, (tick) => {
  if (tick && chartInstance) {
    // 图表会通过 oddsData 自动更新
  }
});

// 监听 WebSocket 错误
watch(wsError, (err) => {
  if (err) {
    error.value = err;
  }
});

onMounted(() => {
  window.addEventListener('resize', handleResize);
  // 数据加载由 useOddsStream 自动处理
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  chartInstance?.dispose();
});
</script>

<style scoped>
.odds-chart-panel {
  background: var(--bg-card);
  border-radius: var(--radius-lg);
  padding: 1.25rem;
  border: 1px solid var(--border-light);
}

/* ===== 顶部区域：图例 + 时间 Tabs ===== */
.chart-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
}

.chart-legend-inline {
  display: flex;
  align-items: center;
  gap: 1.25rem;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.legend-item.home .legend-dot {
  background: var(--color-yes);
}

.legend-item.away .legend-dot {
  background: var(--color-no);
}

.team-name {
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--text-secondary);
}

/* ===== 时间范围 Tabs (Kalshi/Polymarket 风格) ===== */
.time-range-tabs {
  display: flex;
  align-items: center;
  gap: 2px;
  background: var(--bg-tertiary);
  padding: 3px;
  border-radius: var(--radius-md);
}

.time-tab {
  padding: 0.35rem 0.7rem;
  font-size: 0.7rem;
  font-weight: 500;
  background: transparent;
  color: var(--text-tertiary);
  border: none;
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: all 0.15s ease;
  letter-spacing: 0.02em;
}

.time-tab:hover {
  color: var(--text-secondary);
  background: rgba(255, 255, 255, 0.05);
}

.time-tab.active {
  background: var(--bg-card);
  color: var(--text-primary);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
}

/* ===== 图表类型切换 ===== */
.chart-type-bar {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
}

.type-btn {
  background: transparent;
  border: none;
  color: var(--text-tertiary);
  font-size: 0.75rem;
  padding: 0.3rem 0.6rem;
  border-radius: var(--radius-sm);
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 0.35rem;
  transition: all 0.15s ease;
}

.type-btn:hover {
  color: var(--text-secondary);
  background: rgba(255, 255, 255, 0.05);
}

.type-btn.active {
  color: var(--color-brand);
  background: var(--color-brand-bg);
}

.type-icon {
  width: 14px;
  height: 14px;
}

/* ===== 图表区域 ===== */
.chart-wrapper {
  height: 260px;
  position: relative;
}

.chart {
  width: 100%;
  height: 100%;
}

.loading-state,
.error-state {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-tertiary);
  font-size: 0.85rem;
}

.loading-spinner {
  width: 18px;
  height: 18px;
  border: 2px solid var(--border-light);
  border-top-color: var(--color-brand);
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin-right: 0.5rem;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* ===== 响应式设计 ===== */
@media (max-width: 600px) {
  .odds-chart-panel {
    padding: 1rem;
  }

  .chart-header {
    flex-direction: column;
    gap: 0.75rem;
    align-items: flex-start;
  }

  .chart-legend-inline {
    gap: 1rem;
  }

  .time-range-tabs {
    width: 100%;
    justify-content: space-between;
  }

  .time-tab {
    flex: 1;
    text-align: center;
    padding: 0.4rem 0.5rem;
  }

  .chart-wrapper {
    height: 200px;
  }

  .team-name {
    font-size: 0.75rem;
  }
}
</style>

