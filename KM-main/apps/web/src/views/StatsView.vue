<template>
  <div class="stats-view">
    <!-- Page Header -->
    <div class="page-header">
      <h1>{{ t('stats.statistics') }}</h1>
      <p>{{ t('stats.trackPerformance') }}</p>
    </div>

    <!-- Not Logged In -->
    <div v-if="!userStore.isLoggedIn" class="login-prompt">
      <div class="login-icon">🔒</div>
      <p>{{ t('wallet.connect') }}</p>
    </div>

    <!-- Logged In Content -->
    <template v-else>
      <!-- Time Range Selector -->
      <TimeRangeSelector v-model="selectedRange" />

      <!-- Loading State -->
      <div v-if="loading" class="loading-state">
        <div class="loading-spinner"></div>
        <p>{{ t('common.loading') }}</p>
      </div>

      <!-- Error State -->
      <div v-else-if="error" class="error-state">
        <div class="error-icon">⚠️</div>
        <p>{{ error }}</p>
        <button class="retry-btn" @click="loadStats">Retry</button>
      </div>

      <!-- Stats Content -->
      <template v-else>
        <!-- Stats Overview -->
        <div class="stats-overview">
          <StatsCard
            icon="💰"
            :label="t('order.totalPnL')"
            :value="formattedStats.totalPnL"
            :variant="pnlVariant"
          />
          <StatsCard
            icon="🏆"
            :label="t('stats.winRate')"
            :value="formattedStats.winRate"
          />
          <StatsCard
            icon="📊"
            :label="t('order.totalVolume')"
            :value="formattedStats.totalVolume"
          />
          <StatsCard
            icon="💳"
            :label="t('order.totalFees')"
            :value="formattedStats.totalFees"
          />
          <StatsCard
            icon="✅"
            :label="t('order.profitTrades')"
            :value="formattedStats.wonPositions"
            variant="profit"
          />
          <StatsCard
            icon="❌"
            :label="t('order.lossTrades')"
            :value="formattedStats.lostPositions"
            variant="loss"
          />
        </div>

        <!-- Charts Section -->
        <div class="stats-charts">
          <!-- Income Overview Chart -->
          <div class="chart-card">
            <div class="chart-header">
              <h2>{{ t('stats.incomeOverview') }}</h2>
              <div class="chart-actions">
                <button class="chart-action-btn active">Line</button>
                <button class="chart-action-btn">Bar</button>
              </div>
            </div>
            <div class="chart-content">
              <div class="chart-placeholder">
                <div class="chart-bars">
                  <div
                    v-for="(height, index) in chartHeights"
                    :key="index"
                    class="chart-bar"
                    :style="{ height: `${height}%` }"
                  ></div>
                </div>
              </div>
            </div>
          </div>

          <!-- Game Statistics -->
          <div class="chart-card">
            <div class="chart-header">
              <h2>{{ t('stats.gameStatistics') }}</h2>
            </div>
            <div class="chart-content">
              <div class="game-stats-list">
                <GameStatsItem
                  v-for="game in gameStats"
                  :key="game.name"
                  :icon="game.icon"
                  :name="game.name"
                  :bets-count="game.betsCount"
                  :percentage="game.percentage"
                />
              </div>
            </div>
          </div>
        </div>

        <!-- Recent Bets History -->
        <div class="bets-history">
          <h3 class="section-title">{{ t('stats.recentBets') }}</h3>
          <div class="bets-table">
            <div class="bets-table-header">
              <div class="bets-table-column">{{ t('stats.event') }}</div>
              <div class="bets-table-column">{{ t('stats.betType') }}</div>
              <div class="bets-table-column">{{ t('stats.stake') }}</div>
              <div class="bets-table-column">{{ t('stats.odds') }}</div>
              <div class="bets-table-column">{{ t('stats.result') }}</div>
              <div class="bets-table-column">{{ t('stats.profit') }}</div>
            </div>
            <div class="bets-table-body">
              <div
                v-for="bet in betHistory"
                :key="bet.id"
                class="bets-table-row"
              >
                <div class="bets-table-column">{{ bet.event }}</div>
                <div class="bets-table-column">{{ bet.type }}</div>
                <div class="bets-table-column">{{ bet.stake }}</div>
                <div class="bets-table-column">{{ bet.odds }}</div>
                <div
                  class="bets-table-column"
                  :class="{ 'result-win': bet.result === 'win', 'result-loss': bet.result === 'loss' }"
                >
                  {{ bet.result === 'win' ? t('stats.win') : t('stats.loss') }}
                </div>
                <div
                  class="bets-table-column"
                  :class="{ 'profit-positive': bet.profit > 0, 'profit-negative': bet.profit < 0 }"
                >
                  {{ bet.profit > 0 ? '+' : '' }}${{ bet.profit.toFixed(2) }}
                </div>
              </div>
              <div v-if="betHistory.length === 0" class="no-bets">
                No betting records
              </div>
            </div>
          </div>
        </div>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useUserStore } from '@/stores/user';
import { getStats, type UserStats } from '@/api/user';
import StatsCard from '@/components/stats/StatsCard.vue';
import TimeRangeSelector from '@/components/stats/TimeRangeSelector.vue';
import GameStatsItem from '@/components/stats/GameStatsItem.vue';

const { t } = useI18n();
const userStore = useUserStore();

// State
const stats = ref<UserStats | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);
const selectedRange = ref<string>('allTime');

// Mock chart data (heights in percentage)
const chartHeights = [40, 65, 55, 80, 45, 90, 70, 60, 75, 50, 85, 65];

// Mock game stats (no backend API yet)
const gameStats = computed(() => [
  { icon: '⚽', name: t('stats.football'), betsCount: 123, percentage: 75 },
  { icon: '🏀', name: t('stats.basketball'), betsCount: 89, percentage: 55 },
  { icon: '🎾', name: t('stats.tennis'), betsCount: 56, percentage: 42 },
  { icon: '🎰', name: t('stats.slots'), betsCount: 234, percentage: 88 },
]);

// Mock bet history
const betHistory = ref([
  { id: 1, event: 'Lakers vs Warriors', type: 'Match Winner', stake: '$50', odds: '1.85', result: 'win', profit: 42.5 },
  { id: 2, event: 'Man City vs Liverpool', type: 'Over 2.5 Goals', stake: '$30', odds: '1.95', result: 'win', profit: 28.5 },
  { id: 3, event: 'Nadal vs Djokovic', type: 'Handicap', stake: '$25', odds: '2.10', result: 'loss', profit: -25 },
]);

// Format utilities
const formatCurrency = (value: number) =>
  `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatPercent = (value: number) =>
  `${(value * 100).toFixed(1)}%`;

// Formatted stats computed
const formattedStats = computed(() => {
  if (!stats.value) {
    return {
      totalPnL: '$0.00',
      totalVolume: '$0.00',
      winRate: '0.0%',
      totalFees: '$0.00',
      wonPositions: '0',
      lostPositions: '0',
    };
  }
  return {
    totalPnL: formatCurrency(stats.value.total_pnl),
    totalVolume: formatCurrency(stats.value.total_volume),
    winRate: formatPercent(stats.value.win_rate),
    totalFees: formatCurrency(stats.value.total_fees_paid),
    wonPositions: stats.value.won_positions.toString(),
    lostPositions: stats.value.lost_positions.toString(),
  };
});

const pnlVariant = computed<'profit' | 'loss' | 'neutral'>(() => {
  if (!stats.value) return 'neutral';
  return stats.value.total_pnl >= 0 ? 'profit' : 'loss';
});

// Load stats from API
const loadStats = async () => {
  if (!userStore.walletAddress || !userStore.isLoggedIn) return;

  loading.value = true;
  error.value = null;

  try {
    stats.value = await getStats(userStore.walletAddress, userStore.token);
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load stats';
  } finally {
    loading.value = false;
  }
};

// Watch login state
watch(
  () => userStore.isLoggedIn,
  (isLoggedIn) => {
    if (isLoggedIn) {
      loadStats();
    }
  }
);

onMounted(() => {
  if (userStore.isLoggedIn) {
    loadStats();
  }
});
</script>

<style scoped>
.stats-view {
  max-width: 1200px;
  margin: 0 auto;
  padding: 2rem;
}

/* Page Header */
.page-header {
  text-align: center;
  margin-bottom: 2rem;
}

.page-header h1 {
  font-size: 2rem;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 0.5rem;
}

.page-header p {
  font-size: 1rem;
  color: var(--text-secondary);
}

/* Login Prompt */
.login-prompt {
  text-align: center;
  padding: 4rem 2rem;
  background: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: var(--border-radius-lg, 12px);
}

.login-icon {
  font-size: 3rem;
  margin-bottom: 1rem;
}

.login-prompt p {
  color: var(--text-secondary);
  font-size: 1.1rem;
}

/* Loading State */
.loading-state {
  text-align: center;
  padding: 4rem 2rem;
}

.loading-spinner {
  width: 40px;
  height: 40px;
  border: 3px solid var(--border-main);
  border-top-color: var(--color-brand);
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin: 0 auto 1rem;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.loading-state p {
  color: var(--text-secondary);
}

/* Error State */
.error-state {
  text-align: center;
  padding: 4rem 2rem;
  background: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: var(--border-radius-lg, 12px);
}

.error-icon {
  font-size: 3rem;
  margin-bottom: 1rem;
}

.error-state p {
  color: var(--color-negative);
  margin-bottom: 1rem;
}

.retry-btn {
  background: var(--color-brand);
  color: var(--text-inverse, #ffffff);
  border: none;
  padding: 0.75rem 1.5rem;
  border-radius: var(--border-radius, 8px);
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.retry-btn:hover {
  opacity: 0.9;
}

/* Stats Overview */
.stats-overview {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 1rem;
  margin-bottom: 2rem;
}

/* Stats Charts */
.stats-charts {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(400px, 1fr));
  gap: 1.5rem;
  margin-bottom: 2rem;
}

.chart-card {
  background: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: var(--border-radius-lg, 12px);
  overflow: hidden;
}

.chart-header {
  padding: 1rem 1.25rem;
  border-bottom: 1px solid var(--border-main);
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.chart-header h2 {
  font-size: 1.1rem;
  font-weight: 600;
  color: var(--text-primary);
}

.chart-actions {
  display: flex;
  gap: 0.5rem;
}

.chart-action-btn {
  background: transparent;
  border: none;
  color: var(--text-secondary);
  padding: 0.375rem 0.75rem;
  border-radius: var(--border-radius-sm, 4px);
  font-size: 0.875rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.chart-action-btn:hover {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.chart-action-btn.active {
  background: var(--bg-tertiary);
  color: var(--text-primary);
  font-weight: 600;
}

.chart-content {
  padding: 1.25rem;
}

.chart-placeholder {
  height: 200px;
  display: flex;
  align-items: flex-end;
  background: var(--bg-tertiary);
  border-radius: var(--border-radius, 8px);
  padding: 1rem;
}

.chart-bars {
  display: flex;
  align-items: flex-end;
  justify-content: space-around;
  width: 100%;
  height: 100%;
  gap: 0.5rem;
}

.chart-bar {
  flex: 1;
  background: var(--chart-color-1, #3b82f6);
  border-radius: 4px 4px 0 0;
  transition: all 0.3s ease;
}

.chart-bar:hover {
  opacity: 0.8;
}

/* Game Stats List */
.game-stats-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

/* Bets History */
.bets-history {
  margin-top: 1.5rem;
}

.section-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 1rem;
}

.bets-table {
  background: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: var(--border-radius-lg, 12px);
  overflow: hidden;
}

.bets-table-header {
  display: grid;
  grid-template-columns: 3fr 1fr 1fr 1fr 1fr 1fr;
  gap: 1rem;
  padding: 1rem 1.25rem;
  background: var(--bg-tertiary);
  border-bottom: 1px solid var(--border-main);
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.bets-table-row {
  display: grid;
  grid-template-columns: 3fr 1fr 1fr 1fr 1fr 1fr;
  gap: 1rem;
  padding: 1rem 1.25rem;
  border-bottom: 1px solid var(--border-main);
  transition: all 0.2s ease;
}

.bets-table-row:last-child {
  border-bottom: none;
}

.bets-table-row:hover {
  background: var(--bg-card-hover);
}

.bets-table-column {
  font-size: 0.9rem;
  color: var(--text-primary);
}

.result-win {
  color: var(--color-positive);
  font-weight: 600;
}

.result-loss {
  color: var(--color-negative);
  font-weight: 600;
}

.profit-positive {
  color: var(--color-positive);
  font-weight: 600;
}

.profit-negative {
  color: var(--color-negative);
  font-weight: 600;
}

.no-bets {
  padding: 2rem;
  text-align: center;
  color: var(--text-secondary);
}

/* Responsive */
@media (max-width: 768px) {
  .stats-view {
    padding: 1rem;
  }

  .stats-charts {
    grid-template-columns: 1fr;
  }

  .bets-table-header,
  .bets-table-row {
    grid-template-columns: 2fr 1fr 1fr 1fr;
  }

  .bets-table-header .bets-table-column:nth-child(2),
  .bets-table-row .bets-table-column:nth-child(2),
  .bets-table-header .bets-table-column:nth-child(4),
  .bets-table-row .bets-table-column:nth-child(4) {
    display: none;
  }
}
</style>
