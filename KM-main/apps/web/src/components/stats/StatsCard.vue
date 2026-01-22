<template>
  <div class="stat-card" :class="[variant]">
    <div class="stat-icon">{{ icon }}</div>
    <div class="stat-content">
      <div class="stat-label">{{ label }}</div>
      <div class="stat-value">{{ value }}</div>
      <div v-if="change" class="stat-change" :class="changeClass">{{ change }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

interface Props {
  icon: string;
  label: string;
  value: string;
  change?: string;
  variant?: 'profit' | 'loss' | 'neutral';
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'neutral',
});

const changeClass = computed(() => {
  if (!props.change) return '';
  if (props.change.startsWith('+')) return 'positive';
  if (props.change.startsWith('-')) return 'negative';
  return '';
});
</script>

<style scoped>
.stat-card {
  background: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: var(--border-radius-lg, 12px);
  padding: 1.5rem;
  display: flex;
  align-items: center;
  gap: 1rem;
  transition: all 0.2s ease;
}

.stat-card:hover {
  border-color: var(--border-hover);
  transform: translateY(-2px);
  box-shadow: var(--shadow-md);
}

.stat-card.profit {
  border-color: var(--color-positive);
}

.stat-card.profit:hover {
  box-shadow: 0 4px 12px rgba(34, 197, 94, 0.15);
}

.stat-card.loss {
  border-color: var(--color-negative);
}

.stat-card.loss:hover {
  box-shadow: 0 4px 12px rgba(239, 68, 68, 0.15);
}

.stat-icon {
  font-size: 2rem;
  width: 50px;
  height: 50px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-tertiary);
  border-radius: var(--border-radius, 8px);
  flex-shrink: 0;
}

.stat-content {
  flex: 1;
  min-width: 0;
}

.stat-label {
  font-size: 0.875rem;
  color: var(--text-secondary);
  margin-bottom: 0.25rem;
}

.stat-value {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-primary);
}

.stat-card.profit .stat-value {
  color: var(--color-positive);
}

.stat-card.loss .stat-value {
  color: var(--color-negative);
}

.stat-change {
  font-size: 0.8rem;
  font-weight: 600;
  margin-top: 0.25rem;
}

.stat-change.positive {
  color: var(--color-positive);
}

.stat-change.negative {
  color: var(--color-negative);
}
</style>
