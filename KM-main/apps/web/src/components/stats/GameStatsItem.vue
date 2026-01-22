<template>
  <div class="game-stat-item">
    <div class="game-stat-info">
      <div class="game-stat-icon">{{ icon }}</div>
      <div class="game-stat-details">
        <div class="game-stat-name">{{ name }}</div>
        <div class="game-stat-bets">{{ betsCount }} {{ t('stats.totalBets').toLowerCase() }}</div>
      </div>
    </div>
    <div class="game-stat-percentage">
      <div class="progress-bar">
        <div class="progress-fill" :style="{ width: `${percentage}%` }"></div>
      </div>
      <span class="percentage-text">{{ percentage }}%</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';

interface Props {
  icon: string;
  name: string;
  betsCount: number;
  percentage: number;
}

const { t } = useI18n();

defineProps<Props>();
</script>

<style scoped>
.game-stat-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding: 0.75rem 0;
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
  background: var(--bg-tertiary);
  border-radius: var(--border-radius, 8px);
}

.game-stat-details {
  display: flex;
  flex-direction: column;
}

.game-stat-name {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
}

.game-stat-bets {
  font-size: 0.8rem;
  color: var(--text-secondary);
}

.game-stat-percentage {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex: 1;
  max-width: 200px;
}

.progress-bar {
  flex: 1;
  height: 8px;
  background: var(--bg-tertiary);
  border-radius: var(--border-radius-full, 9999px);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--chart-color-1, #3b82f6);
  border-radius: var(--border-radius-full, 9999px);
  transition: width 0.3s ease;
}

.percentage-text {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
  min-width: 40px;
  text-align: right;
}
</style>
