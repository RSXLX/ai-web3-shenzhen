<template>
  <div class="stats-view">
    <!-- 页面标题 -->
    <div class="page-header">
      <h1>{{ t('stats.statistics') }}</h1>
      <p>{{ t('stats.trackPerformance') }}</p>
    </div>

    <!-- 统计概览 -->
    <div class="stats-overview">
      <div class="stat-card" v-for="(stat, index) in stats" :key="index">
        <div class="stat-card-content">
          <div class="stat-card-value">{{ stat.value }}</div>
          <div class="stat-card-label">{{ stat.label }}</div>
          <div class="stat-card-change" :class="{ positive: stat.positive, negative: !stat.positive }">{{ stat.change }}</div>
        </div>
      </div>
    </div>

    <!-- 时间范围选择 -->
    <div class="time-range-selector">
      <button 
        v-for="range in ['today', 'week', 'month', 'year', 'allTime']" 
        :key="range"
        :class="['time-range-btn', { active: timeRange === range }]"
        @click="timeRange = range"
      >
        {{ t('stats.' + range) }}
      </button>
    </div>

    <!-- 统计图表 -->
    <div class="stats-charts">
      <!-- 收入图表 -->
      <div class="chart-card">
        <div class="chart-header">
          <h2>{{ t('stats.incomeOverview') }}</h2>
          <div class="chart-actions">
            <button class="chart-action-btn">{{ t('stats.chartLine') }}</button>
            <button class="chart-action-btn">{{ t('stats.chartBar') }}</button>
          </div>
        </div>
        <div class="chart-content">
          <div class="chart-placeholder">
            <div class="chart-bars">
              <div class="chart-bar" style="height: 60%"></div>
              <div class="chart-bar" style="height: 45%"></div>
              <div class="chart-bar" style="height: 70%"></div>
              <div class="chart-bar" style="height: 55%"></div>
              <div class="chart-bar" style="height: 80%"></div>
              <div class="chart-bar" style="height: 65%"></div>
              <div class="chart-bar" style="height: 90%"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- 游戏统计 -->
      <div class="chart-card">
        <div class="chart-header">
          <h2>{{ t('stats.gameStatistics') }}</h2>
        </div>
        <div class="chart-content">
          <div class="game-stats-list">
            <div class="game-stat-item">
              <div class="game-stat-info">
                <div class="game-stat-details">
                  <div class="game-stat-name">{{ t('stats.football') }}</div>
                  <div class="game-stat-bets">123 bets</div>
                </div>
              </div>
              <div class="game-stat-percentage">
                <div class="progress-bar">
                  <div class="progress-fill" style="width: 75%"></div>
                </div>
                <span>75%</span>
              </div>
            </div>
            <div class="game-stat-item">
              <div class="game-stat-info">
                <div class="game-stat-details">
                  <div class="game-stat-name">{{ t('stats.basketball') }}</div>
                  <div class="game-stat-bets">89 bets</div>
                </div>
              </div>
              <div class="game-stat-percentage">
                <div class="progress-bar">
                  <div class="progress-fill" style="width: 55%"></div>
                </div>
                <span>55%</span>
              </div>
            </div>
            <div class="game-stat-item">
              <div class="game-stat-info">
                <div class="game-stat-details">
                  <div class="game-stat-name">{{ t('stats.tennis') }}</div>
                  <div class="game-stat-bets">67 bets</div>
                </div>
              </div>
              <div class="game-stat-percentage">
                <div class="progress-bar">
                  <div class="progress-fill" style="width: 42%"></div>
                </div>
                <span>42%</span>
              </div>
            </div>
            <div class="game-stat-item">
              <div class="game-stat-info">
                <div class="game-stat-details">
                  <div class="game-stat-name">{{ t('stats.slots') }}</div>
                  <div class="game-stat-bets">234 bets</div>
                </div>
              </div>
              <div class="game-stat-percentage">
                <div class="progress-bar">
                  <div class="progress-fill" style="width: 88%"></div>
                </div>
                <span>88%</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 最近投注历史 -->
    <div class="bets-history">
      <h2 class="section-title">{{ t('stats.recentBets') }}</h2>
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
          <div class="bets-table-row" v-for="bet in betHistory" :key="bet.id">
            <div class="bets-table-column">{{ bet.event }}</div>
            <div class="bets-table-column">{{ bet.type }}</div>
            <div class="bets-table-column">{{ bet.stake }}</div>
            <div class="bets-table-column">{{ bet.odds }}</div>
            <div class="bets-table-column" :class="{ 'result-win': bet.result === t('stats.win'), 'result-loss': bet.result === t('stats.loss') }">{{ bet.result }}</div>
            <div class="bets-table-column" :class="{ 'profit-positive': bet.profit.startsWith('+'), 'profit-negative': bet.profit.startsWith('-') }">{{ bet.profit }}</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';

// 国际化
const { t } = useI18n();

// 模拟数据
const stats = [
  { label: t('stats.totalWinnings'), value: '€12,345', change: '+12.5%', positive: true },
  { label: t('stats.totalBets'), value: '1,234', change: '+8.3%', positive: true },
  { label: t('stats.wins'), value: '456', change: '-2.1%', positive: false },
  { label: t('stats.winRate'), value: '37.0%', change: '+1.2%', positive: true }
];

const timeRange = ref('week');

const betHistory = [
  { id: 1, event: 'Liverpool vs Manchester United', type: t('stats.matchWinner'), stake: '€100', odds: '1.85', result: t('stats.win'), profit: '+€85' },
  { id: 2, event: 'Real Madrid vs Barcelona', type: t('stats.overGoals'), stake: '€50', odds: '1.90', result: t('stats.loss'), profit: '-€50' },
  { id: 3, event: 'Golden State Warriors vs Lakers', type: t('stats.handicap'), stake: '€75', odds: '1.75', result: t('stats.win'), profit: '+€56.25' },
  { id: 4, event: 'Mega Fortune Slot', type: t('stats.slots'), stake: '€20', odds: 'N/A', result: t('stats.win'), profit: '+€150' }
];
</script>

<style scoped>
.stats-view {
  display: flex;
  flex-direction: column;
  gap: 2rem;
}

/* 页面标题 */
.page-header {
  text-align: center;
  margin-bottom: 1rem;
}

.page-header h1 {
  font-size: 2.5rem;
  margin-bottom: 0.5rem;
  color: #e2e8f0;
}

.page-header p {
  font-size: 1.1rem;
  color: #94a3b8;
}

/* 统计概览 */
.stats-overview {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 1rem;
}

.stat-card {
  background-color: #000000;
  border: 1px solid #334155;
  border-radius: 0.5rem;
  padding: 1.5rem;
  display: flex;
  align-items: center;
  gap: 1rem;
  transition: all 0.2s ease;
}

.stat-card:hover {
  border-color: #334155;
  transform: none;
  box-shadow: none;
}

.stat-card:hover .stat-value {
  text-decoration: underline solid 2px;
  text-underline-offset: 4px;
}

.stat-card-icon {
  font-size: 2rem;
  width: 50px;
  height: 50px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #000000;
  border-radius: 0.5rem;
}

.stat-card-content {
  flex: 1;
}

.stat-card-value {
  font-size: 1.5rem;
  font-weight: 700;
  margin-bottom: 0.25rem;
  color: #e2e8f0;
}

.stat-card-label {
  font-size: 0.9rem;
  color: #94a3b8;
  margin-bottom: 0.25rem;
}

.stat-card-change {
  font-size: 0.8rem;
  font-weight: 600;
}

.stat-card-change.positive {
  color: #10b981;
}

.stat-card-change.negative {
  color: #ef4444;
}

/* 时间范围选择 */
.time-range-selector {
  display: flex;
  gap: 0.5rem;
  justify-content: center;
  margin-bottom: 1rem;
}

.time-range-btn {
  background-color: #000000;
  border: 1px solid #334155;
  color: #94a3b8;
  padding: 0.5rem 1rem;
  border-radius: 9999px;
  font-size: 0.9rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}
 
.time-range-btn:hover {
  border-color: #334155;
  text-decoration: underline solid 2px;
  text-underline-offset: 4px;
  color: #e2e8f0;
}

.time-range-btn.active {
  background-color: transparent;
  border-color: #334155;
  color: #e2e8f0;
  text-decoration: underline solid 2px;
  text-underline-offset: 4px;
}

/* 统计图表 */
.stats-charts {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(400px, 1fr));
  gap: 1.5rem;
}

.chart-card {
  background-color: #000000;
  border: 1px solid #334155;
  border-radius: 0.5rem;
  overflow: hidden;
}

.chart-header {
  padding: 1rem;
  border-bottom: 1px solid #334155;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.chart-header h2 {
  font-size: 1.1rem;
  font-weight: 600;
  color: #e2e8f0;
}

.chart-actions {
  display: flex;
  gap: 0.5rem;
}

.chart-action-btn {
  background-color: #000000;
  border: none;
  color: #94a3b8;
  padding: 0.5rem;
  border-radius: 0.25rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.chart-action-btn:hover {
  text-decoration: underline solid 2px;
  text-underline-offset: 4px;
  background-color: transparent;
  color: white;
}

.chart-content {
  padding: 1.5rem;
}

.chart-placeholder {
  height: 200px;
  display: flex;
  align-items: flex-end;
  justify-content: space-around;
  background-color: #000000;
  border-radius: 0.5rem;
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
  background-color: #3b82f6;
  border-radius: 0.25rem 0.25rem 0 0;
  transition: all 0.3s ease;
}

.chart-bar:hover {
  text-decoration: underline;
  text-underline-offset: 2px;
}

/* 游戏统计 */
.game-stats-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.game-stat-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}

.game-stat-info {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.game-stat-icon {
  font-size: 1.5rem;
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #000000;
  border-radius: 0.5rem;
}

.game-stat-details {
  display: flex;
  flex-direction: column;
}

.game-stat-name {
  font-size: 1rem;
  font-weight: 600;
  color: #e2e8f0;
}

.game-stat-bets {
  font-size: 0.8rem;
  color: #94a3b8;
}

.game-stat-percentage {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex: 1;
}

.progress-bar {
  flex: 1;
  height: 8px;
  background-color: #000000;
  border-radius: 9999px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background-color: #3b82f6;
  border-radius: 9999px;
  transition: width 0.3s ease;
}

/* 投注历史 */
.bets-history {
  margin-top: 1rem;
}

.section-title {
  font-size: 1.5rem;
  font-weight: 600;
  margin-bottom: 1rem;
  color: #e2e8f0;
}

.bets-table {
  background-color: #000000;
  border: 1px solid #334155;
  border-radius: 0.5rem;
  overflow: hidden;
}

.bets-table-header {
  display: grid;
  grid-template-columns: 3fr 1fr 1fr 1fr 1fr 1fr;
  gap: 1rem;
  padding: 1rem;
  background-color: #000000;
  border-bottom: 1px solid #334155;
  font-size: 0.9rem;
  font-weight: 600;
  color: #94a3b8;
}

.bets-table-row {
  display: grid;
  grid-template-columns: 3fr 1fr 1fr 1fr 1fr 1fr;
  gap: 1rem;
  padding: 1rem;
  border-bottom: 1px solid #334155;
  transition: all 0.2s ease;
}

.bets-table-row:hover {
  text-decoration: underline solid 2px;
  text-underline-offset: 4px;
  background-color: transparent;
  color: white;
}

.bets-table-row:last-child {
  border-bottom: none;
}

.bets-table-column {
  font-size: 0.9rem;
  color: #e2e8f0;
}

.result-win {
  color: #10b981;
  font-weight: 600;
}

.result-loss {
  color: #ef4444;
  font-weight: 600;
}

.profit-positive {
  color: #10b981;
  font-weight: 600;
}

.profit-negative {
  color: #ef4444;
  font-weight: 600;
}
</style>