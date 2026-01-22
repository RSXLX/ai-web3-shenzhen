<template>
  <div class="game-lines-tab">
    <!-- 赔率对比模块 -->
    <div class="odds-comparison">
      <div class="section-header">
        <h3 class="section-title">{{ t('sport.oddsComparison') || '赔率对比' }}</h3>
        <span class="live-badge">
          <span class="dot"></span>
          {{ t('sport.realTimeData') || '实时数据' }}
        </span>
      </div>

      <div class="odds-table">
        <div class="table-header">
          <span class="col-bookmaker">{{ t('sport.bookmaker') || '博彩公司' }}</span>
          <span class="col-home">{{ homeTeamName }}</span>
          <span class="col-away">{{ awayTeamName }}</span>
          <span class="col-updated">{{ t('sport.updated') || '更新时间' }}</span>
        </div>

        <div 
          v-for="bookmaker in bookmakers" 
          :key="bookmaker.name"
          class="table-row"
          :class="{ highlight: bookmaker.isKmarket }"
        >
          <span class="col-bookmaker">
            <span class="bookmaker-name">{{ bookmaker.name }}</span>
            <span v-if="bookmaker.isKmarket" class="best-badge">Best</span>
          </span>
          <span class="col-home odds" :class="getOddsClass(bookmaker.homeOdds, 'home')">
            {{ bookmaker.homeOdds.toFixed(2) }}
          </span>
          <span class="col-away odds" :class="getOddsClass(bookmaker.awayOdds, 'away')">
            {{ bookmaker.awayOdds.toFixed(2) }}
          </span>
          <span class="col-updated">{{ bookmaker.updatedAt }}</span>
        </div>
      </div>
    </div>

    <!-- 社区预测可视化 -->
    <div class="community-prediction">
      <div class="section-header">
        <h3 class="section-title">{{ t('sport.communityPrediction') || 'Polymarket 社区预测' }}</h3>
        <span class="beta-badge">Beta</span>
      </div>

      <div class="prediction-card">
        <p class="prediction-question">{{ homeTeamName }} vs {{ awayTeamName }} Winner?</p>
        
        <div class="prediction-bars">
          <div class="prediction-item">
            <div class="prediction-info">
              <span class="team-name">{{ homeTeamName }}</span>
              <span class="percentage">{{ homePercentage }}%</span>
            </div>
            <div class="progress-bar">
              <div 
                class="progress-fill home" 
                :style="{ width: `${homePercentage}%` }"
              ></div>
            </div>
          </div>
          
          <div class="prediction-item">
            <div class="prediction-info">
              <span class="team-name">{{ awayTeamName }}</span>
              <span class="percentage">{{ awayPercentage }}%</span>
            </div>
            <div class="progress-bar">
              <div 
                class="progress-fill away" 
                :style="{ width: `${awayPercentage}%` }"
              ></div>
            </div>
          </div>
        </div>

        <div class="participants">
          <span class="icon">👥</span>
          <span>{{ formatNumber(participants) }} participants</span>
        </div>
      </div>
    </div>

    <!-- 赔率走势图占位 -->
    <div class="odds-chart-section">
      <slot name="odds-chart"></slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

// Props
const props = defineProps<{
  homeTeamName: string;
  awayTeamName: string;
  homeOdds: number;
  awayOdds: number;
}>();

// 模拟博彩公司数据
const bookmakers = ref([
  { name: 'KMarket', homeOdds: props.homeOdds, awayOdds: props.awayOdds, updatedAt: '刚刚', isKmarket: true },
  { name: 'bet365', homeOdds: 1.82, awayOdds: 2.10, updatedAt: '2分钟前', isKmarket: false },
  { name: 'William Hill', homeOdds: 1.78, awayOdds: 2.15, updatedAt: '5分钟前', isKmarket: false },
  { name: 'Pinnacle', homeOdds: 1.85, awayOdds: 2.05, updatedAt: '1分钟前', isKmarket: false },
]);

// 社区预测数据
const homePercentage = ref(45);
const awayPercentage = computed(() => 100 - homePercentage.value);
const participants = ref(1523);

// 获取赔率样式类
function getOddsClass(odds: number, side: 'home' | 'away') {
  if (side === 'home') {
    return odds === Math.min(...bookmakers.value.map(b => b.homeOdds)) ? 'best' : '';
  } else {
    return odds === Math.min(...bookmakers.value.map(b => b.awayOdds)) ? 'best' : '';
  }
}

// 格式化数字
function formatNumber(num: number): string {
  if (num >= 1000) {
    return `${(num / 1000).toFixed(1)}k`;
  }
  return String(num);
}
</script>

<style scoped>
.game-lines-tab {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

/* 通用 Section 样式 */
.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1rem;
}

.section-title {
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-primary, #FFFFFF);
  margin: 0;
}

.live-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.625rem;
  background: var(--color-success-bg, rgba(34, 197, 94, 0.15));
  border-radius: var(--border-radius-full, 9999px);
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--color-success, #22C55E);
}

.live-badge .dot {
  width: 6px;
  height: 6px;
  background: var(--color-success, #22C55E);
  border-radius: 50%;
  animation: pulse 1.5s infinite;
}

.beta-badge {
  padding: 0.125rem 0.5rem;
  background: rgba(139, 92, 246, 0.15);
  color: #8B5CF6;
  border-radius: var(--border-radius-full, 9999px);
  font-size: 0.625rem;
  font-weight: 600;
  text-transform: uppercase;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}

/* 赔率对比表格 */
.odds-comparison {
  background: var(--bg-card, #141517);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: var(--border-radius-lg, 12px);
  padding: 1.25rem;
}

.odds-table {
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: var(--border-radius, 8px);
  overflow: hidden;
}

.table-header,
.table-row {
  display: grid;
  grid-template-columns: 1.5fr 1fr 1fr 1fr;
  padding: 0.875rem 1rem;
}

.table-header {
  background: var(--bg-tertiary, #1E2023);
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-secondary, #9AA0A6);
}

.table-row {
  border-top: 1px solid var(--border-main, #2D2E30);
  font-size: 0.875rem;
  color: var(--text-primary, #FFFFFF);
  transition: background 0.2s ease;
}

.table-row:hover {
  background: var(--bg-card-hover, #1A1C1E);
}

.table-row.highlight {
  background: rgba(221, 150, 86, 0.08);
  border-left: 3px solid var(--color-brand, #DD9656);
}

.col-bookmaker {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.bookmaker-name {
  font-weight: 500;
}

.best-badge {
  padding: 0.125rem 0.375rem;
  background: var(--color-brand, #DD9656);
  color: #FFFFFF;
  border-radius: 4px;
  font-size: 0.625rem;
  font-weight: 600;
}

.odds {
  font-weight: 600;
}

.odds.best {
  color: var(--color-yes, #22C55E);
}

.col-home {
  color: var(--color-yes, #22C55E);
}

.col-away {
  color: var(--color-no, #EF4444);
}

.col-updated {
  color: var(--text-tertiary, #5F6368);
  font-size: 0.8125rem;
}

/* 社区预测 */
.community-prediction {
  background: var(--bg-card, #141517);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: var(--border-radius-lg, 12px);
  padding: 1.25rem;
}

.prediction-card {
  padding: 1rem;
  background: var(--bg-tertiary, #1E2023);
  border-radius: var(--border-radius, 8px);
}

.prediction-question {
  font-size: 1rem;
  font-weight: 500;
  color: var(--text-primary, #FFFFFF);
  margin: 0 0 1rem 0;
}

.prediction-bars {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.prediction-item {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.prediction-info {
  display: flex;
  justify-content: space-between;
  font-size: 0.875rem;
}

.prediction-info .team-name {
  color: var(--text-primary, #FFFFFF);
  font-weight: 500;
}

.prediction-info .percentage {
  color: var(--text-secondary, #9AA0A6);
  font-weight: 600;
}

.progress-bar {
  height: 8px;
  background: var(--border-main, #2D2E30);
  border-radius: 4px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: 4px;
  transition: width 0.5s ease;
}

.progress-fill.home {
  background: #A855F7; /* 紫色 */
}

.progress-fill.away {
  background: #3B82F6; /* 蓝色 */
}

.participants {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  margin-top: 1rem;
  font-size: 0.8125rem;
  color: var(--text-tertiary, #5F6368);
}

/* 赔率图表区域 */
.odds-chart-section {
  min-height: 300px;
}
</style>
