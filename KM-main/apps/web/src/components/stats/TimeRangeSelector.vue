<template>
  <div class="time-range-selector">
    <button
      v-for="range in ranges"
      :key="range.key"
      class="time-range-btn"
      :class="{ active: modelValue === range.key }"
      @click="emit('update:modelValue', range.key)"
    >
      {{ range.label }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';

interface Range {
  key: string;
  label: string;
}

interface Props {
  modelValue: string;
  ranges?: Range[];
}

const { t } = useI18n();

const props = withDefaults(defineProps<Props>(), {
  ranges: () => [
    { key: 'today', label: '' },
    { key: 'week', label: '' },
    { key: 'month', label: '' },
    { key: 'year', label: '' },
    { key: 'allTime', label: '' },
  ],
});

// 使用计算属性填充默认标签
const ranges = props.ranges.map(range => ({
  ...range,
  label: range.label || t(`stats.${range.key}`),
}));

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
}>();
</script>

<style scoped>
.time-range-selector {
  display: flex;
  gap: 0.5rem;
  justify-content: center;
  margin-bottom: 1.5rem;
  flex-wrap: wrap;
}

.time-range-btn {
  background: transparent;
  border: 1px solid var(--border-main);
  color: var(--text-secondary);
  padding: 0.5rem 1rem;
  border-radius: var(--border-radius-full, 9999px);
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.time-range-btn:hover {
  border-color: var(--border-hover);
  color: var(--text-primary);
}

.time-range-btn.active {
  background: var(--color-brand);
  border-color: var(--color-brand);
  color: var(--text-inverse, #ffffff);
}
</style>
