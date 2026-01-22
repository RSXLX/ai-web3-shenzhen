<template>
  <div class="team-detail-card">
    <h3 class="section-title">{{ teamName }} ({{ isHome ? t('common.home') : t('common.away') }})</h3>

    <h4 class="subsection-title">{{ t('common.lineup') }}</h4>
    <div class="lineup-grid">
      <div 
        v-for="player in players" 
        :key="player.id" 
        class="player-card"
        @click="$emit('player-click', player)"
      >
        <div class="player-avatar-small">
          {{ player.name.charAt(0) }}
          <img 
            :src="`https://cdn.nba.com/headshots/nba/latest/1040x760/${player.id}.png`"
            @error="handleImageError"
            class="player-avatar-img"
          />
        </div>
        <div class="player-number">#{{ player.number }}</div>
        <div class="player-name">{{ player.name }}</div>
        <div class="player-position">{{ player.position }}</div>
      </div>
      <div v-if="!players || players.length === 0" class="no-players">
        {{ t('common.noPlayersData') || '暂无阵容数据' }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

// Props
interface Player {
  id: string | number;
  name: string;
  number: string | number;
  position: string;
}

defineProps<{
  teamName: string;
  isHome: boolean;
  players: Player[];
}>();

// Events
defineEmits<{
  (e: 'player-click', player: Player): void;
}>();

function handleImageError(e: Event) {
  const img = e.target as HTMLImageElement;
  img.style.display = 'none';
}
</script>

<style scoped>
.team-detail-card {
  background: linear-gradient(145deg, var(--bg-card, #141517), var(--bg-app, #0A0B0C));
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 12px;
  padding: 1.5rem;
}

.section-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-primary, #FFFFFF);
  margin-bottom: 1.5rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--border-main, #2D2E30);
}

.subsection-title {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-secondary, #9AA0A6);
  margin: 1rem 0;
}

.lineup-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
  gap: 0.75rem;
}

.player-card {
  background-color: var(--bg-app, #0A0B0C);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 8px;
  padding: 0.875rem;
  text-align: center;
  transition: all 0.2s;
  cursor: pointer;
}

.player-card:hover {
  border-color: var(--color-brand, #DD9656);
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(221, 150, 86, 0.2);
}

.player-avatar-small {
  width: 50px;
  height: 50px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--color-brand, #DD9656), #8F5524);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.2rem;
  font-weight: 700;
  color: #FFFFFF;
  margin: 0 auto 0.5rem;
  position: relative;
  overflow: hidden;
  box-shadow: 0 2px 8px rgba(221, 150, 86, 0.3);
  transition: all 0.2s;
}

.player-card:hover .player-avatar-small {
  transform: scale(1.1);
  box-shadow: 0 4px 16px rgba(221, 150, 86, 0.5);
}

.player-avatar-img {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 50%;
}

.player-number {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--color-brand, #DD9656);
  margin-bottom: 0.25rem;
}

.player-name {
  font-size: 0.85rem;
  color: var(--text-primary, #FFFFFF);
  margin-bottom: 0.25rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.player-position {
  font-size: 0.75rem;
  color: var(--text-tertiary, #5F6368);
  text-transform: uppercase;
}

.no-players {
  grid-column: 1 / -1;
  text-align: center;
  color: var(--text-tertiary, #5F6368);
  padding: 2rem;
}
</style>
