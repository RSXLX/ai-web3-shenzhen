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
          
          <!-- 球队对阵区域 -->
          <div class="featured-teams">
            <div class="featured-team home">
              <div class="featured-team-logo">
                <img 
                  v-if="featuredMarket.homeTeamId" 
                  :src="`https://cdn.nba.com/logos/nba/${featuredMarket.homeTeamId}/global/L/logo.svg`"
                  @error="(e) => (e.target as HTMLElement).style.display = 'none'"
                  class="team-logo-img"
                />
                <span v-else class="team-abbr-text">{{ featuredMarket.homeAbbr }}</span>
              </div>
              <div class="featured-team-info">
                <span class="team-name-text">{{ featuredMarket.homeTeam }}</span>
                <span v-if="featuredMarket.status !== 'pre'" class="team-score-text">{{ featuredLiveScore.home || featuredMarket.homeScore }}</span>
              </div>
            </div>
            <div class="featured-vs">VS</div>
            <div class="featured-team away">
              <div class="featured-team-info">
                <span class="team-name-text">{{ featuredMarket.awayTeam }}</span>
                <span v-if="featuredMarket.status !== 'pre'" class="team-score-text">{{ featuredLiveScore.away || featuredMarket.awayScore }}</span>
              </div>
              <div class="featured-team-logo">
                <img 
                  v-if="featuredMarket.awayTeamId" 
                  :src="`https://cdn.nba.com/logos/nba/${featuredMarket.awayTeamId}/global/L/logo.svg`"
                  @error="(e) => (e.target as HTMLElement).style.display = 'none'"
                  class="team-logo-img"
                />
                <span v-else class="team-abbr-text">{{ featuredMarket.awayAbbr }}</span>
              </div>
            </div>
          </div>

          <!-- 赔率按钮 -->
          <div class="odds-buttons">
            <button 
              class="odds-btn home"
              @click.stop="handleTrade(featuredMarket, 'home')"
            >
              <span class="team-abbr">{{ featuredMarket.homeAbbr }}</span>
              <span class="odds-value">{{ formatOddsValue(featuredLiveOdds.home || featuredMarket.homeOdds) }}</span>
            </button>
            <button class="odds-btn tie" disabled>
              <span class="team-abbr">TIE</span>
            </button>
            <button 
              class="odds-btn away"
              @click.stop="handleTrade(featuredMarket, 'away')"
            >
              <span class="team-abbr">{{ featuredMarket.awayAbbr }}</span>
              <span class="odds-value">{{ formatOddsValue(featuredLiveOdds.away || featuredMarket.awayOdds) }}</span>
            </button>
          </div>

          <!-- 联赛信息 -->
          <p class="featured-description">
            {{ featuredMarket.league }}
          </p>

          <!-- 交易量 -->
          <div class="featured-volume">
            {{ formatVolume(featuredMarket.volume) }} {{ t('market.volume') }}
          </div>
        </div>

        <!-- 价格走势图 -->
        <div class="featured-right">
          <WinRateChart
            v-if="featuredMarket"
            ref="winRateChartRef"
            :market-id="featuredMarket.marketId"
            :home-team-name="featuredMarket.homeTeam"
            :away-team-name="featuredMarket.awayTeam"
            :home-odds="featuredLiveOdds.home || featuredMarket.homeOdds"
            :away-odds="featuredLiveOdds.away || featuredMarket.awayOdds"
          />
        </div>
      </div>
    </div>


    <!-- 体育分类筛选 -->
    <div class="sports-filter-section">
      <h3 class="section-title">{{ t('common.exploreSports') }}</h3>
      <div class="sports-grid">
        <button 
          v-for="sport in sportsCategories" 
          :key="sport.id"
          class="sport-card"
          :class="{ active: activeSport === sport.id }"
          @click="activeSport = sport.id"
        >
          <div class="sport-icon-wrapper" :style="{ background: sport.gradient }">
            <span class="sport-icon">{{ sport.icon }}</span>
          </div>
          <span class="sport-name">{{ sport.name }}</span>
          <span class="active-dot" v-if="activeSport === sport.id"></span>
        </button>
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
          <div class="header-left">
            <div class="market-icon">{{ getMarketIcon(market.league) }}</div>
            <span class="market-league">{{ market.league }}</span>
          </div>
          <span class="status-badge" v-if="market.status === 'live'">● Live</span>
          <span class="status-badge pre" v-else-if="market.status === 'pre'">Upcoming</span>
        </div>

        <!-- 球队对阵 -->
        <div class="teams-matchup">
          <div class="team-block home">
            <div class="team-logo-wrapper">
              <img 
                v-if="market.homeTeamId" 
                :src="`https://cdn.nba.com/logos/nba/${market.homeTeamId}/global/L/logo.svg`"
                @error="(e) => (e.target as HTMLElement).style.display = 'none'"
                class="team-logo"
              />
              <span v-else class="team-abbr-badge">{{ market.homeAbbr }}</span>
            </div>
            <div class="team-details">
              <span class="team-name">{{ market.homeTeam }}</span>
              <span class="team-score" v-if="market.status !== 'pre'">{{ getLiveScore(market).home }}</span>
            </div>
          </div>
          <div class="vs-divider">VS</div>
          <div class="team-block away">
            <div class="team-details">
              <span class="team-name">{{ market.awayTeam }}</span>
              <span class="team-score" v-if="market.status !== 'pre'">{{ getLiveScore(market).away }}</span>
            </div>
            <div class="team-logo-wrapper">
              <img 
                v-if="market.awayTeamId" 
                :src="`https://cdn.nba.com/logos/nba/${market.awayTeamId}/global/L/logo.svg`"
                @error="(e) => (e.target as HTMLElement).style.display = 'none'"
                class="team-logo"
              />
              <span v-else class="team-abbr-badge">{{ market.awayAbbr }}</span>
            </div>
          </div>
        </div>

        <!-- 赔率按钮（赛前/赛中） -->
        <div class="odds-row" v-if="market.status !== 'final'">
          <button class="odds-button home" @click.stop="handleTrade(market, 'home')">
            <span class="odds-label">{{ market.homeAbbr }}</span>
            <span class="odds-percent">{{ formatOddsValue(getLiveOdds(market).home || market.homeOdds) }}</span>
          </button>
          <button class="odds-button away" @click.stop="handleTrade(market, 'away')">
            <span class="odds-label">{{ market.awayAbbr }}</span>
            <span class="odds-percent">{{ formatOddsValue(getLiveOdds(market).away || market.awayOdds) }}</span>
          </button>
        </div>

        <!-- 获胜方展示（赛后） -->
        <div class="result-row" v-else>
          <div class="winner-display" :class="getWinnerClass(market)">
            <span class="winner-icon">{{ getWinnerIcon(market) }}</span>
            <span class="winner-text">{{ getWinnerText(market) }}</span>
          </div>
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
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useSportStore } from '../stores/sport';
import { storeToRefs } from 'pinia';
import WinRateChart from '../components/sport/WinRateChart.vue';
import { createLiveWebSocket, type SSEUpdateMessage } from '../api/sportsLive';

const router = useRouter();
const { t } = useI18n();

// 引入 sport store
const sportStore = useSportStore();
const { matches1 } = storeToRefs(sportStore);

// 状态
const activeCategory = ref('all');
const activeSport = ref('all'); // 新增体育分类状态
const loading = ref(true);

// 体育分类定义
const sportsCategories = [
  { id: 'all', name: 'All', icon: '🌎', gradient: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' },
  { id: 'NBA', name: 'NBA', icon: '🏀', gradient: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)' },
  { id: 'NFL', name: 'NFL', icon: '🏈', gradient: 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)' },
  { id: 'Soccer', name: 'Soccer', icon: '⚽', gradient: 'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)' },
  { id: 'eSports', name: 'eSports', icon: '🎮', gradient: 'linear-gradient(135deg, #fa709a 0%, #fee140 100%)' },
  { id: 'UFC', name: 'UFC', icon: '🥊', gradient: 'linear-gradient(135deg, #89f7fe 0%, #66a6ff 100%)' },
];

// WebSocket 连接状态 - 焦点赛事
const wsCloseFunc = ref<(() => void) | null>(null);
const wsConnectionStatus = ref<'connecting' | 'connected' | 'disconnected'>('connecting');
const featuredLiveOdds = ref({ home: 0, away: 0 });
const featuredLiveScore = ref({ home: 0, away: 0 });

// 所有 live 市场的实时数据和 WebSocket 连接
interface LiveMarketData {
  homeScore: number;
  awayScore: number;
  homeOdds: number;
  awayOdds: number;
}
const liveMarketData = ref<Map<string, LiveMarketData>>(new Map());
const marketWsCloseFuncs = new Map<string, () => void>();

// 图表组件引用
const winRateChartRef = ref<InstanceType<typeof WinRateChart> | null>(null);

// 分类标签
const categoryTabs = [
  { value: 'all', label: 'home.all' },
  { value: 'sports', label: 'common.sports' },
  { value: 'live', label: 'market.live' },
];

// 市场数据接口
interface MarketInfo {
  id: string;
  marketId: string;
  homeTeam: string;
  awayTeam: string;
  homeTeamId?: number;
  awayTeamId?: number;
  homeAbbr: string;
  awayAbbr: string;
  homeScore: number;
  awayScore: number;
  status: 'pre' | 'live' | 'final';
  kickoffTime?: string;
  homeOdds: number;
  awayOdds: number;
  league?: string;
  volume?: number;
}

// 将 gameStatusId 映射为 status 字符串
function mapGameStatusToStatus(gameStatusId: number): 'pre' | 'live' | 'final' {
  switch (gameStatusId) {
    case 2: return 'live';
    case 3: return 'final';
    default: return 'pre';
  }
}

// 将 sport store 数据转换为首页格式
const markets = computed<MarketInfo[]>(() => {
  if (!matches1.value || matches1.value.length === 0) {
    return [];
  }
  
  return matches1.value.map((match: any) => {
    // 直接使用 store 中已转换的小数赔率（0 表示缺失）
    const homeOdds = match.odds?.home > 0 ? match.odds.home : 0;
    const awayOdds = match.odds?.away > 0 ? match.odds.away : 0;
    
    // 提取球队名称
    const homeTeam = match.homeTeam?.teamName || match._raw?.home_name || 'Home';
    const awayTeam = match.awayTeam?.teamName || match._raw?.away_name || 'Away';
    
    return {
      id: match.gameId?.toString() || match._raw?.market_id || '',
      marketId: match.gameId?.toString() || match._raw?.market_id || '',
      homeTeam,
      awayTeam,
      homeTeamId: match.homeTeam?.teamId || match._raw?.home_code,
      awayTeamId: match.awayTeam?.teamId || match._raw?.away_code,
      homeAbbr: match.homeTeam?.teamAbbreviation || homeTeam.slice(0, 3).toUpperCase(),
      awayAbbr: match.awayTeam?.teamAbbreviation || awayTeam.slice(0, 3).toUpperCase(),
      homeScore: match.homeTeam?.score || 0,
      awayScore: match.awayTeam?.score || 0,
      status: mapGameStatusToStatus(match.gameStatusId),
      kickoffTime: match._raw?.kickoff_time,
      homeOdds,
      awayOdds,
      league: match._raw?.league || 'NBA',
      volume: match._raw?.volume || 0,
    };
  });
});

// 焦点赛事：优先选择直播中的比赛
const featuredMarket = computed(() => {
  return markets.value.find(m => m.status === 'live') || markets.value[0];
});

// 过滤后的市场
const filteredMarkets = computed(() => {
  let result = markets.value;

  // Tab 过滤
  if (activeCategory.value === 'live') {
    result = result.filter(m => m.status === 'live');
  }

  // 体育类型过滤
  if (activeSport.value !== 'all') {
    result = result.filter(m => m.league === activeSport.value);
  }
  
  return result;
});

// 数据轮询定时器
let pollingTimer: number | null = null;

// 初始化加载
async function initLoad() {
  loading.value = true;
  try {
    await sportStore.refreshMatches();
  } catch (error) {
    console.error('Failed to load markets:', error);
  } finally {
    loading.value = false;
  }
}

// 格式化函数
function formatOddsValue(odds: number): string {
  if (!odds || odds <= 0) return '--';  // 缺失时显示明确标识
  return odds.toFixed(2);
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

// 处理 WebSocket 消息
function handleWsMessage(data: SSEUpdateMessage) {
  if (data.kind === 'odds' && data.home && data.away) {
    // 更新焦点赛事的实时赔率
    featuredLiveOdds.value = { home: data.home, away: data.away };
    // 调用图表组件的实时更新方法
    if (winRateChartRef.value?.updateChartWithLiveOdds) {
      winRateChartRef.value.updateChartWithLiveOdds(data.home, data.away);
    }
  } else if (data.kind === 'scores' && typeof data.home === 'number') {
    // 更新焦点赛事的实时比分
    featuredLiveScore.value = { home: data.home, away: data.away || 0 };
  } else if (data.kind === 'status') {
    wsConnectionStatus.value = (data as any).status || 'connected';
  }
}

// 建立 WebSocket 连接
function connectWebSocket(marketId: string) {
  // 关闭旧连接
  if (wsCloseFunc.value) {
    wsCloseFunc.value();
    wsCloseFunc.value = null;
  }

  if (!marketId) return;

  // console.log('主页建立 WebSocket 连接:', marketId);
  wsConnectionStatus.value = 'connecting';

  wsCloseFunc.value = createLiveWebSocket(
    marketId,
    handleWsMessage,
    (_error) => {
      // console.error('主页 WebSocket 错误:', error);
      wsConnectionStatus.value = 'disconnected';
    }
  );
}

// 监听焦点赛事变化，重新建立 WebSocket 连接
watch(
  () => featuredMarket.value?.marketId,
  (newMarketId, oldMarketId) => {
    if (newMarketId && newMarketId !== oldMarketId) {
      connectWebSocket(newMarketId);
    }
  }
);

// 为单个 live 市场建立 WebSocket 连接
function connectMarketWebSocket(marketId: string) {
  // 如果已连接则跳过
  if (marketWsCloseFuncs.has(marketId)) return;

  // console.log('为市场建立 WebSocket 连接:', marketId);

  const closeFunc = createLiveWebSocket(
    marketId,
    (data) => {
      if (data.kind === 'odds' && data.home && data.away) {
        const current = liveMarketData.value.get(marketId) || { homeScore: 0, awayScore: 0, homeOdds: 0, awayOdds: 0 };
        liveMarketData.value.set(marketId, {
          ...current,
          homeOdds: data.home,
          awayOdds: data.away
        });
      } else if (data.kind === 'scores' && typeof data.home === 'number') {
        const current = liveMarketData.value.get(marketId) || { homeScore: 0, awayScore: 0, homeOdds: 0, awayOdds: 0 };
        liveMarketData.value.set(marketId, {
          ...current,
          homeScore: data.home,
          awayScore: data.away || 0
        });
      }
    },
    (_error) => {} // console.error('市场 WebSocket 错误:', marketId, error)
  );

  marketWsCloseFuncs.set(marketId, closeFunc);
}

// 关闭单个市场的 WebSocket 连接
function disconnectMarketWebSocket(marketId: string) {
  const closeFunc = marketWsCloseFuncs.get(marketId);
  if (closeFunc) {
    closeFunc();
    marketWsCloseFuncs.delete(marketId);
    liveMarketData.value.delete(marketId);
  }
}

// 为所有 live 市场建立连接
function connectAllLiveMarkets() {
  const liveMarkets = markets.value.filter(m => m.status === 'live');
  const currentIds = new Set(liveMarkets.map(m => m.marketId));

  // 关闭不再是 live 的市场连接
  for (const [id] of marketWsCloseFuncs) {
    if (!currentIds.has(id)) {
      disconnectMarketWebSocket(id);
    }
  }

  // 为新的 live 市场建立连接
  for (const market of liveMarkets) {
    connectMarketWebSocket(market.marketId);
  }
}

// 获取市场的实时比分（优先使用 WebSocket 数据）
function getLiveScore(market: MarketInfo) {
  const liveData = liveMarketData.value.get(market.marketId);
  if (liveData && (liveData.homeScore > 0 || liveData.awayScore > 0)) {
    return { home: liveData.homeScore, away: liveData.awayScore };
  }
  return { home: market.homeScore, away: market.awayScore };
}

// 获取市场的实时赔率（优先使用 WebSocket 数据）
function getLiveOdds(market: MarketInfo) {
  const liveData = liveMarketData.value.get(market.marketId);
  if (liveData && (liveData.homeOdds > 0 || liveData.awayOdds > 0)) {
    return { home: liveData.homeOdds, away: liveData.awayOdds };
  }
  return { home: 0, away: 0 };
}

// 获取获胜方样式类
function getWinnerClass(market: MarketInfo): string {
  const homeScore = getLiveScore(market).home;
  const awayScore = getLiveScore(market).away;
  if (homeScore > awayScore) return 'winner-home';
  if (awayScore > homeScore) return 'winner-away';
  return 'winner-draw';
}

// 获取获胜方图标
function getWinnerIcon(market: MarketInfo): string {
  const homeScore = getLiveScore(market).home;
  const awayScore = getLiveScore(market).away;
  if (homeScore === awayScore) return '⚖️';
  return '🏆';
}

// 获取获胜方文本
function getWinnerText(market: MarketInfo): string {
  const homeScore = getLiveScore(market).home;
  const awayScore = getLiveScore(market).away;
  if (homeScore > awayScore) return `${market.homeTeam} WIN`;
  if (awayScore > homeScore) return `${market.awayTeam} WIN`;
  return 'DRAW';
}

// 监听市场列表变化，触发 WebSocket 连接管理
watch(
  () => markets.value.map(m => m.marketId + m.status).join(','),
  () => {
    connectAllLiveMarkets();
  }
);

onMounted(() => {
  initLoad().then(() => {
    // 数据加载完成后，为焦点赛事建立 WebSocket 连接
    if (featuredMarket.value?.marketId) {
      connectWebSocket(featuredMarket.value.marketId);
    }
    // 为所有 live 市场建立 WebSocket 连接
    connectAllLiveMarkets();
  });
  
  // 设置 10 秒轮询刷新比赛数据
  pollingTimer = window.setInterval(() => {
    sportStore.refreshMatches();
  }, 10000);
});

onUnmounted(() => {
  // 清理轮询定时器
  if (pollingTimer) {
    clearInterval(pollingTimer);
    pollingTimer = null;
  }
  // 清理焦点赛事 WebSocket 连接
  if (wsCloseFunc.value) {
    wsCloseFunc.value();
    wsCloseFunc.value = null;
  }
  // 清理所有市场的 WebSocket 连接
  for (const [id] of marketWsCloseFuncs) {
    disconnectMarketWebSocket(id);
  }
});
</script>

<style scoped>
.home-view {
  display: flex;
  flex-direction: column;
  gap: 2rem;
  padding: 1rem;
  max-width: 1200px;
  margin: 0 auto;
}

/* 分类标签栏 */
.category-tabs {
  display: flex;
  gap: 1.5rem;
  padding-bottom: 0.5rem;
  border-bottom: 1px solid var(--border-main);
  overflow-x: auto;
}

.category-tab {
  padding: 0.5rem 0;
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  color: var(--text-secondary);
  font-size: 0.9375rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.2s ease;
}

.category-tab:hover {
  color: var(--text-primary);
}

.category-tab.active {
  color: var(--color-brand);
  border-bottom-color: var(--color-brand);
}

/* 焦点赛事 */
.featured-section {
  margin-bottom: 1rem;
}

.featured-card {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2rem;
  padding: 2rem;
  background: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: var(--radius-lg);
}

.featured-left {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.featured-status {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  font-weight: 600;
}

.status-live {
  color: var(--color-brand); /* Live is Brand color */
}

.status-time {
  color: var(--text-secondary);
}

.featured-title {
  font-size: 1.75rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0;
  line-height: 1.2;
}

/* 球队对阵区域 */
.featured-teams {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2rem;
  padding: 1.5rem 0;
}

.featured-team {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.featured-team.away {
  flex-direction: row-reverse;
}

.featured-team-logo {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  background: var(--bg-tertiary);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.team-logo-img {
  width: 52px;
  height: 52px;
  object-fit: contain;
}

.team-abbr-text {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary);
}

.featured-team-info {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.featured-team.away .featured-team-info {
  align-items: flex-end;
  text-align: right;
}

.team-name-text {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
}

.team-score-text {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--color-brand);
}

.featured-vs {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-tertiary);
}

.odds-buttons {
  display: flex;
  gap: 1rem;
  margin: 1rem 0;
}

.odds-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 0.75rem 1rem;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border-main);
  background: transparent;
  cursor: pointer;
  transition: all 0.2s ease;
  min-width: 120px;
  flex: 1;
}

.odds-btn:hover:not(:disabled) {
  border-color: var(--text-secondary);
  background: var(--bg-card-hover);
}

.odds-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
  border-style: dashed;
}

.odds-btn.home:hover {
  border-color: var(--color-yes);
  background: var(--color-yes-bg);
}

.odds-btn.away:hover {
  border-color: var(--color-no);
  background: var(--color-no-bg);
}

/* Kalshi Style: Odds are colored by sentiment */
.odds-btn.home .odds-value { color: var(--color-yes); }
.odds-btn.away .odds-value { color: var(--color-no); }

.team-abbr {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-secondary);
  margin-bottom: 0.25rem;
}

.odds-value {
  font-size: 1.25rem;
  font-weight: 600;
}

.featured-description {
  font-size: 0.875rem;
  color: var(--text-tertiary);
  margin: 0;
}

.featured-volume {
  font-size: 0.875rem;
  color: var(--text-secondary);
  margin-top: auto;
}

/* 走势图区域 */
.featured-right {
  display: flex;
  align-items: stretch;
  justify-content: center;
  width: 100%;
  min-height: 340px;
}

.featured-right :deep(.chart-container) {
  width: 100%;
  height: 100%;
  background: transparent;
  border: none;
}

.featured-right :deep(.chart) {
  width: 100% !important;
  height: 280px !important;
}

.chart-placeholder {
  width: 100%;
  height: 240px;
  position: relative;
  background: var(--bg-card-hover);
  border-radius: var(--radius-lg);
  padding: 1rem;
  border: 1px solid var(--border-main);
}

.chart-lines {
  position: absolute;
  inset: 1rem;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3rem;
}

.chart-line {
  height: 1px;
  background: var(--border-main);
  position: relative;
}

.chart-line::after {
  content: '';
  position: absolute;
  right: 20%;
  top: 50%;
  transform: translateY(-50%);
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.chart-line.home-line::after {
  background: var(--color-yes);
  box-shadow: 0 0 0 4px var(--color-yes-bg);
}

.chart-line.away-line::after {
  background: var(--color-no);
  box-shadow: 0 0 0 4px var(--color-no-bg);
}

.chart-labels {
  position: absolute;
  right: 1rem;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  gap: 2.5rem;
}

.chart-label {
  font-size: 0.75rem;
  font-weight: 600;
  padding: 0.25rem 0.5rem;
  border-radius: var(--radius-lg);
}

.chart-label.home { color: var(--color-yes); }
.chart-label.away { color: var(--color-no); }



/* 市场网格 */
.markets-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 1rem;
}

.market-card {
  background: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: var(--radius-lg);
  padding: 1.25rem;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.market-card:hover {
  border-color: var(--text-secondary);
  background: var(--bg-card-hover);
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.market-icon {
  font-size: 1.25rem;
  flex-shrink: 0;
}

.market-league {
  font-size: 0.75rem;
  color: var(--text-secondary);
  font-weight: 500;
}

.status-badge {
  font-size: 0.7rem;
  color: var(--color-brand);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 0.25rem 0.5rem;
  background: var(--color-brand-bg, rgba(38, 92, 255, 0.1));
  border-radius: var(--radius-lg);
}

.status-badge.pre {
  color: var(--text-secondary);
  background: var(--bg-tertiary);
}

/* 球队对阵 */
.teams-matchup {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.75rem 0;
}

.team-block {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex: 1;
}

.team-block.home {
  justify-content: flex-start;
}

.team-block.away {
  justify-content: flex-end;
}

.team-logo-wrapper {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: var(--bg-tertiary);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
}

.team-logo {
  width: 40px;
  height: 40px;
  object-fit: contain;
}

.team-abbr-badge {
  font-size: 0.875rem;
  font-weight: 700;
  color: var(--text-primary);
}

.team-details {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.team-block.away .team-details {
  align-items: flex-end;
  text-align: right;
}

.team-name {
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 80px;
}

.team-score {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--color-brand);
}

.vs-divider {
  font-size: 0.75rem;
  color: var(--text-tertiary);
  font-weight: 600;
  flex-shrink: 0;
}

/* 赔率按钮行 */
.odds-row {
  display: flex;
  gap: 0.75rem;
}

.odds-button {
  flex: 1;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.625rem 0.875rem;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border-main);
  background: var(--bg-tertiary);
  cursor: pointer;
  transition: all 0.2s ease;
}

.odds-button:hover {
  background: var(--bg-card-hover);
  border-color: var(--border-hover);
}

.odds-button.home:hover {
  border-color: var(--color-yes);
  background: var(--color-yes-bg, rgba(38, 92, 255, 0.1));
}

.odds-button.away:hover {
  border-color: var(--color-no);
  background: var(--color-no-bg, rgba(170, 0, 255, 0.1));
}

.odds-label {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.odds-percent {
  font-size: 0.9375rem;
  font-weight: 700;
}

.odds-button.home .odds-percent {
  color: var(--color-yes);
}

.odds-button.away .odds-percent {
  color: var(--color-no);
}

/* 赛后获胜方展示 */
.result-row {
  display: flex;
  justify-content: center;
  padding: 0.5rem 0;
}

.winner-display {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1.25rem;
  border-radius: var(--radius-lg);
  font-weight: 700;
  font-size: 0.875rem;
  width: 100%;
  justify-content: center;
}

.winner-home {
  background: linear-gradient(135deg, rgba(34, 197, 94, 0.15), rgba(34, 197, 94, 0.05));
  color: var(--color-yes);
  border: 1px solid rgba(34, 197, 94, 0.3);
}

.winner-away {
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.15), rgba(239, 68, 68, 0.05));
  color: var(--color-no);
  border: 1px solid rgba(239, 68, 68, 0.3);
}

.winner-draw {
  background: var(--bg-tertiary);
  color: var(--text-secondary);
  border: 1px solid var(--border-main);
}

.winner-icon {
  font-size: 1rem;
}

.winner-text {
  letter-spacing: 0.05em;
}


/* 加载状态 */
.loading-overlay {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(10, 11, 12, 0.8);
  z-index: 100;
}

.spinner {
  width: 40px;
  height: 40px;
  border: 2px solid var(--border-main);
  border-top-color: var(--color-brand);
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* 体育分类筛选区 */
.sports-filter-section {
  margin-bottom: 2rem;
}

.section-title {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 1rem;
}

.sports-grid {
  display: flex;
  gap: 1rem;
  overflow-x: auto;
  padding-bottom: 0.5rem;
  scrollbar-width: none; /* Firefox */
}

.sports-grid::-webkit-scrollbar {
  display: none; /* Chrome/Safari */
}

.sport-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 1rem;
  min-width: 100px;
  background: var(--bg-card);
  border: 1px solid var(--border-light);
  border-radius: var(--radius-lg);
  cursor: pointer;
  transition: all 0.2s ease;
  position: relative;
  overflow: hidden;
}

.sport-card:hover {
  transform: translateY(-2px);
  border-color: var(--border-main);
  background: var(--bg-card-hover);
}

.sport-card.active {
  background: var(--bg-tertiary);
  border-color: var(--color-brand);
}

.sport-icon-wrapper {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.5rem;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
}

.sport-name {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.sport-card.active .sport-name {
  color: var(--text-primary);
}

.active-dot {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-brand);
  box-shadow: 0 0 4px var(--color-brand);
}


/* 响应式 */
@media (max-width: 900px) {
  .featured-card {
    grid-template-columns: 1fr;
    gap: 1.5rem;
  }
  
  .featured-right {
    display: none;
  }
  
  .info-bar {
    grid-template-columns: 1fr;
    gap: 1.5rem;
  }
}
</style>