<template>
  <div class="content-tabs">
    <!-- 标签导航 -->
    <div class="tabs-header">
      <button
        v-for="tab in tabs"
        :key="tab.key"
        class="tab-btn"
        :class="{ active: modelValue === tab.key }"
        @click="selectTab(tab.key)"
      >
        {{ tab.label }}
        <span v-if="tab.badge" class="tab-badge" :class="tab.badgeType">{{ tab.badge }}</span>
      </button>
      
      <!-- 活跃指示器 -->
      <div class="active-indicator" :style="indicatorStyle"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, nextTick } from 'vue';

// Types
interface Tab {
  key: string;
  label: string;
  badge?: string;
  badgeType?: 'live' | 'beta' | 'new';
}

// Props
const props = defineProps<{
  tabs: Tab[];
  modelValue: string;
}>();

// Events
const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
}>();

// 标签按钮引用
const indicatorLeft = ref(0);
const indicatorWidth = ref(0);

// 计算指示器样式
const indicatorStyle = computed(() => ({
  left: `${indicatorLeft.value}px`,
  width: `${indicatorWidth.value}px`
}));

// 选择标签
function selectTab(key: string) {
  emit('update:modelValue', key);
}

// 更新指示器位置
function updateIndicator() {
  nextTick(() => {
    const activeIndex = props.tabs.findIndex(t => t.key === props.modelValue);
    const buttons = document.querySelectorAll('.content-tabs .tab-btn');
    if (buttons[activeIndex]) {
      const btn = buttons[activeIndex] as HTMLElement;
      indicatorLeft.value = btn.offsetLeft;
      indicatorWidth.value = btn.offsetWidth;
    }
  });
}

// 监听选中变化
watch(() => props.modelValue, updateIndicator);

onMounted(() => {
  updateIndicator();
  // 监听窗口大小变化
  window.addEventListener('resize', updateIndicator);
});
</script>

<style scoped>
.content-tabs {
  margin-bottom: 1.5rem;
}

.tabs-header {
  display: flex;
  gap: 0.5rem;
  position: relative;
  padding-bottom: 2px;
  border-bottom: 1px solid var(--border-main, #2D2E30);
}

.tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  background: transparent;
  border: none;
  color: var(--text-secondary, #9AA0A6);
  font-size: 0.9375rem;
  font-weight: 500;
  cursor: pointer;
  transition: color 0.2s ease;
  position: relative;
}

.tab-btn:hover {
  color: var(--text-primary, #FFFFFF);
}

.tab-btn.active {
  color: var(--color-warning, #F59E0B);
}

.tab-badge {
  padding: 0.125rem 0.5rem;
  border-radius: var(--border-radius-full, 9999px);
  font-size: 0.625rem;
  font-weight: 600;
  text-transform: uppercase;
}

.tab-badge.live {
  background: rgba(239, 68, 68, 0.15);
  color: #EF4444;
}

.tab-badge.beta {
  background: rgba(139, 92, 246, 0.15);
  color: #8B5CF6;
}

.tab-badge.new {
  background: var(--color-brand-bg, rgba(221, 150, 86, 0.1));
  color: var(--color-brand, #DD9656);
}

/* 活跃指示器 - 金色下划线 */
.active-indicator {
  position: absolute;
  bottom: 0;
  height: 2px;
  background: var(--color-warning, #F59E0B);
  transition: left 0.3s ease, width 0.3s ease;
  border-radius: 1px;
}

/* 响应式 */
@media (max-width: 640px) {
  .tabs-header {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
  }
  
  .tabs-header::-webkit-scrollbar {
    display: none;
  }
  
  .tab-btn {
    white-space: nowrap;
    padding: 0.625rem 0.875rem;
    font-size: 0.875rem;
  }
}
</style>
