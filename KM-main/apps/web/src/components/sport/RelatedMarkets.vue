<template>
  <div class="related-markets">
    <div class="related-header">
      <h4 class="related-title">{{ t('sport.moreMatches') || '更多 NBA 赛事' }}</h4>
    </div>
    
    <div class="related-list">
      <div 
        v-for="market in displayMarkets" 
        :key="market.id"
        class="related-item"
        @click="navigateToMarket(market.id)"
      >
        <div class="item-teams">
          <span class="team-name">{{ market.homeTeam }}</span>
          <span class="vs">vs</span>
          <span class="team-name">{{ market.awayTeam }}</span>
        </div>
        <div class="item-meta">
          <span class="item-time">{{ market.time }}</span>
          <span class="item-volume">{{ formatVolume(market.volume) }} Vol.</span>
        </div>
        <div class="item-odds">
          <span class="odds home">{{ market.homeOdds.toFixed(2) }}</span>
          <span class="odds away">{{ market.awayOdds.toFixed(2) }}</span>
        </div>
      </div>
      
      <!-- 空状态 -->
      <div v-if="displayMarkets.length === 0" class="empty-state">
        <span class="empty-icon">🏀</span>
        <span class="empty-text">{{ t('sport.noMoreMatches') || '暂无更多比赛' }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
const router = useRouter();

// Props
const props = defineProps<{
  currentMarketId: string;
  league?: string;
}>();

// 相关市场数据（模拟数据，后续对接 API）
const relatedMarkets = ref<Array<{
  id: string;
  homeTeam: string;
  awayTeam: string;
  time: string;
  volume: number;
  homeOdds: number;
  awayOdds: number;
}>>([]);

// 排除当前市场，显示最多 5 个
const displayMarkets = computed(() => {
  return relatedMarkets.value
    .filter(m => m.id !== props.currentMarketId)
    .slice(0, 5);
});

// 格式化交易量
function formatVolume(volume: number): string {
  if (volume >= 1000000) {
    return `$${(volume / 1000000).toFixed(1)}M`;
  } else if (volume >= 1000) {
    return `$${(volume / 1000).toFixed(1)}K`;
  }
  return `$${volume}`;
}

// 导航到市场
function navigateToMarket(marketId: string) {
  router.push(`/sport/${marketId}`);
}

// 获取相关市场（模拟数据）
async function fetchRelatedMarkets() {
  // TODO: 替换为真实 API 调用
  relatedMarkets.value = [
    {
      id: 'mock-1',
      homeTeam: 'Lakers',
      awayTeam: 'Warriors',
      time: '19:30',
      volume: 1250000,
      homeOdds: 1.85,
      awayOdds: 2.05
    },
    {
      id: 'mock-2',
      homeTeam: 'Celtics',
      awayTeam: 'Heat',
      time: '20:00',
      volume: 890000,
      homeOdds: 1.65,
      awayOdds: 2.35
    },
    {
      id: 'mock-3',
      homeTeam: 'Bucks',
      awayTeam: 'Nuggets',
      time: '21:30',
      volume: 750000,
      homeOdds: 1.90,
      awayOdds: 1.95
    },
    {
      id: 'mock-4',
      homeTeam: 'Suns',
      awayTeam: 'Mavericks',
      time: '22:00',
      volume: 620000,
      homeOdds: 1.75,
      awayOdds: 2.15
    }
  ];
}

onMounted(() => {
  fetchRelatedMarkets();
});
</script>

<style scoped>
.related-markets {
  margin-top: 1rem;
  background: var(--bg-card, #141517);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: var(--border-radius-lg, 12px);
  overflow: hidden;
}

.related-header {
  padding: 1rem;
  border-bottom: 1px solid var(--border-main, #2D2E30);
}

.related-title {
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--text-primary, #FFFFFF);
  margin: 0;
}

.related-list {
  padding: 0.5rem;
}

.related-item {
  padding: 0.875rem;
  border-radius: var(--border-radius, 8px);
  cursor: pointer;
  transition: all 0.2s ease;
}

.related-item:hover {
  background: var(--bg-card-hover, #1A1C1E);
}

.related-item + .related-item {
  border-top: 1px solid var(--border-main, #2D2E30);
}

.item-teams {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
}

.team-name {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-primary, #FFFFFF);
}

.vs {
  font-size: 0.75rem;
  color: var(--text-tertiary, #5F6368);
}

.item-meta {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.5rem;
}

.item-time {
  font-size: 0.75rem;
  color: var(--text-secondary, #9AA0A6);
}

.item-volume {
  font-size: 0.75rem;
  color: var(--text-tertiary, #5F6368);
}

.item-odds {
  display: flex;
  gap: 0.5rem;
}

.odds {
  padding: 0.25rem 0.625rem;
  border-radius: 4px;
  font-size: 0.8125rem;
  font-weight: 600;
}

.odds.home {
  background: var(--color-yes-bg, rgba(34, 197, 94, 0.1));
  color: var(--color-yes, #22C55E);
}

.odds.away {
  background: var(--color-no-bg, rgba(239, 68, 68, 0.1));
  color: var(--color-no, #EF4444);
}

/* 空状态 */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 2rem;
  color: var(--text-tertiary, #5F6368);
}

.empty-icon {
  font-size: 2rem;
  margin-bottom: 0.5rem;
}

.empty-text {
  font-size: 0.875rem;
}

/* 响应式 */
@media (max-width: 1024px) {
  .related-markets {
    display: none;
  }
}
</style>
