<template>
  <div class="market-card" @click="$emit('click')">
    <!-- 头部：比赛信息和状态 -->
    <div class="card-header">
      <div class="match-info">
        <span class="match-title">{{ market.homeTeam }} vs {{ market.awayTeam }}</span>
        <span class="league-info">{{ market.league || 'NBA' }} · {{ formatDate(market.kickoffTime) }}</span>
      </div>
      <div class="status-badge" :class="statusClass">
        <span v-if="market.status === 'live'" class="live-dot"></span>
        {{ statusText }}
      </div>
    </div>

    <!-- 比分区域 -->
    <div v-if="market.status === 'live'" class="score-section">
      <span class="score">{{ market.homeScore }} : {{ market.awayScore }}</span>
      <span class="period" v-if="market.period">{{ periodText }}</span>
    </div>

    <!-- 赔率区域 -->
    <div class="odds-section">
      <!-- Home Team -->
      <div class="odds-item">
        <span class="team-name">{{ market.homeTeam }}</span>
        <div class="odds-value-container">
          <span 
            class="odds-value" 
            :class="{ 'flash': homeOddsChanged }"
            @animationend="homeOddsChanged = false"
          >
            {{ formatOdds(displayedHomeOdds) }}
          </span>
          <span 
            class="odds-change" 
            :class="homeChangeClass"
            v-if="homeOddsChange !== 0"
          >
            {{ homeOddsChange > 0 ? '▲' : '▼' }} {{ Math.abs(homeOddsChange).toFixed(2) }}
          </span>
        </div>
        <button class="trade-btn" @click.stop="$emit('trade', 'home')">
          {{ t('market.tradeHome') }}
        </button>
      </div>

      <!-- Away Team -->
      <div class="odds-item">
        <span class="team-name">{{ market.awayTeam }}</span>
        <div class="odds-value-container">
          <span 
            class="odds-value" 
            :class="{ 'flash': awayOddsChanged }"
            @animationend="awayOddsChanged = false"
          >
            {{ formatOdds(displayedAwayOdds) }}
          </span>
          <span 
            class="odds-change" 
            :class="awayChangeClass"
            v-if="awayOddsChange !== 0"
          >
            {{ awayOddsChange > 0 ? '▲' : '▼' }} {{ Math.abs(awayOddsChange).toFixed(2) }}
          </span>
        </div>
        <button class="trade-btn" @click.stop="$emit('trade', 'away')">
          {{ t('market.tradeAway') }}
        </button>
      </div>
    </div>

    <!-- 底部统计 -->
    <div v-if="showVolume" class="card-footer">
      <span class="stat-item">
        <span class="stat-icon">📊</span>
        {{ formatVolume(market.volume) }} {{ t('market.volume') }}
      </span>
      <span class="stat-item">
        <span class="stat-icon">📈</span>
        {{ market.trades || 0 }} {{ t('market.trades') }}
      </span>
    </div>

    <!-- WebSocket 连接状态指示器 -->
    <div v-if="connectionStatus !== 'connected'" class="connection-indicator" :class="connectionStatus">
      <span class="connection-dot"></span>
      {{ connectionStatusText }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { createLiveWebSocket, type SSEUpdateMessage } from '@/api/sportsLive';

const { t } = useI18n();

// Props
interface MarketInfo {
  id: string;
  marketId: string;
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  status: 'pre' | 'live' | 'final';
  kickoffTime?: string;
  homeOdds: number;
  awayOdds: number;
  league?: string;
  period?: number;
  clock?: number;
  volume?: number;
  trades?: number;
}

const props = withDefaults(defineProps<{
  market: MarketInfo;
  showVolume?: boolean;
  enableWebSocket?: boolean;
}>(), {
  showVolume: true,
  enableWebSocket: true
});

defineEmits<{
  (e: 'click'): void;
  (e: 'trade', side: 'home' | 'away'): void;
}>();

// 实时赔率状态
const displayedHomeOdds = ref(props.market.homeOdds);
const displayedAwayOdds = ref(props.market.awayOdds);
const homeOddsChange = ref(0);
const awayOddsChange = ref(0);
const homeOddsChanged = ref(false);
const awayOddsChanged = ref(false);

// 连接状态
const connectionStatus = ref<'connecting' | 'connected' | 'disconnected' | 'reconnecting'>('connecting');
let closeWebSocket: (() => void) | null = null;

// 比分和节次
const homeScore = ref(props.market.homeScore);
const awayScore = ref(props.market.awayScore);
const period = ref(props.market.period);
const clock = ref(props.market.clock);

// 计算属性
const statusClass = computed(() => ({
  'live': props.market.status === 'live',
  'upcoming': props.market.status === 'pre',
  'finished': props.market.status === 'final'
}));

const statusText = computed(() => {
  switch (props.market.status) {
    case 'live':
      return t('market.live');
    case 'pre':
      return t('market.upcoming');
    case 'final':
      return t('market.finished');
    default:
      return '';
  }
});

const periodText = computed(() => {
  if (period.value && clock.value !== undefined) {
    const mins = Math.floor(clock.value / 60);
    const secs = clock.value % 60;
    return `Q${period.value} ${mins}:${secs.toString().padStart(2, '0')}`;
  }
  return '';
});

const homeChangeClass = computed(() => ({
  'positive': homeOddsChange.value > 0,
  'negative': homeOddsChange.value < 0
}));

const awayChangeClass = computed(() => ({
  'positive': awayOddsChange.value > 0,
  'negative': awayOddsChange.value < 0
}));

const connectionStatusText = computed(() => {
  switch (connectionStatus.value) {
    case 'connecting':
      return t('market.connecting');
    case 'disconnected':
      return t('market.disconnected');
    case 'reconnecting':
      return t('market.reconnecting');
    default:
      return '';
  }
});

// 格式化函数
function formatOdds(odds: number): string {
  return odds.toFixed(2);
}

function formatVolume(volume?: number): string {
  if (!volume) return '$0';
  if (volume >= 1000000) {
    return `$${(volume / 1000000).toFixed(1)}M`;
  } else if (volume >= 1000) {
    return `$${(volume / 1000).toFixed(1)}K`;
  }
  return `$${volume}`;
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// 处理 WebSocket 消息
function handleWebSocketMessage(data: SSEUpdateMessage) {
  if (data.kind === 'status') {
    connectionStatus.value = data.status || 'disconnected';
    return;
  }

  if (data.kind === 'odds' && data.home !== undefined && data.away !== undefined) {
    // 计算变化
    const newHomeOdds = data.home / 100; // 假设后端发送的是 bps (basis points)
    const newAwayOdds = data.away / 100;
    
    if (newHomeOdds !== displayedHomeOdds.value) {
      homeOddsChange.value = newHomeOdds - displayedHomeOdds.value;
      displayedHomeOdds.value = newHomeOdds;
      homeOddsChanged.value = true;
    }
    
    if (newAwayOdds !== displayedAwayOdds.value) {
      awayOddsChange.value = newAwayOdds - displayedAwayOdds.value;
      displayedAwayOdds.value = newAwayOdds;
      awayOddsChanged.value = true;
    }
  }

  if (data.kind === 'scores' && data.home !== undefined && data.away !== undefined) {
    homeScore.value = data.home;
    awayScore.value = data.away;
    if (data.period) period.value = data.period;
    if (data.clock !== undefined) clock.value = data.clock;
  }
}

// WebSocket 连接管理
onMounted(() => {
  if (props.enableWebSocket && props.market.status === 'live') {
    closeWebSocket = createLiveWebSocket(
      props.market.marketId,
      handleWebSocketMessage,
      (_error: any) => {} // console.error('WebSocket error:', error)
    );
  }
});

onUnmounted(() => {
  if (closeWebSocket) {
    closeWebSocket();
  }
});

// 监听 market 变化
watch(() => props.market, (newMarket) => {
  displayedHomeOdds.value = newMarket.homeOdds;
  displayedAwayOdds.value = newMarket.awayOdds;
  homeScore.value = newMarket.homeScore;
  awayScore.value = newMarket.awayScore;
}, { deep: true });
</script>

<style scoped>
.market-card {
  background-color: #0a0a0a;
  border: 1px solid #334155;
  border-radius: 0.75rem;
  padding: 1.25rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.market-card:hover {
  border-color: #475569;
  transform: translateY(-2px);
}

/* 头部 */
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 1rem;
}

.match-info {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.match-title {
  font-size: 1.1rem;
  font-weight: 600;
  color: #e2e8f0;
}

.league-info {
  font-size: 0.8rem;
  color: #64748b;
}

/* 状态徽章 */
.status-badge {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.625rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 600;
}

.status-badge.live {
  background-color: rgba(239, 68, 68, 0.15);
  color: #ef4444;
}

.status-badge.upcoming {
  background-color: rgba(59, 130, 246, 0.15);
  color: #3b82f6;
}

.status-badge.finished {
  background-color: rgba(107, 114, 128, 0.15);
  color: #6b7280;
}

.live-dot {
  width: 6px;
  height: 6px;
  background-color: #ef4444;
  border-radius: 50%;
  animation: pulse 1.5s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

/* 比分区域 */
.score-section {
  text-align: center;
  margin-bottom: 1rem;
  padding: 0.75rem;
  background-color: rgba(59, 130, 246, 0.1);
  border-radius: 0.5rem;
}

.score {
  font-size: 1.75rem;
  font-weight: 700;
  color: #ffffff;
}

.period {
  display: block;
  font-size: 0.75rem;
  color: #94a3b8;
  margin-top: 0.25rem;
}

/* 赔率区域 */
.odds-section {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
  margin-bottom: 1rem;
}

.odds-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem;
  background-color: #111111;
  border-radius: 0.5rem;
  border: 1px solid #1e293b;
}

.team-name {
  font-size: 0.875rem;
  font-weight: 500;
  color: #94a3b8;
}

.odds-value-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
}

.odds-value {
  font-size: 1.5rem;
  font-weight: 700;
  color: #ffffff;
}

.odds-value.flash {
  animation: flash 0.3s ease;
}

@keyframes flash {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; background-color: rgba(59, 130, 246, 0.3); }
}

.odds-change {
  font-size: 0.75rem;
  font-weight: 600;
}

.odds-change.positive {
  color: #10b981;
}

.odds-change.negative {
  color: #ef4444;
}

.trade-btn {
  width: 100%;
  padding: 0.5rem;
  background-color: #3b82f6;
  color: white;
  border: none;
  border-radius: 0.375rem;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.2s ease;
}

.trade-btn:hover {
  background-color: #2563eb;
}

/* 底部统计 */
.card-footer {
  display: flex;
  justify-content: space-around;
  padding-top: 0.75rem;
  border-top: 1px solid #1e293b;
}

.stat-item {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.8rem;
  color: #64748b;
}

.stat-icon {
  font-size: 0.875rem;
}

/* 连接状态指示器 */
.connection-indicator {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  margin-top: 0.75rem;
  padding: 0.375rem;
  border-radius: 0.25rem;
  font-size: 0.7rem;
}

.connection-indicator.connecting,
.connection-indicator.reconnecting {
  background-color: rgba(251, 191, 36, 0.15);
  color: #fbbf24;
}

.connection-indicator.disconnected {
  background-color: rgba(239, 68, 68, 0.15);
  color: #ef4444;
}

.connection-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: currentColor;
  animation: pulse 1s infinite;
}

/* 响应式 */
@media (max-width: 640px) {
  .card-header {
    flex-direction: column;
    gap: 0.5rem;
  }
  
  .odds-section {
    grid-template-columns: 1fr;
  }
}
</style>
