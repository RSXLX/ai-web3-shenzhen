<template>
  <!-- 特色球队轮播图 -->
  <div class="featured-teams">
    <h2 class="section-title">{{ t('sports.featuredTeams') }}</h2>
    <el-carousel :interval="3000" autoplay type="card" height="300px" indicator-position="none">
      <el-carousel-item v-for="team in team1" :key="team.id">
        <div class="team-card-content">
          <div class="team-logo">
            <!-- Placeholder for logo if we had one, using initial -->
            {{ team.abbreviation }}
          </div>
          <h3 class="team-name">{{ team.fullName }}</h3>
          <!-- <p class="team-league">{{ team.league }}</p> -->
        </div>
      </el-carousel-item>
    </el-carousel>
  </div>

  <!-- 比赛列表筛选 -->
  <div class="matches-filter">
    <div class="filter-tabs">
      <button class="filter-tab" :class="{ active: currentFilterTab === 0 }" @click="handleFilterTabClick(0)">{{
        t('sports.all') }}</button>
      <button class="filter-tab" :class="{ active: currentFilterTab === 1 }" @click="handleFilterTabClick(1)">{{
        t('sports.preGames') }}</button>
      <button class="filter-tab" :class="{ active: currentFilterTab === 2 }" @click="handleFilterTabClick(2)">{{
        t('sports.live') }}</button>
      <button class="filter-tab" :class="{ active: currentFilterTab === 3 }" @click="handleFilterTabClick(3)">{{
        t('sports.finished') }}</button>
      <div ref="filterUnderlineRef" class="filter-underline"></div>
    </div>
    <div class="filter-options">
      <select class="filter-select">
        <option>{{ t('sports.sports') }}</option>
        <option>{{ t('sports.nba') }}</option>
        <option>{{ t('sports.laLiga') }}</option>
        <option>{{ t('sports.premierLeague') }}</option>
      </select>
      <input type="text" class="search-input" :placeholder="t('sports.searchTournaments')">
    </div>
  </div>

  <!-- 比赛列表 -->
  <div class="matches-grid">
    <div v-for="match in filteredGames" :key="match.gameId" @click="goToMatchDetail(match.gameId)" class="match-card">
      <div>
        <div class="match-header">
          <span class="match-league">NBA</span>
          <span class="match-status" :class="getStatusClass(match.gameStatusId)">
            {{ getStatusLabel(match.gameStatusId) }}
          </span>
        </div>
        <div class="match-teams">
          <div class="team">
            <div class="team-info">
              <div class="team-short">
                {{ match.homeTeam.teamAbbreviation }}
                <img v-if="match.homeTeam.teamId" 
                  :src="`https://cdn.nba.com/logos/nba/${match.homeTeam.teamId}/global/L/logo.svg`"
                  @error="(e) => (e.target as HTMLElement).style.display = 'none'"
                  class="team-logo-overlay"
                />
              </div>
              <div class="team-details">
                <div class="team-full-name">{{ match.homeTeam.teamName }}</div>
              </div>
            </div>
            <div class="team-score">{{ match.homeTeam.score }}</div>
          </div>
          <div class="vs">VS</div>
          <div class="team">
            <div class="team-score">{{ match.awayTeam.score }}</div>
            <div class="team-info">
              <div class="team-short">
                {{ match.awayTeam.teamAbbreviation }}
                <img v-if="match.awayTeam.teamId" 
                  :src="`https://cdn.nba.com/logos/nba/${match.awayTeam.teamId}/global/L/logo.svg`"
                  @error="(e) => (e.target as HTMLElement).style.display = 'none'"
                  class="team-logo-overlay"
                />
              </div>
              <div class="team-details">
                <div class="team-full-name">{{ match.awayTeam.teamName }}</div>
              </div>
            </div>
          </div>
        </div>
        
        <!-- 赔率显示区域（赛前/赛中） -->
        <div class="match-odds" v-if="match.gameStatusId !== 3 && match.odds && (match.odds.home > 0 || match.odds.away > 0)">
          <div class="odd-btn" @click.stop="quickBet(match, 'home')">
            <span>{{ t('common.home') }}</span>
            <span class="odd-value">{{ formatOdds(match.odds.home) }}</span>
          </div>
          <div class="odd-btn" @click.stop="quickBet(match, 'away')">
            <span>{{ t('common.away') }}</span>
            <span class="odd-value">{{ formatOdds(match.odds.away) }}</span>
          </div>
        </div>

        <!-- 获胜方展示（赛后） -->
        <div class="result-row" v-else-if="match.gameStatusId === 3">
          <div class="winner-display" :class="getWinnerClass(match)">
            <span class="winner-icon">{{ getWinnerIcon(match) }}</span>
            <span class="winner-text">{{ getWinnerText(match) }}</span>
          </div>
        </div>

      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

// 国际化
const { t } = useI18n();
const router = useRouter();

// 引入 Store
import { useSportStore } from '../stores/sport';
import { storeToRefs } from 'pinia';

const sportStore = useSportStore();
const { matches1, team1 } = storeToRefs(sportStore);

const filteredGames = computed(() => {
  if (currentFilterTab.value === 0) {
    return matches1.value;
  }
  return matches1.value.filter((match: any) => match.gameStatusId === currentFilterTab.value);
});

// 跳转到比赛详情
const goToMatchDetail = (matchId: number) => {
  router.push({ name: 'SportDetail', params: { id: matchId } });
};

// 筛选标签下划线动画
const filterUnderlineRef = ref<HTMLElement | null>(null);
const currentFilterTab = ref(0);

const updateFilterUnderline = () => {
  const filterTabs = document.querySelector('.filter-tabs');
  const filterTab = document.querySelectorAll('.filter-tab')[currentFilterTab.value];

  if (filterTabs && filterTab && filterUnderlineRef.value) {
    const { left, width } = filterTab.getBoundingClientRect();
    const tabsRect = filterTabs.getBoundingClientRect();
    const leftOffset = left - tabsRect.left;

    filterUnderlineRef.value.style.left = `${leftOffset}px`;
    filterUnderlineRef.value.style.width = `${width}px`;
  }
};

const handleFilterTabClick = (index: number) => {
  currentFilterTab.value = index;
  updateFilterUnderline();
};

// 获取状态样式类
const getStatusClass = (statusId: number) => {
  switch (statusId) {
    case 1: return 'status-upcoming';
    case 2: return 'status-live';
    case 3: return 'status-finished';
    default: return '';
  }
};

// 获取状态文本
const getStatusLabel = (statusId: number) => {
  switch (statusId) {
    case 1: return t('sports.preGames');
    case 2: return t('sports.live');
    case 3: return t('sports.finished');
    default: return '';
  }
};

// 快速下注 (Placeholder for future implementation)
const quickBet = (match: any, team: string) => {
  console.log('Quick bet:', match.id, team);
  // Implementation goes here
};

// 格式化赔率
function formatOdds(odds: number): string {
  if (!odds || odds <= 0) return '--';
  return odds.toFixed(2);
}

// 获取获胜方样式类
function getWinnerClass(match: any): string {
  const homeScore = match.homeTeam?.score || 0;
  const awayScore = match.awayTeam?.score || 0;
  if (homeScore > awayScore) return 'winner-home';
  if (awayScore > homeScore) return 'winner-away';
  return 'winner-draw';
}

// 获取获胜方图标
function getWinnerIcon(match: any): string {
  const homeScore = match.homeTeam?.score || 0;
  const awayScore = match.awayTeam?.score || 0;
  if (homeScore === awayScore) return '⚖️';
  return '🏆';
}

// 获取获胜方文本
function getWinnerText(match: any): string {
  const homeScore = match.homeTeam?.score || 0;
  const awayScore = match.awayTeam?.score || 0;
  const homeName = match.homeTeam?.teamAbbreviation || match.homeTeam?.teamName || 'HOME';
  const awayName = match.awayTeam?.teamAbbreviation || match.awayTeam?.teamName || 'AWAY';
  if (homeScore > awayScore) return `${homeName} WIN`;
  if (awayScore > homeScore) return `${awayName} WIN`;
  return 'DRAW';
}

// 数据轮询定时器
let pollingTimer: number | null = null;

onMounted(() => {
  updateFilterUnderline();
  window.addEventListener('resize', updateFilterUnderline);

  // 设置 5 秒轮询刷新比赛数据
  pollingTimer = window.setInterval(() => {
    sportStore.refreshMatches();
  }, 5000);
});

// 组件卸载时清除定时器
onUnmounted(() => {
  if (pollingTimer) {
    clearInterval(pollingTimer);
    pollingTimer = null;
  }
  window.removeEventListener('resize', updateFilterUnderline);
});

</script>

<style scoped>
.section-title {
  font-size: 1.5rem;
  font-weight: 600;
  margin-bottom: 1rem;
  color: var(--text-primary);
}

/* 特色球队轮播图 */
.featured-teams {
  margin-bottom: 2rem;
}

:deep(.el-carousel__item) {
  border-radius: var(--border-radius);
  overflow: hidden;
}

:deep(.el-carousel__mask) {
  background-color: transparent;
}

.team-card-content {
  width: 100%;
  height: 100%;
  background-color: var(--bg-card);
  border: 1px solid var(--border-main);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 2rem;
  gap: 1rem;
  opacity: 1;
}

/* Enhancing the active card look */
.is-active .team-card-content {
  background-color: var(--bg-card);
  border-color: var(--color-brand);
}

.team-logo {
  width: 80px;
  height: 80px;
  border-radius: 50%;
  background-color: var(--bg-tertiary);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2rem;
  color: var(--text-primary);
  transition: all 0.3s ease;
}

.is-active .team-logo {
  background-color: var(--color-brand);
  transform: scale(1.1);
  color: #fff;
}

.team-name {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-primary);
  text-align: center;
}

.team-league {
  font-size: 1rem;
  color: var(--text-secondary);
  text-align: center;
}

/* 比赛筛选 */
.matches-filter {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--border-main);
}

.filter-tabs {
  display: flex;
  gap: 0.5rem;
  position: relative;
}

.filter-tab {
  background-color: var(--bg-card);
  color: var(--text-secondary);
  border: 1px solid var(--border-main);
  padding: 0.5rem 1rem;
  border-radius: 0.25rem;
  cursor: pointer;
  transition: all 0.2s;
}

.filter-tab:hover {
  color: var(--text-primary);
  background-color: var(--bg-card-hover);
}

.filter-tab.active {
  background-color: transparent;
  color: var(--text-primary);
  border-color: var(--border-main);
}

.filter-underline {
  position: absolute;
  bottom: 0;
  height: 2px;
  background-color: var(--color-brand);
  transition: all 0.3s ease;
  border-radius: 2px;
}

.filter-options {
  display: flex;
  gap: 0.75rem;
  align-items: center;
}

.filter-select {
  background-color: var(--bg-card);
  color: var(--text-primary);
  border: 1px solid var(--border-main);
  padding: 0.5rem;
  border-radius: 0.25rem;
  cursor: pointer;
}

.search-input {
  background-color: var(--bg-tertiary);
  color: var(--text-primary);
  border: 1px solid var(--border-main);
  padding: 0.5rem;
  border-radius: 0.25rem;
  width: 200px;
}

.search-input::placeholder {
  color: var(--text-tertiary);
}

/* 比赛列表 */
.matches-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 1.5rem;
}

.matches-grid>div {
  flex: 0 0 calc(33.333% - 1rem);
  min-width: 350px;
}

.match-card {
  background: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: 1.5rem;
  padding: 2rem;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  overflow: hidden;
  box-shadow: var(--shadow-sm);
  cursor: pointer;
  position: relative;
}

.match-card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: linear-gradient(to right, transparent, rgba(255, 255, 255, 0.03), transparent);
  transform: translateX(-100%);
  transition: 0.5s;
}

.match-card:hover {
  border-color: var(--color-brand);
  transform: translateY(-4px);
  box-shadow: var(--shadow-lg);
}

.match-card:hover::before {
  transform: translateX(100%);
}

.match-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
  font-size: 0.9rem;
  color: var(--text-secondary);
  border-bottom: 1px solid var(--border-main);
  padding-bottom: 0.75rem;
}

.match-status {
  font-size: 0.75rem;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-weight: 600;
}

.status-upcoming {
  background-color: var(--color-info-bg);
  color: var(--color-info);
}

.status-live {
  background-color: var(--color-error-bg);
  color: var(--color-error);
  animation: pulse 2s infinite;
}

.status-finished {
  background-color: var(--bg-tertiary);
  color: var(--text-secondary);
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; }
}

.match-teams {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.5rem;
}

.team {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 40%;
  justify-content: center;
}

.team-info {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  text-align: center;
  width: 100%;
}

.team-short {
  width: 70px;
  height: 70px;
  border-radius: 50%;
  background-color: var(--bg-tertiary);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 1.2rem;
  color: var(--text-primary);
  box-shadow: var(--shadow-sm);
  position: relative;
  overflow: hidden;
}

.team-logo-overlay {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  object-fit: scale-down;
  padding: 8px;
  background-color: var(--bg-tertiary);
  z-index: 1;
}

.match-card:hover .team-short {
  border: 1px solid var(--color-brand);
}

.team-details {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
}

.team-full-name {
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.3;
  margin-bottom: 0.25rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}

.team-score {
  font-size: 2rem;
  font-weight: 800;
  color: var(--text-primary);
  margin: 0 0.5rem;
}

.vs {
  font-size: 1rem;
  color: var(--text-tertiary);
  font-weight: 700;
  margin: 0 1rem;
  position: relative;
  top: -20px;
}

.match-odds {
  display: flex;
  gap: 1rem;
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border-main);
}

.odd-btn {
  flex: 1;
  display: flex;
  justify-content: space-between;
  align-items: center;
  background-color: var(--bg-tertiary);
  padding: 0.5rem 1rem;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  color: var(--text-secondary);
  border: 1px solid transparent;
}

.odd-btn:hover {
  background-color: var(--bg-card-hover);
  color: var(--text-primary);
  border-color: var(--border-hover);
}

.odd-value {
  color: var(--color-brand);
  font-weight: 700;
  font-size: 1.1rem;
}

.odd-btn:hover .odd-value {
  color: var(--color-brand-hover);
}

/* 赛后获胜方展示 */
.result-row {
  display: flex;
  justify-content: center;
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border-main);
}

.winner-display {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1.25rem;
  border-radius: 8px;
  font-weight: 700;
  font-size: 0.9rem;
  width: 100%;
  justify-content: center;
}

.winner-home {
  background: linear-gradient(135deg, rgba(34, 197, 94, 0.15), rgba(34, 197, 94, 0.05));
  color: var(--color-yes, #22c55e);
  border: 1px solid rgba(34, 197, 94, 0.3);
}

.winner-away {
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.15), rgba(239, 68, 68, 0.05));
  color: var(--color-no, #ef4444);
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
</style>
