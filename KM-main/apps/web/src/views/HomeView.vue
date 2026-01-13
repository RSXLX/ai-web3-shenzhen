<template>
  <div class="home-view">
    <!-- 分类标签栏 -->
    <div class="category-tabs">
      <button 
        v-for="tab in categoryTabs" 
        :key="tab.value"
        :class="['category-tab', { active: activeCategory === tab.value }]"
        @click="activeCategory = tab.value"
      >
        {{ t(tab.label) }}
      </button>
    </div>

    <!-- 焦点赛事卡片 -->
    <div v-if="featuredMarket" class="featured-section">
      <div class="featured-card">
        <div class="featured-left">
          <!-- 状态和时间 -->
          <div class="featured-status">
            <span v-if="featuredMarket.status === 'live'" class="status-live">● {{ t('market.live') }}</span>
            <span v-else class="status-time">{{ formatStartTime(featuredMarket.kickoffTime) }}</span>
          </div>
          
          <!-- 比赛标题 -->
          <h2 class="featured-title">{{ featuredMarket.homeTeam }} vs {{ featuredMarket.awayTeam }}</h2>
          
          <!-- 赔率按钮 -->
          <div class="odds-buttons">
            <button 
              class="odds-btn home"
              @click="handleTrade(featuredMarket, 'home')"
            >
              <span class="team-abbr">{{ getTeamAbbr(featuredMarket.homeTeam) }}</span>
              <span class="odds-value">{{ formatOddsPercent(featuredMarket.homeOdds) }}</span>
            </button>
            <button class="odds-btn tie" disabled>
              <span class="team-abbr">TIE</span>
            </button>
            <button 
              class="odds-btn away"
              @click="handleTrade(featuredMarket, 'away')"
            >
              <span class="team-abbr">{{ getTeamAbbr(featuredMarket.awayTeam) }}</span>
              <span class="odds-value">{{ formatOddsPercent(featuredMarket.awayOdds) }}</span>
            </button>
          </div>

          <!-- 新闻/描述 -->
          <p class="featured-description">
            {{ featuredMarket.homeTeam }} vs {{ featuredMarket.awayTeam }} - {{ featuredMarket.league }}
          </p>

          <!-- 交易量 -->
          <div class="featured-volume">
            {{ formatVolume(featuredMarket.volume) }} {{ t('market.volume') }}
          </div>
        </div>

        <!-- 价格走势图 -->
        <div class="featured-right">
          <div class="chart-placeholder">
            <div class="chart-lines">
              <div class="chart-line home-line"></div>
              <div class="chart-line away-line"></div>
            </div>
            <div class="chart-labels">
              <span class="chart-label home">{{ featuredMarket.homeTeam }} {{ formatOddsPercent(featuredMarket.homeOdds) }}</span>
              <span class="chart-label away">{{ featuredMarket.awayTeam }} {{ formatOddsPercent(featuredMarket.awayOdds) }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 功能信息栏 -->
    <div class="info-bar">
      <div class="info-item">
        <span class="info-icon">📈</span>
        <div class="info-content">
          <span class="info-title">{{ t('home.legalRegulated') }}</span>
          <span class="info-desc">{{ t('home.tradeOnSports') }}</span>
        </div>
      </div>
      <div class="info-item">
        <span class="info-icon">💰</span>
        <div class="info-content">
          <span class="info-title">{{ t('home.growPortfolio') }}</span>
          <span class="info-desc">{{ t('home.apyEarnings') }}</span>
        </div>
      </div>
      <div class="info-item">
        <span class="info-icon">🔐</span>
        <div class="info-content">
          <span class="info-title">{{ t('home.fundAccount') }}</span>
          <span class="info-desc">{{ t('home.multiplePayments') }}</span>
        </div>
      </div>
    </div>

    <!-- 市场网格 -->
    <div class="markets-grid">
      <div 
        v-for="market in filteredMarkets" 
        :key="market.id"
        class="market-card"
        @click="goToMarket(market)"
      >
        <!-- 卡片头部 -->
        <div class="card-header">
          <div class="market-icon">{{ getMarketIcon(market.league) }}</div>
          <span class="market-title">{{ market.homeTeam }} vs {{ market.awayTeam }}?</span>
        </div>

        <!-- 选项列表 -->
        <div class="options-list">
          <div class="option-row">
            <span class="option-name">{{ market.homeTeam }}</span>
            <span class="option-odds">{{ formatOddsPercent(market.homeOdds) }}</span>
            <div class="option-buttons">
              <button class="yes-btn" @click.stop="handleTrade(market, 'home')">Yes</button>
              <button class="no-btn" @click.stop>No</button>
            </div>
          </div>
          <div class="option-row">
            <span class="option-name">{{ market.awayTeam }}</span>
            <span class="option-odds">{{ formatOddsPercent(market.awayOdds) }}</span>
            <div class="option-buttons">
              <button class="yes-btn" @click.stop="handleTrade(market, 'away')">Yes</button>
              <button class="no-btn" @click.stop>No</button>
            </div>
          </div>
        </div>

        <!-- 卡片底部 -->
        <div class="card-footer">
          <span class="volume-info">{{ formatVolume(market.volume) }}</span>
          <span class="status-info" v-if="market.status === 'live'">● Live</span>
        </div>
      </div>
    </div>

    <!-- 加载状态 -->
    <div v-if="loading" class="loading-overlay">
      <div class="spinner"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';

const router = useRouter();
const { t } = useI18n();

// 状态
const activeCategory = ref('all');
const loading = ref(true);

// 分类标签
const categoryTabs = [
  { value: 'all', label: 'home.all' },
  { value: 'sports', label: 'common.sports' },
  { value: 'live', label: 'market.live' },
];

// 市场数据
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
  volume?: number;
}

const markets = ref<MarketInfo[]>([]);

// 焦点赛事
const featuredMarket = computed(() => {
  return markets.value.find(m => m.status === 'live') || markets.value[0];
});

// 过滤后的市场
const filteredMarkets = computed(() => {
  if (activeCategory.value === 'live') {
    return markets.value.filter(m => m.status === 'live');
  }
  return markets.value;
});

// 加载数据
async function loadMarkets() {
  loading.value = true;
  try {
    const response = await fetch('/api/v1/sports/markets');
    const data = await response.json();
    
    if (data.ok && Array.isArray(data.markets)) {
      markets.value = data.markets.map((m: any) => ({
        id: m.id?.toString() || m.market_id,
        marketId: m.market_id || m.id?.toString(),
        homeTeam: m.home_team || m.teams?.home?.name || 'Home',
        awayTeam: m.away_team || m.teams?.away?.name || 'Away',
        homeScore: m.home_score || 0,
        awayScore: m.away_score || 0,
        status: m.status || 'pre',
        kickoffTime: m.kickoff_time,
        homeOdds: (m.pre_odds_home_bps || m.live_odds_home_bps || 180) / 100,
        awayOdds: (m.pre_odds_away_bps || m.live_odds_away_bps || 200) / 100,
        league: m.league || 'NBA',
        volume: m.volume || Math.floor(Math.random() * 200000),
      }));
    }
  } catch (error) {
    console.error('Failed to load markets:', error);
    // 模拟数据
    markets.value = [
      { id: '1', marketId: '1', homeTeam: 'Lakers', awayTeam: 'Celtics', homeScore: 108, awayScore: 102, status: 'live', kickoffTime: new Date().toISOString(), homeOdds: 1.85, awayOdds: 2.05, league: 'NBA', volume: 125890 },
      { id: '2', marketId: '2', homeTeam: 'Warriors', awayTeam: 'Suns', homeScore: 0, awayScore: 0, status: 'pre', kickoffTime: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(), homeOdds: 2.10, awayOdds: 1.76, league: 'NBA', volume: 89000 },
      { id: '3', marketId: '3', homeTeam: 'Bulls', awayTeam: 'Heat', homeScore: 0, awayScore: 0, status: 'pre', kickoffTime: new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString(), homeOdds: 1.95, awayOdds: 1.90, league: 'NBA', volume: 67000 },
      { id: '4', marketId: '4', homeTeam: 'Nets', awayTeam: 'Knicks', homeScore: 0, awayScore: 0, status: 'pre', kickoffTime: new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString(), homeOdds: 2.20, awayOdds: 1.65, league: 'NBA', volume: 45000 },
    ];
  } finally {
    loading.value = false;
  }
}

// 格式化函数
function formatOddsPercent(odds: number): string {
  const percent = Math.round((1 / odds) * 100);
  return `${percent}%`;
}

function formatVolume(volume?: number): string {
  if (!volume) return '$0';
  if (volume >= 1000000) return `$${(volume / 1000000).toFixed(1)}M`;
  if (volume >= 1000) return `$${(volume / 1000).toFixed(0)}K`;
  return `$${volume}`;
}

function formatStartTime(dateStr?: string): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const diff = date.getTime() - Date.now();
  if (diff < 0) return 'Started';
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  return `Begins in ${hours}h ${mins}m`;
}

function getTeamAbbr(name: string): string {
  return name.slice(0, 3).toUpperCase();
}

function getMarketIcon(league?: string): string {
  if (league === 'NBA') return '🏀';
  if (league === 'NFL') return '🏈';
  return '⚽';
}

function goToMarket(market: MarketInfo) {
  router.push(`/sports/${market.marketId}`);
}

function handleTrade(market: MarketInfo, side: 'home' | 'away') {
  router.push(`/sports/${market.marketId}?side=${side}`);
}

onMounted(() => {
  loadMarkets();
});
</script>

<style scoped>
.home-view {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

/* 分类标签栏 */
.category-tabs {
  display: flex;
  gap: 0.5rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid #1e293b;
  overflow-x: auto;
}

.category-tab {
  padding: 0.5rem 1rem;
  background: transparent;
  border: none;
  border-radius: 0.375rem;
  color: #94a3b8;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.2s ease;
}

.category-tab:hover {
  color: #e2e8f0;
  background: #1e293b;
}

.category-tab.active {
  color: #10b981;
  background: rgba(16, 185, 129, 0.1);
}

/* 焦点赛事 */
.featured-section {
  margin-bottom: 0.5rem;
}

.featured-card {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2rem;
  padding: 1.5rem;
  background: #0a0a0a;
  border: 1px solid #1e293b;
  border-radius: 0.75rem;
}

.featured-left {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.featured-status {
  font-size: 0.75rem;
}

.status-live {
  color: #ef4444;
  font-weight: 600;
}

.status-time {
  color: #64748b;
}

.featured-title {
  font-size: 1.5rem;
  font-weight: 700;
  color: #ffffff;
  margin: 0;
}

.odds-buttons {
  display: flex;
  gap: 0.5rem;
  margin: 0.5rem 0;
}

.odds-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0.75rem 1.5rem;
  border-radius: 0.5rem;
  border: 1px solid #334155;
  background: #111111;
  cursor: pointer;
  transition: all 0.2s ease;
  min-width: 80px;
}

.odds-btn:hover:not(:disabled) {
  border-color: #10b981;
  background: rgba(16, 185, 129, 0.1);
}

.odds-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.odds-btn.home {
  border-color: #10b981;
  background: rgba(16, 185, 129, 0.15);
}

.odds-btn.away {
  border-color: #3b82f6;
  background: rgba(59, 130, 246, 0.15);
}

.team-abbr {
  font-size: 0.75rem;
  font-weight: 600;
  color: #94a3b8;
  margin-bottom: 0.25rem;
}

.odds-value {
  font-size: 1.125rem;
  font-weight: 700;
  color: #ffffff;
}

.featured-description {
  font-size: 0.875rem;
  color: #64748b;
  margin: 0;
}

.featured-volume {
  font-size: 0.875rem;
  color: #94a3b8;
}

/* 走势图占位 */
.featured-right {
  display: flex;
  align-items: center;
  justify-content: center;
}

.chart-placeholder {
  width: 100%;
  height: 200px;
  position: relative;
  background: #0f0f0f;
  border-radius: 0.5rem;
  padding: 1rem;
}

.chart-lines {
  position: absolute;
  inset: 1rem;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 2rem;
}

.chart-line {
  height: 2px;
  background: linear-gradient(90deg, transparent, #334155 20%, #334155 80%, transparent);
  position: relative;
}

.chart-line::after {
  content: '';
  position: absolute;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.chart-line.home-line::after {
  background: #10b981;
}

.chart-line.away-line::after {
  background: #3b82f6;
}

.chart-labels {
  position: absolute;
  right: 1rem;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.chart-label {
  font-size: 0.75rem;
  font-weight: 600;
  padding: 0.25rem 0.5rem;
  border-radius: 0.25rem;
}

.chart-label.home {
  color: #10b981;
  background: rgba(16, 185, 129, 0.1);
}

.chart-label.away {
  color: #3b82f6;
  background: rgba(59, 130, 246, 0.1);
}

/* 功能信息栏 */
.info-bar {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
  padding: 1rem 0;
  border-top: 1px solid #1e293b;
  border-bottom: 1px solid #1e293b;
}

.info-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.info-icon {
  font-size: 1.25rem;
}

.info-content {
  display: flex;
  flex-direction: column;
}

.info-title {
  font-size: 0.875rem;
  font-weight: 600;
  color: #10b981;
}

.info-desc {
  font-size: 0.75rem;
  color: #64748b;
}

/* 市场网格 */
.markets-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1rem;
}

.market-card {
  background: #0a0a0a;
  border: 1px solid #1e293b;
  border-radius: 0.75rem;
  padding: 1rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.market-card:hover {
  border-color: #334155;
  background: #0f0f0f;
}

.card-header {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.market-icon {
  font-size: 1.5rem;
  flex-shrink: 0;
}

.market-title {
  font-size: 0.875rem;
  font-weight: 600;
  color: #e2e8f0;
  line-height: 1.4;
}

/* 选项列表 */
.options-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.option-row {
  display: grid;
  grid-template-columns: 1fr auto auto;
  align-items: center;
  gap: 0.5rem;
}

.option-name {
  font-size: 0.8rem;
  color: #94a3b8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.option-odds {
  font-size: 0.875rem;
  font-weight: 600;
  color: #e2e8f0;
}

.option-buttons {
  display: flex;
  gap: 0.25rem;
}

.yes-btn, .no-btn {
  padding: 0.25rem 0.5rem;
  font-size: 0.7rem;
  font-weight: 600;
  border-radius: 0.25rem;
  border: none;
  cursor: pointer;
  transition: all 0.2s ease;
}

.yes-btn {
  background: #10b981;
  color: white;
}

.yes-btn:hover {
  background: #059669;
}

.no-btn {
  background: #ef4444;
  color: white;
}

.no-btn:hover {
  background: #dc2626;
}

/* 卡片底部 */
.card-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 0.75rem;
  border-top: 1px solid #1e293b;
}

.volume-info {
  font-size: 0.75rem;
  color: #64748b;
}

.status-info {
  font-size: 0.7rem;
  color: #ef4444;
  font-weight: 600;
}

/* 加载状态 */
.loading-overlay {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.5);
  z-index: 100;
}

.spinner {
  width: 40px;
  height: 40px;
  border: 3px solid #334155;
  border-top-color: #10b981;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* 响应式 */
@media (max-width: 1200px) {
  .markets-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

@media (max-width: 900px) {
  .markets-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  
  .featured-card {
    grid-template-columns: 1fr;
  }
  
  .featured-right {
    display: none;
  }
  
  .info-bar {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 600px) {
  .markets-grid {
    grid-template-columns: 1fr;
  }
}
</style>