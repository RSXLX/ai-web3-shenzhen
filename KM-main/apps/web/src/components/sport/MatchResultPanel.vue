<template>
  <div class="match-result-panel">
    <div class="result-header">
      <span class="result-badge">🏆 {{ t('common.matchEnded') || '比赛已结束' }}</span>
    </div>
    
    <!-- 最终比分 -->
    <div class="final-score-display">
      <div class="team-score" :class="{ winner: homeScore > awayScore }">
        <span class="team-name">{{ homeTeamName }}</span>
        <span class="score">{{ homeScore }}</span>
      </div>
      <span class="score-divider">:</span>
      <div class="team-score" :class="{ winner: awayScore > homeScore }">
        <span class="score">{{ awayScore }}</span>
        <span class="team-name">{{ awayTeamName }}</span>
      </div>
    </div>

    <!-- 获胜方 -->
    <div class="winner-display">
      <span v-if="homeScore > awayScore" class="winner-text">
        🎉 {{ homeTeamName }} {{ t('common.wins') || '获胜' }}
      </span>
      <span v-else-if="awayScore > homeScore" class="winner-text">
        🎉 {{ awayTeamName }} {{ t('common.wins') || '获胜' }}
      </span>
      <span v-else class="winner-text">🤝 {{ t('common.draw') || '平局' }}</span>
    </div>

    <!-- 最终赔率 -->
    <div class="final-odds">
      <div class="odds-item" :class="{ 'odds-winner': homeScore > awayScore }">
        <span class="odds-label">{{ homeTeamName }}</span>
        <span class="odds-value">{{ homeOdds.toFixed(2) }}</span>
      </div>
      <div class="odds-item" :class="{ 'odds-winner': awayScore > homeScore }">
        <span class="odds-label">{{ awayTeamName }}</span>
        <span class="odds-value">{{ awayOdds.toFixed(2) }}</span>
      </div>
    </div>

    <!-- 用户订单摘要 -->
    <div v-if="userOrders.length > 0" class="orders-summary">
      <h4>📊 {{ t('common.myBettingResult') || '我的下注结果' }}</h4>
      <div class="summary-stats">
        <div class="stat-item">
          <span class="stat-label">{{ t('common.totalBet') || '总下注' }}</span>
          <span class="stat-value">{{ totalBetAmount.toFixed(2) }} KMARK</span>
        </div>
        <div class="stat-item">
          <span class="stat-label">{{ t('common.winningOrders') || '获胜订单' }}</span>
          <span class="stat-value win">{{ winCount }} {{ t('common.orders') || '笔' }}</span>
        </div>
        <div class="stat-item">
          <span class="stat-label">{{ t('common.claimable') || '可领取' }}</span>
          <span class="stat-value payout">{{ claimableAmount.toFixed(2) }} KMARK</span>
        </div>
      </div>
    </div>

    <!-- 余额显示 -->
    <div class="balance-display" v-if="isLoggedIn">
      <span class="balance-label">💰 {{ t('common.currentBalance') || '当前余额' }}:</span>
      <span class="balance-value">{{ kmarkBalance.toFixed(2) }} KMARK</span>
      <button class="refresh-btn" @click="$emit('refresh-balance')" :disabled="isLoadingBalance">
        {{ isLoadingBalance ? '...' : '↻' }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

interface Order {
  amount: number;
  result: string | null;
  payout: number;
  claimed: boolean;
}

const props = defineProps<{
  homeTeamName: string;
  awayTeamName: string;
  homeScore: number;
  awayScore: number;
  homeOdds: number;
  awayOdds: number;
  userOrders: Order[];
  kmarkBalance: number;
  isLoggedIn: boolean;
  isLoadingBalance: boolean;
}>();

defineEmits<{
  (e: 'refresh-balance'): void;
}>();

// 计算属性
const totalBetAmount = computed(() => 
  props.userOrders.reduce((sum, o) => sum + o.amount, 0)
);

const winCount = computed(() => 
  props.userOrders.filter(o => o.result === 'win').length
);

const claimableAmount = computed(() => 
  props.userOrders
    .filter(o => o.result === 'win' && !o.claimed)
    .reduce((sum, o) => sum + o.payout, 0)
);
</script>

<style scoped>
.match-result-panel {
  background: linear-gradient(145deg, var(--bg-card, #141517), var(--bg-app, #0A0B0C));
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 12px;
  padding: 1.5rem;
}

.result-header {
  text-align: center;
  margin-bottom: 1.5rem;
}

.result-badge {
  display: inline-block;
  padding: 0.5rem 1rem;
  background: linear-gradient(135deg, rgba(34, 197, 94, 0.2), rgba(34, 197, 94, 0.1));
  border: 1px solid rgba(34, 197, 94, 0.3);
  border-radius: 9999px;
  color: #22C55E;
  font-weight: 600;
  font-size: 1rem;
}

.final-score-display {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 1.5rem;
  margin-bottom: 1rem;
}

.team-score {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 1rem;
  border-radius: 10px;
  background: var(--bg-app, #0A0B0C);
  border: 1px solid var(--border-main, #2D2E30);
  min-width: 100px;
  transition: all 0.2s;
}

.team-score.winner {
  border-color: #22C55E;
  box-shadow: 0 0 16px rgba(34, 197, 94, 0.3);
}

.team-score .team-name {
  font-size: 0.9rem;
  color: var(--text-secondary, #9AA0A6);
}

.team-score .score {
  font-size: 2rem;
  font-weight: 700;
  color: var(--text-primary, #FFFFFF);
}

.team-score.winner .score {
  color: #22C55E;
}

.score-divider {
  font-size: 2rem;
  font-weight: 700;
  color: var(--text-tertiary, #5F6368);
}

.winner-display {
  text-align: center;
  margin-bottom: 1.5rem;
}

.winner-text {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--color-brand, #DD9656);
}

.final-odds {
  display: flex;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.odds-item {
  flex: 1;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  background: var(--bg-app, #0A0B0C);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 8px;
}

.odds-item.odds-winner {
  border-color: #22C55E;
  background: rgba(34, 197, 94, 0.1);
}

.odds-label {
  font-size: 0.9rem;
  color: var(--text-secondary, #9AA0A6);
}

.odds-value {
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--text-primary, #FFFFFF);
}

.odds-item.odds-winner .odds-value {
  color: #22C55E;
}

.orders-summary {
  background: var(--bg-app, #0A0B0C);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 10px;
  padding: 1rem;
  margin-bottom: 1rem;
}

.orders-summary h4 {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary, #FFFFFF);
  margin: 0 0 0.75rem;
}

.summary-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.75rem;
}

.stat-item {
  text-align: center;
}

.stat-label {
  display: block;
  font-size: 0.75rem;
  color: var(--text-tertiary, #5F6368);
  margin-bottom: 0.25rem;
}

.stat-value {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary, #FFFFFF);
}

.stat-value.win {
  color: #22C55E;
}

.stat-value.payout {
  color: var(--color-brand, #DD9656);
}

.balance-display {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem;
  background: rgba(16, 185, 129, 0.1);
  border: 1px solid rgba(16, 185, 129, 0.3);
  border-radius: 8px;
}

.balance-label {
  color: var(--text-secondary, #9AA0A6);
  font-size: 0.9rem;
}

.balance-value {
  color: #10B981;
  font-weight: 700;
}

.refresh-btn {
  background: none;
  border: none;
  color: var(--text-secondary, #9AA0A6);
  cursor: pointer;
  font-size: 1rem;
  padding: 0.25rem;
  margin-left: auto;
  transition: color 0.2s;
}

.refresh-btn:hover { color: var(--color-brand, #DD9656); }
.refresh-btn:disabled { opacity: 0.5; cursor: not-allowed; }

@media (max-width: 640px) {
  .final-score-display {
    flex-direction: column;
    gap: 0.5rem;
  }
  
  .summary-stats {
    grid-template-columns: 1fr;
    gap: 0.5rem;
  }
}
</style>
