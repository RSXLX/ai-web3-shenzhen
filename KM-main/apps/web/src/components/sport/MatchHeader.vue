<template>
  <div class="match-header-section">
    <!-- 骨架屏 -->
    <div v-if="isLoading" class="match-info skeleton-container">
      <div class="skeleton skeleton-league"></div>
      <div class="match-teams-header">
        <div class="team-header">
          <div class="skeleton skeleton-logo"></div>
          <div class="skeleton skeleton-text"></div>
        </div>
        <div class="score-section">
          <div class="skeleton skeleton-score"></div>
        </div>
        <div class="team-header">
          <div class="skeleton skeleton-logo"></div>
          <div class="skeleton skeleton-text"></div>
        </div>
      </div>
    </div>
    
    <!-- 真实数据 -->
    <div v-else class="match-info">
      <div class="league-info">
        <span class="league-name">{{ matchData.league }}</span>
        <span class="match-status" :class="matchData.status">{{ getStatusText(matchData.status) }}</span>
      </div>
      <div class="match-teams-header">
        <div class="team-header">
          <div class="team-logo-large">
            <img 
              v-if="matchData.homeTeam.short" 
              :src="`https://cdn.nba.com/logos/nba/${homeTeamId}/primary/L/logo.svg`"
              @error="handleLogoError"
              class="team-logo-img"
            />
            <span class="logo-fallback">{{ matchData.homeTeam.short }}</span>
          </div>
          <h2 class="team-name">{{ homeTeamName }}</h2>
        </div>
        <div class="score-section">
          <div class="score">{{ matchData.score.home }} : {{ matchData.score.away }}</div>
          <div class="match-time">{{ matchData.time }}</div>
        </div>
        <div class="team-header">
          <div class="team-logo-large">
            <img 
              v-if="matchData.awayTeam.short" 
              :src="`https://cdn.nba.com/logos/nba/${awayTeamId}/primary/L/logo.svg`"
              @error="handleLogoError"
              class="team-logo-img"
            />
            <span class="logo-fallback">{{ matchData.awayTeam.short }}</span>
          </div>
          <h2 class="team-name">{{ awayTeamName }}</h2>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// Vue core imports removed - not needed for this component
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

// Props
interface MatchData {
  league: string;
  status: string;
  homeTeam: { name: string; short: string };
  awayTeam: { name: string; short: string };
  score: { home: number; away: number };
  time: string;
}

const props = defineProps<{
  matchData: MatchData;
  isLoading: boolean;
  homeTeamId: number | null;
  awayTeamId: number | null;
  homeTeamName?: string;
  awayTeamName?: string;
}>();

// 状态文字
function getStatusText(status: string): string {
  const statusMap: Record<string, string> = {
    'live': t('common.live') || 'LIVE',
    'upcoming': t('common.upcoming') || 'Upcoming',
    'pre': t('common.upcoming') || 'Upcoming',
    'finished': t('common.finished') || 'Finished',
    'final': t('common.finished') || 'Finished',
  };
  return statusMap[status] || status;
}

// Logo加载失败处理
function handleLogoError(e: Event) {
  const img = e.target as HTMLImageElement;
  img.style.display = 'none';
}
</script>

<style scoped>
.match-header-section {
  margin-bottom: 2rem;
}

.match-info {
  background: linear-gradient(145deg, var(--bg-card, #141517), var(--bg-app, #0A0B0C));
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 12px;
  padding: 2rem;
}

.league-info {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.league-name {
  font-size: 1rem;
  color: var(--text-secondary, #9AA0A6);
  font-weight: 500;
}

.match-status {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.75rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
}

.match-status.live {
  background: rgba(239, 68, 68, 0.15);
  color: #EF4444;
}

.match-status.live::before {
  content: '';
  width: 6px;
  height: 6px;
  background: #EF4444;
  border-radius: 50%;
  animation: pulse 1.5s infinite;
}

.match-status.upcoming,
.match-status.pre {
  background: rgba(59, 130, 246, 0.15);
  color: #3B82F6;
}

.match-status.finished,
.match-status.final {
  background: rgba(107, 114, 128, 0.15);
  color: #6B7280;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

.match-teams-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 2rem;
}

.team-header {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}

.team-logo-large {
  width: 80px;
  height: 80px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--color-brand, #DD9656) 0%, #8F5524 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  overflow: hidden;
  box-shadow: 0 4px 16px rgba(221, 150, 86, 0.3);
}

.team-logo-img {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  padding: 8px;
  background: white;
  border-radius: 50%;
}

.logo-fallback {
  font-size: 1.5rem;
  font-weight: 700;
  color: white;
}

.team-name {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-primary, #FFFFFF);
  text-align: center;
  margin: 0;
}

.score-section {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}

.score {
  font-size: 2.5rem;
  font-weight: 700;
  color: var(--text-primary, #FFFFFF);
  letter-spacing: 4px;
}

.match-time {
  font-size: 0.875rem;
  color: var(--text-secondary, #9AA0A6);
}

/* 骨架屏样式 */
.skeleton-container {
  padding: 2rem;
}

.skeleton {
  background: linear-gradient(90deg, #1e293b 25%, #334155 50%, #1e293b 75%);
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
  border-radius: 4px;
}

.skeleton-league {
  height: 20px;
  width: 120px;
  margin: 0 auto 1.5rem;
}

.skeleton-logo {
  width: 80px;
  height: 80px;
  border-radius: 50%;
}

.skeleton-text {
  height: 24px;
  width: 100px;
  margin-top: 0.75rem;
}

.skeleton-score {
  height: 48px;
  width: 120px;
}

@keyframes shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

/* 响应式 */
@media (max-width: 640px) {
  .match-teams-header {
    flex-direction: column;
    gap: 1.5rem;
  }
  
  .team-logo-large {
    width: 60px;
    height: 60px;
  }
  
  .score {
    font-size: 2rem;
  }
}
</style>
