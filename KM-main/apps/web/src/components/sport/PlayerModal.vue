<template>
  <div v-if="visible" class="modal-overlay" @click.self="$emit('close')">
    <div class="player-modal">
      <button class="modal-close-btn" @click="$emit('close')">×</button>
      <div class="player-modal-content">
        <div class="player-avatar">
          <div class="avatar-circle">
            {{ player?.name?.charAt(0) }}
            <img 
              v-if="player?.id"
              :src="`https://cdn.nba.com/headshots/nba/latest/1040x760/${player.id}.png`"
              @error="handleImageError"
              class="avatar-img"
            />
          </div>
        </div>
        <h2 class="player-modal-name">{{ player?.name }}</h2>
        <div class="player-modal-team">{{ teamName }}</div>

        <div class="player-details-grid">
          <div class="detail-item">
            <span class="detail-label">{{ t('common.age') }}</span>
            <span class="detail-value">{{ player?.age || '--' }}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">{{ t('common.nationality') }}</span>
            <span class="detail-value">{{ player?.nationality || '--' }}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">{{ t('common.position') }}</span>
            <span class="detail-value">{{ player?.position || '--' }}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">{{ t('common.height') }}</span>
            <span class="detail-value">{{ player?.height || '--' }}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">{{ t('common.weight') }}</span>
            <span class="detail-value">{{ player?.weight || '--' }}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">{{ t('common.number') }}</span>
            <span class="detail-value">#{{ player?.number || '--' }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

interface Player {
  id?: string | number;
  name?: string;
  age?: number | string;
  nationality?: string;
  position?: string;
  height?: string;
  weight?: string;
  number?: string | number;
}

defineProps<{
  visible: boolean;
  player: Player | null;
  teamName: string;
}>();

defineEmits<{
  (e: 'close'): void;
}>();

function handleImageError(e: Event) {
  const img = e.target as HTMLImageElement;
  img.style.display = 'none';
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

.player-modal {
  background: linear-gradient(145deg, var(--bg-card, #141517), var(--bg-app, #0A0B0C));
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 16px;
  padding: 2rem;
  width: 90%;
  max-width: 400px;
  position: relative;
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
}

.modal-close-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  color: var(--text-primary, #FFFFFF);
}

.player-modal-content {
  text-align: center;
}

.player-avatar {
  margin-bottom: 1rem;
}

.avatar-circle {
  width: 100px;
  height: 100px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--color-brand, #DD9656), #8F5524);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2rem;
  font-weight: 700;
  color: #FFFFFF;
  margin: 0 auto;
  position: relative;
  overflow: hidden;
  box-shadow: 0 4px 20px rgba(221, 150, 86, 0.4);
}

.avatar-img {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.player-modal-name {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-primary, #FFFFFF);
  margin: 0 0 0.5rem;
}

.player-modal-team {
  font-size: 0.9rem;
  color: var(--color-brand, #DD9656);
  margin-bottom: 1.5rem;
}

.player-details-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1rem;
}

.detail-item {
  background: var(--bg-app, #0A0B0C);
  border: 1px solid var(--border-main, #2D2E30);
  border-radius: 8px;
  padding: 0.75rem;
  text-align: center;
}

.detail-label {
  display: block;
  font-size: 0.75rem;
  color: var(--text-tertiary, #5F6368);
  margin-bottom: 0.25rem;
}

.detail-value {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary, #FFFFFF);
}
</style>
