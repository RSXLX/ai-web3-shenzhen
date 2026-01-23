<template>
  <div class="sport-detail-v2">
    <!-- 两栏布局：左侧主内容 + 右侧交易区 -->
    <div class="two-column-layout">
      <!-- 左侧：对阵卡片 + 标签内容（作为整体） -->
      <main class="main-column">
        <!-- 对阵卡片 -->
        <MarketHeaderV2
          :league="matchData.league"
          :homeTeamName="matchData.homeTeam.name"
          :awayTeamName="matchData.awayTeam.name"
          :homeTeamShort="matchData.homeTeam.short"
          :awayTeamShort="matchData.awayTeam.short"
          :homeTeamId="homeTeamId"
          :awayTeamId="awayTeamId"
          :homeScore="matchData.score.home"
          :awayScore="matchData.score.away"
          :status="matchStatus"
          :period="matchPeriod"
          :matchTime="matchData.time"
          :volume="marketVolume"
        />

        <!-- 标签导航 -->
        <ContentTabs
          v-model="activeTab"
          :tabs="contentTabs"
        />

        <!-- 标签内容区 -->
        <div class="tab-content">
          <!-- 比赛线 -->
          <GameLinesTab
            v-if="activeTab === 'lines'"
            :homeTeamName="matchData.homeTeam.name"
            :awayTeamName="matchData.awayTeam.name"
            :homeOdds="matchData.odds.home"
            :awayOdds="matchData.odds.away"
          >
            <template #odds-chart>
              <OddsTrendChart
                :marketId="String(matchData.id)"
                :homeTeam="matchData.homeTeam.name"
                :awayTeam="matchData.awayTeam.name"
              />
            </template>
          </GameLinesTab>

          <!-- 统计数据 -->
          <div v-else-if="activeTab === 'stats'" class="stats-content">
            <TeamDetailCard
              v-for="team in [matchData.homeTeam, matchData.awayTeam]"
              :key="team.name"
              :teamName="team.name"
              :isHome="team === matchData.homeTeam"
              :players="[]"
            />
          </div>

          <!-- 评论讨论 -->
          <CommentsTab
            v-else-if="activeTab === 'comments'"
            :marketId="String(matchData.id)"
            :userName="userStore.walletAddress?.slice(0, 8)"
          />

          <!-- 历史对战 -->
          <HistoryMatchups
            v-else-if="activeTab === 'history'"
            :homeTeamName="matchData.homeTeam.name"
            :awayTeamName="matchData.awayTeam.name"
            :homeTeamHistory="[]"
            :awayTeamHistory="[]"
          />
        </div>
      </main>

      <!-- 右侧：交易面板 + 相关市场（垂直排列，粘性定位） -->
      <aside class="trade-column">
        <div class="trade-sticky-wrapper">
          <!-- 交易面板 -->
          <TradePanelV2
            :marketId="String(matchData.id)"
            :homeTeamName="matchData.homeTeam.name"
            :awayTeamName="matchData.awayTeam.name"
            :homeOdds="matchData.odds.home"
            :awayOdds="matchData.odds.away"
            :homeScore="matchData.score.home"
            :awayScore="matchData.score.away"
            :kmarkBalance="kmarkBalance"
            :isLoggedIn="userStore.isLoggedIn"
            :isLive="isMatchLive"
            :isMatchFinished="isMatchFinished"
            :connectionStatus="sseConnectionStatus"
            :oddsChange="oddsChange"
            :selectedOption="selectedOption"
            :isBetting="isBetting"
            :bettingStatus="bettingStatus"
            :league="matchData.league"
            @update:selectedOption="selectedOption = $event"
            @confirm-bet="handleConfirmBet"
          />

          <!-- 相关市场（在交易面板下方） -->
          <RelatedMarkets
            :currentMarketId="String(matchData.id)"
            :league="matchData.league"
          />
        </div>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * SportDetailView V2 - 两栏布局
 * 
 * 布局结构：
 * ┌───────────────────────────────────────────────────────────────────┐
 * │            两栏布局                                                │
 * │ ┌─────────────────────────────────┬─────────────────────────────┐ │
 * │ │ 左侧主内容区                     │ 右侧交易区（sticky）         │ │
 * │ │                                 │                             │ │
 * │ │ ┌─────────────────────────────┐ │ ┌─────────────────────────┐ │ │
 * │ │ │ 对阵卡片                     │ │ │ 交易面板                 │ │ │
 * │ │ │ (Logo + 比分 + 状态)         │ │ │ (买入/卖出 + 赔率)       │ │ │
 * │ │ └─────────────────────────────┘ │ │                         │ │ │
 * │ │                                 │ │                         │ │ │
 * │ │ ┌─────────────────────────────┐ │ └─────────────────────────┘ │ │
 * │ │ │ 标签导航                     │ │                             │ │
 * │ │ ├─────────────────────────────┤ │ ┌─────────────────────────┐ │ │
 * │ │ │ 标签内容                     │ │ │ 相关市场                 │ │ │
 * │ │ │ (赔率对比、社区预测、图表)    │ │ │ (其他比赛推荐)           │ │ │
 * │ │ └─────────────────────────────┘ │ └─────────────────────────┘ │ │
 * │ └─────────────────────────────────┴─────────────────────────────┘ │
 * └───────────────────────────────────────────────────────────────────┘
 */

import { ref, computed } from 'vue';
import { useUserStore } from '../../stores/user';
import {
  MarketHeaderV2,
  ContentTabs,
  TradePanelV2,
  RelatedMarkets,
  GameLinesTab,
  CommentsTab,
  TeamDetailCard,
  HistoryMatchups
} from '../../components/sport';
import OddsTrendChart from '../../components/sport/OddsTrendChart.vue';

const userStore = useUserStore();

// 标签配置
const contentTabs = [
  { key: 'lines', label: '比赛线' },
  { key: 'stats', label: '统计数据' },
  { key: 'comments', label: '评论讨论', badge: 'Beta', badgeType: 'beta' as const },
  { key: 'history', label: '历史对战' }
];
const activeTab = ref('lines');

// 以下变量需要从原组件迁移
const matchData = ref({
  id: 1,
  league: 'NBA',
  homeTeam: { name: 'Lakers', short: 'LAL' },
  awayTeam: { name: 'Warriors', short: 'GSW' },
  score: { home: 0, away: 0 },
  odds: { home: 1.85, away: 2.05 },
  time: '19:30',
  status: 'upcoming'
});

const homeTeamId = ref(1610612747);
const awayTeamId = ref(1610612744);
const kmarkBalance = ref(1000);
const selectedOption = ref<1 | 2>(1);
const isBetting = ref(false);
const bettingStatus = ref('');
const sseConnectionStatus = ref<'connecting' | 'connected' | 'disconnected' | 'reconnecting'>('connected');
const oddsChange = ref({ home: 0, away: 0 });
const marketVolume = ref(1250000);

const matchStatus = computed(() => {
  if (matchData.value.status === 'live') return 'live';
  if (matchData.value.status === 'finished') return 'finished';
  return 'upcoming';
});

const matchPeriod = computed(() => 'Q4 2:34');
const isMatchLive = computed(() => matchData.value.status === 'live');
const isMatchFinished = computed(() => matchData.value.status === 'finished');

function handleConfirmBet(data: { option: 1 | 2; amount: number; leverage: number }) {
  console.log('Confirm bet:', data);
  // TODO: 实现下注逻辑
}
</script>

<style scoped>
.sport-detail-v2 {
  max-width: 1400px;
  margin: 0 auto;
  padding: 1.5rem;
}

/* 两栏布局 */
.two-column-layout {
  display: flex;
  gap: 1.5rem;
  align-items: flex-start; /* sticky 定位需要 flex-start */
}

/* 左侧主内容区 */
.main-column {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.tab-content {
  margin-top: 0.5rem;
}

.stats-content {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1rem;
}

/* 右侧交易区 - 粘性定位容器 */
.trade-column {
  width: 320px;
  flex-shrink: 0;
  position: sticky;
  top: 80px; /* 距离顶部的距离，考虑到导航栏高度 */
  max-height: calc(100vh - 100px);
  overflow-y: auto;
}

/* 右侧内容容器 */
.trade-sticky-wrapper {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

/* 隐藏滚动条但保持功能 */
.trade-column::-webkit-scrollbar {
  width: 4px;
}

.trade-column::-webkit-scrollbar-thumb {
  background: var(--border-main, #2D2E30);
  border-radius: 2px;
}

/* 响应式 */
@media (max-width: 1024px) {
  .two-column-layout {
    flex-direction: column;
  }

  .trade-column {
    width: 100%;
    order: -1;
  }

  .trade-sticky-wrapper {
    position: static;
    max-height: none;
  }

  .stats-content {
    grid-template-columns: 1fr;
  }
}
</style>


