<template>
  <div class="stats-bar">
    <div class="stat-item">
      <span class="stat-icon">📊</span>
      <div class="stat-content">
        <span class="stat-value">{{ formatVolume(totalVolume) }}</span>
        <span class="stat-label">{{ t('home.totalVolume') }}</span>
      </div>
    </div>
    
    <div class="stat-divider"></div>
    
    <div class="stat-item">
      <span class="stat-icon">🏆</span>
      <div class="stat-content">
        <span class="stat-value">{{ activeMarkets }}</span>
        <span class="stat-label">{{ t('home.activeMarkets') }}</span>
      </div>
    </div>
    
    <div class="stat-divider"></div>
    
    <div class="stat-item">
      <span class="stat-icon">👥</span>
      <div class="stat-content">
        <span class="stat-value">{{ formatNumber(totalTraders) }}</span>
        <span class="stat-label">{{ t('home.totalTraders') }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

defineProps<{
  totalVolume: number;
  activeMarkets: number;
  totalTraders: number;
}>();

function formatVolume(volume: number): string {
  if (volume >= 1000000) {
    return `$${(volume / 1000000).toFixed(1)}M`;
  } else if (volume >= 1000) {
    return `$${(volume / 1000).toFixed(1)}K`;
  }
  return `$${volume}`;
}

function formatNumber(num: number): string {
  if (num >= 1000) {
    return `${(num / 1000).toFixed(1)}K`;
  }
  return num.toString();
}
</script>

<style scoped>
.stats-bar {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 2rem;
  padding: 1rem 1.5rem;
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.1), rgba(139, 92, 246, 0.1));
  border: 1px solid #334155;
  border-radius: 0.75rem;
}

.stat-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.stat-icon {
  font-size: 1.5rem;
}

.stat-content {
  display: flex;
  flex-direction: column;
}

.stat-value {
  font-size: 1.25rem;
  font-weight: 700;
  color: #ffffff;
}

.stat-label {
  font-size: 0.75rem;
  color: #94a3b8;
}

.stat-divider {
  width: 1px;
  height: 40px;
  background-color: #334155;
}

/* 响应式 */
@media (max-width: 768px) {
  .stats-bar {
    flex-direction: column;
    gap: 1rem;
  }
  
  .stat-divider {
    width: 80%;
    height: 1px;
  }
  
  .stat-item {
    width: 100%;
    justify-content: center;
  }
}
</style>
