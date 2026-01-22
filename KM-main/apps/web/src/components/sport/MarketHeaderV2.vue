<template>
  <div class="market-header">
    <!-- 面包屑导航 -->
    <nav class="breadcrumb">
      <button class="back-btn" @click="goBack">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M19 12H5M12 19l-7-7 7-7" />
        </svg>
        <span>{{ t('common.back') || '返回' }} {{ league }}</span>
      </button>
    </nav>

    <!-- 队伍对阵卡片 -->
    <div class="matchup-card">
      <!-- 主队 -->
      <div class="team-side home">
        <div class="team-logo">
          <img 
            v-if="homeTeamShort"
            :src="`https://cdn.nba.com/logos/nba/${homeTeamId}/primary/L/logo.svg`"
            @error="handleLogoError"
            alt=""
          />
          <span class="logo-fallback">{{ homeTeamShort }}</span>
        </div>
        <span class="team-name">{{ homeTeamName }}</span>
      </div>

      <!-- 中间比分区域 -->
      <div class="score-center">
        <div class="score-display">
          <span class="score home" :class="{ winner: homeScore > awayScore }">{{ homeScore }}</span>
          <span class="score-divider">:</span>
          <span class="score away" :class="{ winner: awayScore > homeScore }">{{ awayScore }}</span>
        </div>
        
        <div class="match-status" :class="status">
          <template v-if="status === 'live'">
            <span class="status-dot"></span>
            <span>LIVE · {{ period }}</span>
          </template>
          <template v-else-if="status === 'finished'">
            <span>{{ t('sport.final') || 'FINAL' }}</span>
          </template>
          <template v-else>
            <span>{{ matchTime }}</span>
          </template>
        </div>

        <div class="market-volume">
          <span class="volume-icon">📊</span>
          <span class="volume-value">{{ formatVolume(volume) }} Vol.</span>
        </div>
      </div>

      <!-- 客队 -->
      <div class="team-side away">
        <div class="team-logo">
          <img 
            v-if="awayTeamShort"
            :src="`https://cdn.nba.com/logos/nba/${awayTeamId}/primary/L/logo.svg`"
            @error="handleLogoError"
            alt=""
          />
          <span class="logo-fallback">{{ awayTeamShort }}</span>
        </div>
        <span class="team-name">{{ awayTeamName }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
const router = useRouter();

// Props
defineProps<{
  league: string;
  homeTeamName: string;
  awayTeamName: string;
  homeTeamShort?: string;
  awayTeamShort?: string;
  homeTeamId?: number;
  awayTeamId?: number;
  homeScore: number;
  awayScore: number;
  status: 'upcoming' | 'live' | 'finished';
  period?: string;
  matchTime?: string;
  volume?: number;
}>();

// 返回上一页
function goBack() {
  router.back();
}

// 处理 Logo 加载失败
function handleLogoError(e: Event) {
  const img = e.target as HTMLImageElement;
  img.style.display = 'none';
}

// 格式化交易量
function formatVolume(volume?: number): string {
  if (!volume) return '$0';
  if (volume >= 1000000) {
    return `$${(volume / 1000000).toFixed(1)}M`;
  } else if (volume >= 1000) {
    return `$${(volume / 1000).toFixed(1)}K`;
  }
  return `$${volume}`;
}
</script>

<style scoped>
.market-header {
  /* 间距由父组件控制 */
}

/* 面包屑导航 */
.breadcrumb {
  margin-bottom: 1rem;
}

.back-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  background: transparent;
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: var(--border-radius, 8px);
  color: var(--text-secondary, #9AA0A6);
  font-size: 0.875rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.back-btn:hover {
  background: var(--bg-card-hover, #1A1C1E);
  border-color: var(--border-hover, #3D3E40);
  color: var(--text-primary, #FFFFFF);
}

.back-btn svg {
  width: 16px;
  height: 16px;
}

/* 队伍对阵卡片 */
.matchup-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.5rem 2rem;
  background: var(--bg-card, #141517);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: var(--border-radius-lg, 12px);
}

.team-side {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  min-width: 120px;
}

.team-logo {
  width: 64px;
  height: 64px;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-tertiary, #1E2023);
  border-radius: var(--border-radius, 8px);
  overflow: hidden;
}

.team-logo img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  position: absolute;
  top: 0;
  left: 0;
}

.logo-fallback {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-secondary, #9AA0A6);
}

.team-name {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary, #FFFFFF);
  text-align: center;
}

/* 中间比分区域 */
.score-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}

.score-display {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.score {
  font-size: 2.5rem;
  font-weight: 700;
  color: var(--text-primary, #FFFFFF);
  min-width: 60px;
  text-align: center;
}

.score.winner {
  color: var(--color-yes, #22C55E);
}

.score-divider {
  font-size: 2rem;
  color: var(--text-tertiary, #5F6368);
}

.match-status {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.75rem;
  border-radius: var(--border-radius-full, 9999px);
  font-size: 0.75rem;
  font-weight: 600;
}

.match-status.live {
  background: rgba(239, 68, 68, 0.15);
  color: #EF4444;
}

.match-status.live .status-dot {
  width: 6px;
  height: 6px;
  background: #EF4444;
  border-radius: 50%;
  animation: pulse-dot 1.5s infinite;
}

.match-status.finished {
  background: var(--color-success-bg, rgba(34, 197, 94, 0.15));
  color: var(--color-success, #22C55E);
}

.match-status.upcoming {
  background: var(--bg-tertiary, #1E2023);
  color: var(--text-secondary, #9AA0A6);
}

@keyframes pulse-dot {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}

.market-volume {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.8125rem;
  color: var(--text-tertiary, #5F6368);
}

.volume-icon {
  font-size: 0.875rem;
}

/* 响应式 */
@media (max-width: 640px) {
  .matchup-card {
    flex-direction: column;
    gap: 1.5rem;
    padding: 1.25rem;
  }

  .team-side {
    flex-direction: row;
    min-width: auto;
  }

  .team-logo {
    width: 48px;
    height: 48px;
  }

  .score {
    font-size: 2rem;
  }
}
</style>
