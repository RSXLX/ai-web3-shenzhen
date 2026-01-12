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
      <!-- <select class="filter-select">
        <option>{{ t('sports.all') }}</option>
        <option>{{ t('sports.basketball') }}</option>
        <option>{{ t('sports.football') }}</option>
        <option>{{ t('sports.tennis') }}</option>
      </select> -->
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
      <!-- <div v-if="match.gameStatusId === currentFilterTab || currentFilterTab === 0"> -->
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
              <!-- <img   class="team-logo-small" :alt="match.team1.name"> -->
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
                <!-- <div class="team-short-name" v-if="match.team1.subName">{{ match.team1.subName }}</div> -->
              </div>
            </div>
            <div class="team-score">{{ match.homeTeam.score }}</div>
          </div>
          <div class="vs">VS</div>
          <div class="team">
            <div class="team-score">{{ match.awayTeam.score }}</div>
            <div class="team-info">
              <!-- <img  class="team-logo-small" :alt="match.team2.name"> -->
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
                <!-- <div class="team-short-name" v-if="match.team2.subName">{{ match.team2.subName }}</div> -->
              </div>
            </div>
          </div>
        </div>
        
        <!-- 赔率显示区域 -->
        <div class="match-odds" v-if="match.odds && (match.odds.home > 0 || match.odds.away > 0)">
          <div class="odd-btn" @click.stop="quickBet(match, 'home')">
            <span>主胜</span>
            <span class="odd-value">{{ match.odds.home.toFixed(2) }}</span>
          </div>
          <div class="odd-btn" @click.stop="quickBet(match, 'away')">
            <span>客胜</span>
            <span class="odd-value">{{ match.odds.away.toFixed(2) }}</span>
          </div>
        </div>

      </div>
      <!-- </div> -->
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
  console.log(currentFilterTab.value);
  if (currentFilterTab.value === 0) {
    return matches1.value;
  }
  return matches1.value.filter((match: any) => match.gameStatusId === currentFilterTab.value);
});

// 跳转到比赛详情
const goToMatchDetail = (matchId: number) => {
  // console.log(matchId);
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
  // 更新活跃状态 - using Vue reactivity, removed manual DOM manipulation for active class where possible, but preserving original logic structure if needed. 
  // Actually, the template uses :class="{ active: currentFilterTab === 0 }", so we just need to update the ref.
  // The original code also had manual class toggling and updateFilterUnderline call.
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

// 格式化比赛时间
// const formatMatchTime = (match: any) => {
//   if (match.time) return match.time;
//   if (match.gameStatusId) return match.gameStatusId; // fallback to date
//   if (match.gameStatus) return match.gameStatus;
//   if (match.startTime) return new Date(match.startTime).toLocaleString(); 
//   if (match.timestamp) return new Date(match.timestamp).toLocaleString();
//   return ''; // default empty
// };

</script>

<style scoped>
.section-title {
  font-size: 1.5rem;
  font-weight: 600;
  margin-bottom: 1rem;
  color: #e2e8f0;
}

/* 特色球队轮播图 */
.featured-teams {
  margin-bottom: 2rem;
}

:deep(.el-carousel__item) {
  border-radius: 8px;
  overflow: hidden;
}

:deep(.el-carousel__mask) {
  background-color: transparent;
}

.team-card-content {
  width: 100%;
  height: 100%;
  background-color: #111111;
  /* border: 1px solid #334155; Removed border as requested */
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
  /* border-color: #f97316; Removed border color */
  background-color: #111111;
}

.team-logo {
  width: 80px;
  height: 80px;
  border-radius: 50%;
  background-color: #334155;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2rem;
  color: #e2e8f0;
  transition: all 0.3s ease;
}

.is-active .team-logo {
  background-color: #f97316;
  transform: scale(1.1);
}

.team-name {
  font-size: 1.5rem;
  font-weight: 700;
  color: #e2e8f0;
  text-align: center;
}

.team-league {
  font-size: 1rem;
  color: #94a3b8;
  text-align: center;
}

/* 比赛筛选 */
.matches-filter {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid #334155;
}

.filter-tabs {
  display: flex;
  gap: 0.5rem;
}

.filter-tab {
  background-color: #000000;
  color: #94a3b8;
  border: 1px solid #334155;
  padding: 0.5rem 1rem;
  border-radius: 0.25rem;
  cursor: pointer;
  transition: all 0.2s;
}

.filter-tab:hover {
  color: #e2e8f0;
  text-decoration: underline solid 2px;
  text-underline-offset: 4px;
  background-color: transparent;
}

.filter-tab.active {
  background-color: transparent;
  color: #e2e8f0;
  border-color: #334155;
}

/* 筛选标签下划线 */
.filter-tabs {
  position: relative;
}

.filter-underline {
  position: absolute;
  bottom: 0;
  height: 2px;
  background-color: #f97316;
  transition: all 0.3s ease;
  border-radius: 2px;
}

.filter-options {
  display: flex;
  gap: 0.75rem;
  align-items: center;
}

.filter-select {
  background-color: #000000;
  color: #e2e8f0;
  border: 1px solid #334155;
  padding: 0.5rem;
  border-radius: 0.25rem;
  cursor: pointer;
}

.search-input {
  background-color: #000000;
  color: #e2e8f0;
  border: 1px solid #334155;
  padding: 0.5rem;
  border-radius: 0.25rem;
  width: 200px;
}

.search-input::placeholder {
  color: #94a3b8;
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
  /* display: flex; */
  background: linear-gradient(145deg, #0f172a, #000000);
  border: 1px solid #1e293b;
  border-radius: 1.5rem;
  padding: 2rem;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  /* position: relative; */
  overflow: hidden;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
  cursor: pointer;
  width: 30%;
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
  border-color: #f97316;
  transform: translateY(-4px);
  box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.3), 0 4px 6px -2px rgba(249, 115, 22, 0.1);
}

.match-card:hover::before {
  transform: translateX(100%);
}

.match-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.match-status {
  font-size: 0.75rem;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-weight: 600;
}

.status-upcoming {
  background-color: rgba(59, 130, 246, 0.2);
  color: #3b82f6;
}

.status-live {
  background-color: rgba(239, 68, 68, 0.2);
  color: #ef4444;
  animation: pulse 2s infinite;
}

.status-finished {
  background-color: rgba(100, 116, 139, 0.2);
  color: #64748b;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; }
}

.match-header {
  margin-bottom: 1.5rem;
  font-size: 0.9rem;
  color: #94a3b8;
  border-bottom: 1px solid #1e293b;
  padding-bottom: 0.75rem;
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
  background-color: #000000;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 1.2rem;
  color: #e2e8f0;
  box-shadow: 0 4px 6px rgba(0, 0, 0, 0.2);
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
  background-color: #000000;
  z-index: 1;
}

.team-logo-small {
  width: 70px;
  height: 70px;
  border-radius: 50%;
  object-fit: cover;
  box-shadow: 0 4px 6px rgba(0, 0, 0, 0.2);
  transition: transform 0.3s ease;
}

.match-card:hover .team-logo-small {
  transform: scale(1.05);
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
  color: #f1f5f9;
  line-height: 1.3;
  margin-bottom: 0.25rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}

.team-short-name {
  font-size: 0.75rem;
  color: #94a3b8;
}

.team-score {
  font-size: 2rem;
  font-weight: 800;
  color: #f1f5f9;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.5);
  margin: 0 0.5rem;
}

.vs {
  font-size: 1rem;
  color: #64748b;
  font-weight: 700;
  margin: 0 1rem;
  position: relative;
  top: -20px;
}

.match-odds {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
}

.odd {
  flex: 1;
  background-color: #000000;
  color: #e2e8f0;
  padding: 0.5rem;
  border-radius: 0.25rem;
  text-align: center;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  border: 1px solid #334155;
  /* Add border */
}

.odd:hover {
  background-color: #f97316;
  /* Orange background on hover */
  color: #ffffff;
  /* White text on hover */
  border-color: #f97316;
  text-decoration: none;
  /* Remove underline */
}
</style>
/* ����������ʽ */
.match-odds {
  display: flex;
  gap: 1rem;
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid #1e293b;
}

.odd-btn {
  flex: 1;
  display: flex;
  justify-content: space-between;
  align-items: center;
  background-color: #1e293b;
  padding: 0.5rem 1rem;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  color: #94a3b8;
  border: 1px solid transparent;
}

.odd-btn:hover {
  background-color: #334155;
  color: #e2e8f0;
  border-color: #475569;
}

.odd-value {
  color: #f97316;
  font-weight: 700;
  font-size: 1.1rem;
}

.odd-btn:hover .odd-value {
  color: #ff9248;
}
