<template>
  <details class="matchup-section-collapse">
    <summary class="collapse-header">
      <span>📊 {{ t('common.historicalMatchups') || '历史对阵' }}</span>
      <span class="collapse-icon">▼</span>
    </summary>
    <div class="matchup-section">
      <!-- 主队历史 -->
      <div class="history-matches">
        <h4 class="subsection-title">{{ homeTeamName }} {{ t('common.recentRecord') || '近期战绩' }}</h4>
        <div class="match-list">
          <div 
            v-for="match in homeTeamHistory" 
            :key="match.id || match.Game_ID" 
            class="history-match-card"
            @click="$emit('match-click', match)"
          >
            <div class="match-pts">{{ match.PTS }} PTS</div>
            <div class="match-result">
              <span>{{ match.MATCHUP }}</span>
              <span class="match-wl" :class="match.WL === 'W' ? 'win' : 'loss'">{{ match.WL }}</span>
            </div>
            <div class="match-date">{{ match.GAME_DATE }}</div>
          </div>
          <div v-if="!homeTeamHistory || homeTeamHistory.length === 0" class="no-matches">
            {{ t('common.noHistoryData') || '暂无数据' }}
          </div>
        </div>
      </div>

      <!-- 客队历史 -->
      <div class="history-matches">
        <h4 class="subsection-title">{{ awayTeamName }} {{ t('common.recentRecord') || '近期战绩' }}</h4>
        <div class="match-list">
          <div 
            v-for="match in awayTeamHistory" 
            :key="match.id || match.Game_ID" 
            class="history-match-card"
            @click="$emit('match-click', match)"
          >
            <div class="match-pts">{{ match.PTS }} PTS</div>
            <div class="match-result">
              <span>{{ match.MATCHUP }}</span>
              <span class="match-wl" :class="match.WL === 'W' ? 'win' : 'loss'">{{ match.WL }}</span>
            </div>
            <div class="match-date">{{ match.GAME_DATE }}</div>
          </div>
          <div v-if="!awayTeamHistory || awayTeamHistory.length === 0" class="no-matches">
            {{ t('common.noHistoryData') || '暂无数据' }}
          </div>
        </div>
      </div>
    </div>
  </details>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

interface HistoryMatch {
  id?: string;
  Game_ID?: string;
  PTS: number;
  MATCHUP: string;
  WL: 'W' | 'L';
  GAME_DATE: string;
}

defineProps<{
  homeTeamName: string;
  awayTeamName: string;
  homeTeamHistory: HistoryMatch[];
  awayTeamHistory: HistoryMatch[];
}>();

defineEmits<{
  (e: 'match-click', match: HistoryMatch): void;
}>();
</script>

<style scoped>
.matchup-section-collapse {
  margin-top: 2rem;
}

.collapse-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  background: linear-gradient(145deg, var(--bg-card, #141517), var(--bg-app, #0A0B0C));
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 12px;
  cursor: pointer;
  font-size: 1.1rem;
  font-weight: 600;
  color: var(--text-primary, #FFFFFF);
  list-style: none;
  transition: all 0.2s;
}

.collapse-header::-webkit-details-marker {
  display: none;
}

.collapse-header:hover {
  border-color: var(--color-brand, #DD9656);
}

.collapse-icon {
  transition: transform 0.3s;
  color: var(--text-secondary, #9AA0A6);
}

.matchup-section-collapse[open] .collapse-icon {
  transform: rotate(180deg);
}

.matchup-section-collapse[open] .collapse-header {
  border-radius: 12px 12px 0 0;
  border-bottom: none;
}

.matchup-section {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1.5rem;
  padding: 1.5rem;
  background: linear-gradient(145deg, var(--bg-card, #141517), var(--bg-app, #0A0B0C));
  border: 1px solid var(--border-main, #2D2E30);
  border-top: none;
  border-radius: 0 0 12px 12px;
}

.history-matches {
  background: var(--bg-app, #0A0B0C);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 10px;
  padding: 1rem;
}

.subsection-title {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-secondary, #9AA0A6);
  margin-bottom: 1rem;
  padding-bottom: 0.5rem;
  border-bottom: 1px solid var(--border-main, #2D2E30);
}

.match-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  max-height: 300px;
  overflow-y: auto;
}

.history-match-card {
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 8px;
  padding: 0.875rem;
  cursor: pointer;
  transition: all 0.2s;
}

.history-match-card:hover {
  border-color: var(--color-brand, #DD9656);
  transform: translateX(4px);
}

.match-pts {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--color-brand, #DD9656);
  margin-bottom: 0.375rem;
}

.match-result {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.9rem;
  color: var(--text-primary, #FFFFFF);
  margin-bottom: 0.375rem;
}

.match-wl {
  padding: 0.125rem 0.375rem;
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

.match-date {
  font-size: 0.8rem;
  color: var(--text-tertiary, #5F6368);
}

.no-matches {
  text-align: center;
  color: var(--text-tertiary, #5F6368);
  padding: 1rem;
}

@media (max-width: 768px) {
  .matchup-section {
    grid-template-columns: 1fr;
  }
}
</style>
