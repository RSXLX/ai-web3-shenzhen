<template>
  <div v-if="visible" class="modal-overlay" @click.self="$emit('close')">
    <div class="match-modal">
      <button class="modal-close-btn" @click="$emit('close')">×</button>
      <div class="match-modal-header">
        <h2 class="match-modal-title">{{ match?.MATCHUP }}</h2>
        <div class="match-modal-subtitle">
          <span>{{ match?.GAME_DATE }}</span>
          <span class="match-wl" :class="match?.WL === 'W' ? 'win' : 'loss'">{{ match?.WL }}</span>
        </div>
      </div>

      <div class="match-stats-scroll">
        <div class="match-stats-grid">
          <!-- 基本信息 -->
          <div class="stat-group">
            <h3 class="stat-group-title">{{ t('common.general') || '基本信息' }}</h3>
            <div class="stat-item"><span class="label">Season ID</span><span class="value">{{ match?.SEASON_ID }}</span></div>
            <div class="stat-item"><span class="label">Game ID</span><span class="value">{{ match?.Game_ID }}</span></div>
            <div class="stat-item"><span class="label">Team ID</span><span class="value">{{ match?.Team_ID }}</span></div>
            <div class="stat-item"><span class="label">MIN</span><span class="value">{{ match?.MIN }}</span></div>
            <div class="stat-item"><span class="label">PTS</span><span class="value highlight">{{ match?.PTS }}</span></div>
            <div class="stat-item"><span class="label">+/-</span><span class="value">{{ match?.PLUS_MINUS }}</span></div>
          </div>

          <!-- 投篮数据 -->
          <div class="stat-group">
            <h3 class="stat-group-title">{{ t('common.shooting') || '投篮数据' }}</h3>
            <div class="stat-item"><span class="label">FGM</span><span class="value">{{ match?.FGM }}</span></div>
            <div class="stat-item"><span class="label">FGA</span><span class="value">{{ match?.FGA }}</span></div>
            <div class="stat-item"><span class="label">FG%</span><span class="value">{{ formatPercent(match?.FG_PCT) }}</span></div>
            <div class="stat-item"><span class="label">3PM</span><span class="value">{{ match?.FG3M }}</span></div>
            <div class="stat-item"><span class="label">3PA</span><span class="value">{{ match?.FG3A }}</span></div>
            <div class="stat-item"><span class="label">3P%</span><span class="value">{{ formatPercent(match?.FG3_PCT) }}</span></div>
            <div class="stat-item"><span class="label">FTM</span><span class="value">{{ match?.FTM }}</span></div>
            <div class="stat-item"><span class="label">FTA</span><span class="value">{{ match?.FTA }}</span></div>
            <div class="stat-item"><span class="label">FT%</span><span class="value">{{ formatPercent(match?.FT_PCT) }}</span></div>
          </div>

          <!-- 其他数据 -->
          <div class="stat-group">
            <h3 class="stat-group-title">{{ t('common.other') || '其他数据' }}</h3>
            <div class="stat-item"><span class="label">OREB</span><span class="value">{{ match?.OREB }}</span></div>
            <div class="stat-item"><span class="label">DREB</span><span class="value">{{ match?.DREB }}</span></div>
            <div class="stat-item"><span class="label">REB</span><span class="value">{{ match?.REB }}</span></div>
            <div class="stat-item"><span class="label">AST</span><span class="value">{{ match?.AST }}</span></div>
            <div class="stat-item"><span class="label">STL</span><span class="value">{{ match?.STL }}</span></div>
            <div class="stat-item"><span class="label">BLK</span><span class="value">{{ match?.BLK }}</span></div>
            <div class="stat-item"><span class="label">TOV</span><span class="value">{{ match?.TOV }}</span></div>
            <div class="stat-item"><span class="label">PF</span><span class="value">{{ match?.PF }}</span></div>
            <div class="stat-item"><span class="label">Video</span><span class="value">{{ match?.VIDEO_AVAILABLE ? 'Yes' : 'No' }}</span></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

interface MatchStats {
  MATCHUP?: string;
  GAME_DATE?: string;
  WL?: 'W' | 'L';
  SEASON_ID?: string;
  Game_ID?: string;
  Team_ID?: string;
  MIN?: number;
  PTS?: number;
  PLUS_MINUS?: number;
  FGM?: number;
  FGA?: number;
  FG_PCT?: number;
  FG3M?: number;
  FG3A?: number;
  FG3_PCT?: number;
  FTM?: number;
  FTA?: number;
  FT_PCT?: number;
  OREB?: number;
  DREB?: number;
  REB?: number;
  AST?: number;
  STL?: number;
  BLK?: number;
  TOV?: number;
  PF?: number;
  VIDEO_AVAILABLE?: boolean;
}

defineProps<{
  visible: boolean;
  match: MatchStats | null;
}>();

defineEmits<{
  (e: 'close'): void;
}>();

function formatPercent(val?: number): string {
  if (val === undefined || val === null) return '--';
  return `${(val * 100).toFixed(1)}%`;
}
</script>

<style scoped>
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  backdrop-filter: blur(4px);
}

.match-modal {
  background: linear-gradient(145deg, var(--bg-card, #141517), var(--bg-app, #0A0B0C));
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 16px;
  width: 90%;
  max-width: 600px;
  max-height: 80vh;
  position: relative;
  display: flex;
  flex-direction: column;
  animation: modalFadeIn 0.2s ease;
}

@keyframes modalFadeIn {
  from {
    opacity: 0;
    transform: scale(0.95);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

.modal-close-btn {
  position: absolute;
  top: 1rem;
  right: 1rem;
  background: none;
  border: none;
  color: var(--text-secondary, #9AA0A6);
  font-size: 1.5rem;
  cursor: pointer;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
  z-index: 1;
}

.modal-close-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  color: var(--text-primary, #FFFFFF);
}

.match-modal-header {
  padding: 1.5rem 2rem;
  border-bottom: 1px solid var(--border-main, #2D2E30);
}

.match-modal-title {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary, #FFFFFF);
  margin: 0 0 0.5rem;
}

.match-modal-subtitle {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-size: 0.9rem;
  color: var(--text-secondary, #9AA0A6);
}

.match-wl {
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
}

.match-wl.win {
  background: rgba(34, 197, 94, 0.15);
  color: #22C55E;
}

.match-wl.loss {
  background: rgba(239, 68, 68, 0.15);
  color: #EF4444;
}

.match-stats-scroll {
  padding: 1.5rem 2rem;
  overflow-y: auto;
  flex: 1;
}

.match-stats-grid {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.stat-group {
  background: var(--bg-app, #0A0B0C);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 10px;
  padding: 1rem;
}

.stat-group-title {
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--color-brand, #DD9656);
  margin: 0 0 0.75rem;
  padding-bottom: 0.5rem;
  border-bottom: 1px solid var(--border-main, #2D2E30);
}

.stat-item {
  display: flex;
  justify-content: space-between;
  padding: 0.5rem 0;
  border-bottom: 1px solid rgba(45, 46, 48, 0.5);
}

.stat-item:last-child {
  border-bottom: none;
}

.stat-item .label {
  font-size: 0.85rem;
  color: var(--text-secondary, #9AA0A6);
}

.stat-item .value {
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--text-primary, #FFFFFF);
}

.stat-item .value.highlight {
  color: var(--color-brand, #DD9656);
  font-size: 1rem;
}
</style>
