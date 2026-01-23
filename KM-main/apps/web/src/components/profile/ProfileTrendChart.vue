<template>
  <div class="trend-chart-container">
    <div class="chart-header">
      <h4 class="chart-title">{{ t('order.pnlTrend') || 'P&L Trend' }}</h4>
      <div class="time-selector">
        <button 
          v-for="range in timeRanges" 
          :key="range.value"
          :class="['time-btn', { active: selectedRange === range.value }]"
          @click="selectedRange = range.value"
        >
          {{ range.label }}
        </button>
      </div>
    </div>
    <div ref="chartRef" class="chart-area"></div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import * as echarts from 'echarts';

interface Props {
  pnlData?: { date: string; value: number }[];
  orders?: any[];
}

const props = withDefaults(defineProps<Props>(), {
  pnlData: () => [],
  orders: () => []
});

const { t } = useI18n();
const chartRef = ref<HTMLDivElement | null>(null);
let chartInstance: echarts.ECharts | null = null;
const selectedRange = ref('7d');

const timeRanges = [
  { label: '7D', value: '7d' },
  { label: '30D', value: '30d' },
  { label: 'ALL', value: 'all' }
];

// 从订单生成 PnL 数据
const chartData = computed(() => {
  if (props.pnlData && props.pnlData.length > 0) {
    return props.pnlData;
  }
  
  // 从订单数据生成累计 PnL
  if (props.orders && props.orders.length > 0) {
    const sortedOrders = [...props.orders]
      .filter(o => o.status === 'settled' && o.close_pnl !== undefined)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    
    let cumulative = 0;
    return sortedOrders.map(order => {
      cumulative += Number(order.close_pnl || 0);
      return {
        date: new Date(order.created_at).toLocaleDateString(),
        value: cumulative
      };
    });
  }
  
  // Mock 数据
  const now = new Date();
  const mockData = [];
  let cumPnl = 0;
  for (let i = 30; i >= 0; i--) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    cumPnl += (Math.random() - 0.4) * 50;
    mockData.push({
      date: date.toLocaleDateString(),
      value: Math.round(cumPnl * 100) / 100
    });
  }
  return mockData;
});

const filteredData = computed(() => {
  const data = chartData.value;
  if (selectedRange.value === 'all') return data;
  
  const days = selectedRange.value === '7d' ? 7 : 30;
  return data.slice(-days);
});

function initChart() {
  if (!chartRef.value) return;
  
  chartInstance = echarts.init(chartRef.value);
  updateChart();
}

function updateChart() {
  if (!chartInstance) return;
  
  const data = filteredData.value;
  const dates = data.map(d => d.date);
  const values = data.map(d => d.value);
  const lastValue = values[values.length - 1];
  const isPositive = values.length > 0 && (lastValue ?? 0) >= 0;
  
  const option: echarts.EChartsOption = {
    grid: {
      left: 50,
      right: 20,
      top: 20,
      bottom: 30
    },
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(30, 30, 30, 0.9)',
      borderColor: 'rgba(255, 255, 255, 0.1)',
      textStyle: { color: '#fff' },
      formatter: (params: any) => {
        const p = params[0];
        const value = p.value;
        const color = value >= 0 ? '#22c55e' : '#ef4444';
        return `${p.axisValue}<br/>
          <span style="color:${color};font-weight:bold">
            ${value >= 0 ? '+' : ''}$${value.toFixed(2)}
          </span>`;
      }
    },
    xAxis: {
      type: 'category',
      data: dates,
      axisLine: { lineStyle: { color: 'rgba(255,255,255,0.1)' } },
      axisLabel: { color: 'rgba(255,255,255,0.5)', fontSize: 10 },
      axisTick: { show: false }
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: 'rgba(255,255,255,0.05)' } },
      axisLabel: { 
        color: 'rgba(255,255,255,0.5)', 
        fontSize: 10,
        formatter: (v: number) => `$${v}`
      }
    },
    series: [{
      type: 'line',
      data: values,
      smooth: true,
      symbol: 'none',
      lineStyle: {
        width: 2,
        color: isPositive ? '#22c55e' : '#ef4444'
      },
      areaStyle: {
        color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: isPositive ? 'rgba(34, 197, 94, 0.3)' : 'rgba(239, 68, 68, 0.3)' },
          { offset: 1, color: 'rgba(0, 0, 0, 0)' }
        ])
      }
    }]
  };
  
  chartInstance.setOption(option);
}

function handleResize() {
  chartInstance?.resize();
}

onMounted(() => {
  initChart();
  window.addEventListener('resize', handleResize);
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  chartInstance?.dispose();
});

watch([filteredData, selectedRange], () => {
  updateChart();
});
</script>

<style scoped>
.trend-chart-container {
  background: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: 0.75rem;
  padding: 1rem;
}

.chart-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
}

.chart-title {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0;
}

.time-selector {
  display: flex;
  gap: 0.25rem;
  background: var(--bg-tertiary);
  border-radius: 0.375rem;
  padding: 0.125rem;
}

.time-btn {
  padding: 0.25rem 0.625rem;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
  border-radius: 0.25rem;
  transition: all 0.2s;
}

.time-btn:hover {
  color: var(--text-primary);
}

.time-btn.active {
  background: var(--color-brand);
  color: white;
}

.chart-area {
  width: 100%;
  height: 200px;
}
</style>
