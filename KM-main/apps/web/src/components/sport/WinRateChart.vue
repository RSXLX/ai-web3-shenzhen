<template>
  <div class="chart-container">
    <!-- 顶部区域：图例 + 时间控制 -->
    <div class="chart-header">
      <div class="chart-legend-inline">
        <div class="legend-item home">
          <span class="legend-dot"></span>
          <span class="team-name"
            >{{ homeTeamName || t("common.homeTeam") }}
            {{ t("common.odds") }}</span
          >
        </div>
        <div class="legend-item away">
          <span class="legend-dot"></span>
          <span class="team-name"
            >{{ awayTeamName || t("common.awayTeam") }}
            {{ t("common.odds") }}</span
          >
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

    <!-- 图表主体 -->
    <div ref="chartRef" class="chart"></div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, toRef } from "vue";
import { useI18n } from "vue-i18n";
import * as echarts from "echarts";
import { useOddsStream, type OddsTick } from "../../composables/useOddsStream";

const { t, locale } = useI18n();

// Props
const props = defineProps<{
  homeTeamName: string;
  awayTeamName: string;
  homeOdds: number;
  awayOdds: number;
  marketId?: string; // 新增：市场 ID，用于加载历史数据
}>();

// 图表引用
const chartRef = ref<HTMLElement | null>(null);
let chartInstance: echarts.ECharts | null = null;
const MAX_CHART_POINTS = 100;

// 时间范围选择
const selectedRange = ref("all");
const timeRanges = computed(() => [
  { value: "all", label: locale.value === "zh" ? "全部" : "All" },
  { value: "30m", label: "30M" },
  { value: "10m", label: "10M" },
  { value: "5m", label: "5M" },
]);

// 使用 WebSocket 加载历史数据（如果有 marketId）
const { oddsHistory } = props.marketId
  ? useOddsStream(toRef(props, "marketId") as any, {
      autoConnect: true,
      autoSubscribe: true,
      includeHistory: true,
      reconnectInterval: 60000,
    })
  : { oddsHistory: ref<OddsTick[]>([]) };

// 图表数据
const chartData = ref<{
  timestamps: string[];
  homeOdds: number[];
  awayOdds: number[];
}>({
  timestamps: [],
  homeOdds: [],
  awayOdds: [],
});

// 根据时间范围过滤数据
const filteredData = computed(() => {
  if (
    selectedRange.value === "all" ||
    chartData.value.timestamps.length === 0
  ) {
    return chartData.value;
  }

  let cutoffMinutes = 30;

  switch (selectedRange.value) {
    case "30m":
      cutoffMinutes = 30;
      break;
    case "10m":
      cutoffMinutes = 10;
      break;
    case "5m":
      cutoffMinutes = 5;
      break;
  }

  // 简单的时间过滤 - 基于索引，保留最后 N 个数据点
  const pointsToKeep = Math.min(
    cutoffMinutes * 2,
    chartData.value.timestamps.length,
  );
  const startIdx = Math.max(
    0,
    chartData.value.timestamps.length - pointsToKeep,
  );

  return {
    timestamps: chartData.value.timestamps.slice(startIdx),
    homeOdds: chartData.value.homeOdds.slice(startIdx),
    awayOdds: chartData.value.awayOdds.slice(startIdx),
  };
});

// 暴露方法给父组件
const updateChartWithLiveOdds = (home: number, away: number) => {
  const now = new Date().toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
  });

  chartData.value.timestamps.push(now);
  chartData.value.homeOdds.push(home);
  chartData.value.awayOdds.push(away);

  // 限制数据点数量
  if (chartData.value.timestamps.length > MAX_CHART_POINTS) {
    chartData.value.timestamps.shift();
    chartData.value.homeOdds.shift();
    chartData.value.awayOdds.shift();
  }

  // 更新图表
  updateChart();
};

defineExpose({ updateChartWithLiveOdds });

// 更新图表
function updateChart() {
  if (!chartInstance) return;

  const data = filteredData.value;
  chartInstance.setOption({
    xAxis: { data: data.timestamps },
    series: [{ data: data.homeOdds }, { data: data.awayOdds }],
  });
}

// 初始化图表
function initChart() {
  if (!chartRef.value) return;

  chartInstance = echarts.init(chartRef.value);

  const data = filteredData.value;

  const option: echarts.EChartsOption = {
    backgroundColor: "transparent",
    tooltip: {
      trigger: "axis",
      backgroundColor: "rgba(20, 21, 23, 0.98)",
      borderColor: "rgba(232, 165, 102, 0.4)",
      borderWidth: 1,
      borderRadius: 8,
      padding: [12, 16],
      textStyle: {
        color: "#fff",
        fontSize: 13,
      },
      extraCssText: "box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);",
      formatter: (params: any) => {
        const time = params[0].axisValue;
        let html = `
          <div style="font-size: 11px; color: #9AA0A6; margin-bottom: 10px; font-weight: 500;">
            ${time}
          </div>
        `;

        params.forEach((param: any, index: number) => {
          const isHome = index === 0;
          const color = isHome ? "#22C55E" : "#EF4444";
          const bgColor = isHome
            ? "rgba(34, 197, 94, 0.15)"
            : "rgba(239, 68, 68, 0.15)";

          html += `
            <div style="display: flex; align-items: center; justify-content: space-between; margin-top: ${index > 0 ? "8px" : "0"}; padding: 8px 10px; background: ${bgColor}; border-radius: 6px; min-width: 160px;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <span style="width: 8px; height: 8px; border-radius: 50%; background: ${color};"></span>
                <span style="font-size: 12px; color: #fff;">${param.seriesName}</span>
              </div>
              <div style="font-size: 14px; font-weight: 600; color: #fff;">${param.value.toFixed(2)}</div>
            </div>
          `;
        });
        return html;
      },
    },
    grid: {
      left: "3%",
      right: "4%",
      bottom: "8%",
      top: "8%",
      containLabel: true,
    },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: data.timestamps,
      axisLine: {
        lineStyle: { color: "rgba(255, 255, 255, 0.08)" },
      },
      axisLabel: {
        color: "rgba(255, 255, 255, 0.4)",
        fontSize: 10,
        interval: "auto",
        showMaxLabel: true,
        showMinLabel: true,
      },
      axisTick: { show: false },
      splitLine: { show: false },
    },
    yAxis: {
      type: "value",
      scale: true,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: "rgba(255, 255, 255, 0.4)",
        fontSize: 10,
        formatter: (value: number) => value.toFixed(2),
      },
      splitLine: {
        lineStyle: {
          color: "rgba(255, 255, 255, 0.04)",
          type: "dashed",
        },
      },
    },
    series: [
      {
        name: props.homeTeamName || "主队",
        type: "line",
        smooth: true,
        symbol: "circle",
        symbolSize: 0,
        showSymbol: false,
        emphasis: {
          focus: "series",
          itemStyle: { borderWidth: 2 },
        },
        data: data.homeOdds,
        lineStyle: { color: "#22C55E", width: 2.5 },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: "rgba(34, 197, 94, 0.25)" },
            { offset: 1, color: "rgba(34, 197, 94, 0)" },
          ]),
        },
      },
      {
        name: props.awayTeamName || "客队",
        type: "line",
        smooth: true,
        symbol: "circle",
        symbolSize: 0,
        showSymbol: false,
        emphasis: {
          focus: "series",
          itemStyle: { borderWidth: 2 },
        },
        data: data.awayOdds,
        lineStyle: { color: "#EF4444", width: 2.5 },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: "rgba(239, 68, 68, 0.25)" },
            { offset: 1, color: "rgba(239, 68, 68, 0)" },
          ]),
        },
      },
    ],
  };

  chartInstance.setOption(option);
}

// 响应式调整
function handleResize() {
  chartInstance?.resize();
}

// 监听时间范围变化
watch(selectedRange, () => {
  updateChart();
});

onMounted(() => {
  initChart();

  // 如果没有 marketId，使用初始 props 初始化数据点
  if (!props.marketId && (props.homeOdds > 0 || props.awayOdds > 0)) {
    updateChartWithLiveOdds(props.homeOdds, props.awayOdds);
  }

  window.addEventListener("resize", handleResize);
});

// 监听 WebSocket 历史数据加载
watch(
  oddsHistory,
  (history) => {
    if (history && history.length > 0) {
      // 清空当前数据
      chartData.value = { timestamps: [], homeOdds: [], awayOdds: [] };

      // 加载历史数据
      history.forEach((tick) => {
        const date = new Date(tick.ts);
        const timeStr = date.toLocaleTimeString("zh-CN", {
          hour: "2-digit",
          minute: "2-digit",
        });
        chartData.value.timestamps.push(timeStr);
        chartData.value.homeOdds.push(tick.home);
        chartData.value.awayOdds.push(tick.away);
      });

      updateChart();
    }
  },
  { deep: true },
);

onUnmounted(() => {
  window.removeEventListener("resize", handleResize);
  chartInstance?.dispose();
});

// 监听队名变化更新图例
watch([() => props.homeTeamName, () => props.awayTeamName], () => {
  if (chartInstance) {
    chartInstance.setOption({
      series: [
        { name: props.homeTeamName || "主队" },
        { name: props.awayTeamName || "客队" },
      ],
    });
  }
});
</script>

<style scoped>
.chart-container {
  background: var(--bg-card);
  border: 1px solid var(--border-light);
  border-radius: var(--radius-lg);
  padding: 1.25rem;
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

/* ===== 图表区域 ===== */
.chart {
  width: 100%;
  height: 280px;
}

/* ===== 响应式设计 ===== */
@media (max-width: 600px) {
  .chart-container {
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

  .chart {
    height: 220px;
  }

  .team-name {
    font-size: 0.75rem;
  }
}
</style>
