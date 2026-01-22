<template>
  <div class="odds-analysis-panel">
    <h3 class="panel-title">
      {{ t('common.oddsAnalysis') }}
      <span class="mock-badge">{{ t('common.mockData') }}</span>
    </h3>

    <!-- 隐含概率 & 返还率 -->
    <div class="analysis-grid">
      <div class="analysis-card">
        <div class="card-header">{{ t('common.impliedProbability') }}</div>
        <div class="probability-row">
          <span class="team-name">{{ homeTeam }}</span>
          <span class="probability-value">{{ homeProbability }}%</span>
        </div>
        <div class="probability-row">
          <span class="team-name">{{ awayTeam }}</span>
          <span class="probability-value">{{ awayProbability }}%</span>
        </div>
      </div>

      <div class="analysis-card">
        <div class="card-header">{{ t('common.bookmakerMargin') }}</div>
        <div class="margin-display">
          <span class="margin-value">{{ payoutRate }}%</span>
          <span class="margin-label">{{ t('common.payoutRate') }}</span>
        </div>
        <div class="margin-bar">
          <div class="margin-fill" :style="{ width: payoutRate + '%' }"></div>
        </div>
      </div>
    </div>

    <!-- 多源赔率对比 -->
    <div class="multi-source-section">
      <div class="section-header">{{ t('common.multiSourceOdds') }}</div>
      <div class="odds-sources">
        <div v-for="source in mockOddsSources" :key="source.name" class="source-row">
          <span class="source-name">{{ source.name }}</span>
          <span class="source-odds home">{{ source.homeOdds.toFixed(2) }}</span>
          <span class="source-odds away">{{ source.awayOdds.toFixed(2) }}</span>
          <span class="source-time">{{ source.updatedAt }}</span>
        </div>
      </div>
    </div>

    <!-- Polymarket 预测 (Mock) -->
    <div class="polymarket-section" v-if="polymarketData.length > 0">
      <div class="section-header">
        Polymarket {{ t('common.prediction') }}
        <span class="poly-badge">Beta</span>
      </div>
      <div class="odds-sources poly-bg">
        <div v-for="(market, idx) in polymarketData" :key="idx" class="source-row poly-row">
          <div class="poly-info">
            <span class="poly-title">{{ market.title }}</span>
            <span class="poly-question">{{ market.question }}</span>
          </div>
          <div class="poly-prices">
            <div class="poly-outcome" v-for="(outcome, oid) in market.outcomes" :key="oid">
              <span class="outcome-name">{{ outcome.name }}</span>
              <span class="outcome-prob">{{ (outcome.prob * 100).toFixed(0) }}%</span>
              <span class="outcome-odds">({{ outcome.odds.toFixed(2) }})</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 开盘/现盘对比 -->
    <div class="opening-comparison">
      <div class="section-header">{{ t('common.openingOdds') }} vs {{ t('common.currentOdds') }}</div>
      <div class="comparison-grid">
        <div class="comparison-item">
          <span class="team-label">{{ homeTeam }}</span>
          <div class="odds-compare">
            <span class="opening">{{ mockOpeningOdds.home.toFixed(2) }}</span>
            <span class="arrow">→</span>
            <span class="current">{{ homeOdds.toFixed(2) }}</span>
            <span class="change" :class="oddsChangeClass(mockOpeningOdds.home, homeOdds)">
              {{ formatOddsChange(mockOpeningOdds.home, homeOdds) }}
            </span>
          </div>
        </div>
        <div class="comparison-item">
          <span class="team-label">{{ awayTeam }}</span>
          <div class="odds-compare">
            <span class="opening">{{ mockOpeningOdds.away.toFixed(2) }}</span>
            <span class="arrow">→</span>
            <span class="current">{{ awayOdds.toFixed(2) }}</span>
            <span class="change" :class="oddsChangeClass(mockOpeningOdds.away, awayOdds)">
              {{ formatOddsChange(mockOpeningOdds.away, awayOdds) }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- 凯利公式计算器 -->
    <div class="kelly-calculator">
      <div class="section-header">{{ t('common.kellyCalculator') }}</div>
      <div class="kelly-form">
        <label class="kelly-label">{{ t('common.yourProbability') }}</label>
        <div class="kelly-input-row">
          <input 
            v-model.number="userProbability" 
            type="number" 
            min="1" 
            max="99" 
            class="kelly-input"
            placeholder="e.g. 55"
          />
          <span class="percent-sign">%</span>
        </div>
        <div v-if="kellyResult" class="kelly-results">
          <div class="kelly-row">
            <span>{{ t('common.recommendedBet') }}:</span>
            <strong>{{ kellyResult.betPercent }}%</strong>
          </div>
          <div class="kelly-row">
            <span>{{ t('common.expectedValue') }}:</span>
            <strong :class="kellyResult.evValue >= 0 ? 'positive' : 'negative'">
              {{ kellyResult.evValue >= 0 ? '+' : '' }}{{ kellyResult.ev }}%
            </strong>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { getPolymarketEvents, probToOdds } from '../../api/polymarket';

const { t } = useI18n();

// Props
const props = defineProps<{
  homeOdds: number;
  awayOdds: number;
  homeTeam: string;
  awayTeam: string;
}>();

// 用户输入的估计概率
const userProbability = ref<number>(55);

// 隐含概率计算
const homeProbability = computed(() => {
  return ((1 / props.homeOdds) * 100).toFixed(1);
});

const awayProbability = computed(() => {
  return ((1 / props.awayOdds) * 100).toFixed(1);
});

// 返还率计算
const payoutRate = computed(() => {
  const totalProb = (1 / props.homeOdds) + (1 / props.awayOdds);
  return ((1 / totalProb) * 100).toFixed(1);
});

// Mock 多源赔率数据
const mockOddsSources = computed(() => [
  {
    name: 'bet365',
    homeOdds: props.homeOdds * (0.97 + Math.random() * 0.06),
    awayOdds: props.awayOdds * (0.97 + Math.random() * 0.06),
    updatedAt: '2m ago'
  },
  {
    name: 'William Hill',
    homeOdds: props.homeOdds * (0.96 + Math.random() * 0.08),
    awayOdds: props.awayOdds * (0.96 + Math.random() * 0.08),
    updatedAt: '5m ago'
  },
  {
    name: 'Pinnacle',
    homeOdds: props.homeOdds * (0.98 + Math.random() * 0.04),
    awayOdds: props.awayOdds * (0.98 + Math.random() * 0.04),
    updatedAt: '1m ago'
  }
]);

// Mock 开盘赔率
const mockOpeningOdds = computed(() => ({
  home: props.homeOdds * (0.85 + Math.random() * 0.3),
  away: props.awayOdds * (0.85 + Math.random() * 0.3)
}));

// 赔率变化格式化
const formatOddsChange = (opening: number, current: number) => {
  const change = ((current - opening) / opening) * 100;
  if (change > 0) return `↑${change.toFixed(1)}%`;
  if (change < 0) return `↓${Math.abs(change).toFixed(1)}%`;
  return '0%';
};

const oddsChangeClass = (opening: number, current: number) => {
  if (current > opening) return 'up';
  if (current < opening) return 'down';
  return '';
};

// 凯利公式计算
const kellyResult = computed(() => {
  if (!userProbability.value || userProbability.value <= 0 || userProbability.value >= 100) {
    return null;
  }
  
  const p = userProbability.value / 100;
  const odds = props.homeOdds;
  const q = 1 - p;
  
  // Kelly = (bp - q) / b, where b = odds - 1
  const b = odds - 1;
  const kelly = (b * p - q) / b;
  
  // Expected Value = p * (odds - 1) - q
  const ev = p * (odds - 1) - q;
  
  return {
    betPercent: Math.max(0, (kelly * 100)).toFixed(1),
    evValue: ev * 100,
    ev: (ev * 100).toFixed(1)
  };
});

// Polymarket Integration
const polymarketData = ref<Array<{
  title: string;
  question: string;
  outcomes: Array<{ name: string; prob: number; odds: number }>;
}>>([]);

onMounted(async () => {
  // Load Polymarket data - use 'nba' tag for NBA games
  const events = await getPolymarketEvents('nba', 5);
  
  if (events && events.length > 0) {
    // Process all returned events
    const allMarkets: typeof polymarketData.value = [];
    
    for (const event of events) {
      if (event.markets && event.markets.length > 0) {
        for (const m of event.markets) {
          allMarkets.push({
            title: event.title,
            question: m.question,
            outcomes: m.outcomes.map((name, i) => {
              const prob = parseFloat(m.outcomePrices[i] || '0');
              return {
                name,
                prob,
                odds: probToOdds(prob)
              };
            })
          });
        }
      }
    }
    
    polymarketData.value = allMarkets.slice(0, 5); // Limit to 5 markets
  }
});
</script>

<style scoped>
.odds-analysis-panel {
  background: var(--bg-card);
  border-radius: var(--radius-lg);
  padding: 1.5rem;
  border: 1px solid var(--border-light);
}

.panel-title {
  font-size: 1.1rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 1.25rem 0;
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.mock-badge {
  font-size: 0.7rem;
  background: rgba(255, 193, 7, 0.2);
  color: #ffc107;
  padding: 0.2rem 0.5rem;
  border-radius: var(--radius-sm);
  font-weight: 500;
}

.analysis-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
  margin-bottom: 1.25rem;
}

.analysis-card {
  background: var(--bg-app);
  border-radius: var(--radius-md);
  padding: 1rem;
}

.card-header {
  font-size: 0.8rem;
  color: var(--text-secondary);
  margin-bottom: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.probability-row {
  display: flex;
  justify-content: space-between;
  padding: 0.4rem 0;
  border-bottom: 1px solid var(--border-light);
}

.probability-row:last-child {
  border-bottom: none;
}

.team-name {
  color: var(--text-secondary);
  font-size: 0.9rem;
}

.probability-value {
  color: var(--color-brand);
  font-weight: 600;
  font-size: 0.95rem;
}

.margin-display {
  text-align: center;
  margin-bottom: 0.5rem;
}

.margin-value {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--color-brand);
}

.margin-label {
  display: block;
  font-size: 0.75rem;
  color: var(--text-tertiary);
  margin-top: 0.25rem;
}

.margin-bar {
  height: 6px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 3px;
  overflow: hidden;
}

.margin-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--color-brand), var(--color-brand-light));
  border-radius: 3px;
  transition: width 0.3s ease;
}

.section-header {
  font-size: 0.85rem;
  color: var(--text-secondary);
  margin-bottom: 0.75rem;
  font-weight: 500;
}

.multi-source-section {
  margin-bottom: 1.25rem;
}

.odds-sources {
  background: var(--bg-app);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.source-row {
  display: grid;
  grid-template-columns: 1fr 60px 60px 70px;
  align-items: center;
  padding: 0.6rem 0.75rem;
  border-bottom: 1px solid var(--border-light);
  font-size: 0.85rem;
}

.source-row:last-child {
  border-bottom: none;
}

.source-name {
  color: var(--text-primary);
  font-weight: 500;
}

.source-odds {
  text-align: center;
  font-weight: 600;
}

.source-odds.home {
  color: #4CAF50;
}

.source-odds.away {
  color: #f44336;
}

.source-time {
  color: var(--text-tertiary);
  font-size: 0.75rem;
  text-align: right;
}

.opening-comparison {
  margin-bottom: 1.25rem;
}

.comparison-grid {
  display: grid;
  gap: 0.75rem;
}

.comparison-item {
  background: var(--bg-app);
  border-radius: var(--radius-md);
  padding: 0.75rem 1rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.team-label {
  color: var(--text-secondary);
  font-size: 0.85rem;
}

.odds-compare {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.opening {
  color: var(--text-tertiary);
  font-size: 0.85rem;
}

.arrow {
  color: var(--text-tertiary);
}

.current {
  color: var(--text-primary);
  font-weight: 600;
}

.change {
  font-size: 0.75rem;
  padding: 0.15rem 0.4rem;
  border-radius: var(--radius-sm);
}

.change.up {
  background: rgba(244, 67, 54, 0.15);
  color: #f44336;
}

.change.down {
  background: rgba(76, 175, 80, 0.15);
  color: #4CAF50;
}

.kelly-calculator {
  background: var(--bg-app);
  border-radius: var(--radius-md);
  padding: 1rem;
}

.kelly-form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.kelly-label {
  font-size: 0.85rem;
  color: var(--text-secondary);
}

.kelly-input-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.kelly-input {
  flex: 1;
  padding: 0.6rem 0.75rem;
  background: var(--bg-card);
  border: 1px solid var(--border-light);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  font-size: 1rem;
  outline: none;
  transition: border-color 0.2s;
}

.kelly-input:focus {
  border-color: var(--color-brand);
}

.percent-sign {
  color: var(--text-secondary);
  font-size: 1rem;
}

.kelly-results {
  background: rgba(221, 150, 86, 0.1);
  border-radius: var(--radius-sm);
  padding: 0.75rem;
  margin-top: 0.5rem;
}

.kelly-row {
  display: flex;
  justify-content: space-between;
  padding: 0.3rem 0;
  font-size: 0.9rem;
  color: var(--text-secondary);
}

.kelly-row strong {
  color: var(--text-primary);
}

.kelly-row .positive {
  color: #4CAF50;
}

.kelly-row .negative {
  color: #f44336;
}

@media (max-width: 600px) {
  .analysis-grid {
    grid-template-columns: 1fr;
  }
  
  .source-row {
    grid-template-columns: 1fr 50px 50px 60px;
    font-size: 0.8rem;
  }
}

.polymarket-section {
  margin-bottom: 1.25rem;
}

.poly-badge {
  font-size: 0.7rem;
  background: rgba(43, 85, 255, 0.2);
  color: #3b82f6;
  padding: 0.1rem 0.4rem;
  border-radius: 4px;
  margin-left: 8px;
}

.poly-bg {
  background: rgba(30, 41, 59, 0.5); /* Darker blue-ish bg */
}

.poly-row {
  display: flex;
  flex-direction: column;
  padding: 0.75rem;
  gap: 0.5rem;
}

.poly-info {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.poly-title {
  font-weight: 500;
  color: var(--text-primary);
  font-size: 0.9rem;
}

.poly-question {
  color: var(--text-tertiary);
  font-size: 0.8rem;
}

.poly-prices {
  display: flex;
  gap: 1rem;
}

.poly-outcome {
  display: flex;
  align-items: center;
  gap: 6px;
  background: rgba(255, 255, 255, 0.05);
  padding: 4px 8px;
  border-radius: 4px;
  font-size: 0.85rem;
}

.outcome-name {
  color: var(--text-secondary);
}

.outcome-prob {
  color: var(--color-brand);
  font-weight: 600;
}

.outcome-odds {
  color: var(--text-tertiary);
  font-size: 0.75rem;
}
</style>
