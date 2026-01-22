<template>
  <div class="checkin-button-wrapper">
    <button 
      class="checkin-btn"
      :class="buttonClass"
      :disabled="disabled"
      @click="handleClick"
    >
      <span class="btn-icon">{{ buttonIcon }}</span>
      <span class="btn-text">{{ buttonText }}</span>
      <span v-if="showStreak && currentStreak > 0" class="streak-badge">
        🔥{{ currentStreak }}
      </span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useRewardsStore } from '../stores/rewards';
import { useUserStore } from '../stores/user';

// Props
interface Props {
  showStreak?: boolean;
  compact?: boolean;
  navigateOnClick?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  showStreak: true,
  compact: false,
  navigateOnClick: true,
});

// Stores & Router
const rewardsStore = useRewardsStore();
const userStore = useUserStore();
const router = useRouter();

// 计算属性
const isLoggedIn = computed(() => userStore.isLoggedIn);
const loading = computed(() => rewardsStore.loading);
const claiming = computed(() => rewardsStore.claiming);
const canCheckin = computed(() => rewardsStore.canCheckin);
const checkedToday = computed(() => rewardsStore.checkedToday);
const claimedToday = computed(() => rewardsStore.claimedToday);
const canClaim = computed(() => rewardsStore.canClaim);
const currentStreak = computed(() => rewardsStore.currentStreak);

const disabled = computed(() => {
  if (!isLoggedIn.value) return false;
  if (loading.value || claiming.value) return true;
  if (claimedToday.value) return true;
  return false;
});

const buttonClass = computed(() => ({
  'compact': props.compact,
  'loading': loading.value || claiming.value,
  'can-checkin': !checkedToday.value && isLoggedIn.value,
  'can-claim': canClaim.value,
  'checked': checkedToday.value && !canClaim.value,
  'done': claimedToday.value,
  'not-logged': !isLoggedIn.value,
}));

const buttonIcon = computed(() => {
  if (!isLoggedIn.value) return '🎁';
  if (loading.value || claiming.value) return '⏳';
  if (claimedToday.value) return '✓';
  if (canClaim.value) return '🎁';
  if (checkedToday.value) return '✓';
  return '✨';
});

const buttonText = computed(() => {
  if (props.compact) return '';
  if (!isLoggedIn.value) return '签到';
  if (loading.value) return '签到中...';
  if (claiming.value) return '领取中...';
  if (claimedToday.value) return '已完成';
  if (canClaim.value) return '领取';
  if (checkedToday.value) return '已签到';
  return '签到';
});

// 方法
async function handleClick() {
  if (!isLoggedIn.value) {
    // 跳转到签到页面
    router.push('/rewards');
    return;
  }

  if (props.navigateOnClick && (claimedToday.value || (checkedToday.value && !canClaim.value))) {
    router.push('/rewards');
    return;
  }

  try {
    if (canClaim.value) {
      await rewardsStore.claimReward();
    } else if (canCheckin.value) {
      await rewardsStore.doCheckin();
    } else {
      router.push('/rewards');
    }
  } catch (e) {
    console.error('签到/领取失败:', e);
  }
}

// 生命周期
onMounted(async () => {
  if (isLoggedIn.value && !rewardsStore.status) {
    await rewardsStore.loadStatus();
  }
});
</script>

<style scoped>
.checkin-button-wrapper {
  display: inline-block;
}

.checkin-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  border: none;
  border-radius: 0.5rem;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s;
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  color: white;
  box-shadow: 0 2px 8px rgba(59, 130, 246, 0.3);
}

.checkin-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(59, 130, 246, 0.4);
}

.checkin-btn:disabled {
  opacity: 0.7;
  cursor: not-allowed;
  transform: none;
}

.checkin-btn.compact {
  padding: 0.5rem;
  border-radius: 50%;
  width: 2.5rem;
  height: 2.5rem;
  justify-content: center;
}

.checkin-btn.can-checkin {
  animation: glow 2s ease-in-out infinite;
}

.checkin-btn.can-claim {
  background: linear-gradient(135deg, #f59e0b, #d97706);
  box-shadow: 0 2px 8px rgba(245, 158, 11, 0.3);
  animation: pulse 1.5s ease-in-out infinite;
}

.checkin-btn.checked {
  background: linear-gradient(135deg, #10b981, #059669);
  box-shadow: 0 2px 8px rgba(16, 185, 129, 0.3);
}

.checkin-btn.done {
  background: linear-gradient(135deg, #6b7280, #4b5563);
  box-shadow: none;
}

.checkin-btn.not-logged {
  background: linear-gradient(135deg, #8b5cf6, #7c3aed);
}

@keyframes glow {
  0%, 100% { box-shadow: 0 2px 8px rgba(59, 130, 246, 0.3); }
  50% { box-shadow: 0 2px 16px rgba(59, 130, 246, 0.5); }
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.8; }
}

.btn-icon {
  font-size: 1rem;
}

.btn-text {
  white-space: nowrap;
}

.streak-badge {
  background: rgba(0, 0, 0, 0.2);
  padding: 0.125rem 0.375rem;
  border-radius: 0.25rem;
  font-size: 0.75rem;
  font-weight: 700;
}

/* Compact 模式下隐藏文本 */
.checkin-btn.compact .btn-text,
.checkin-btn.compact .streak-badge {
  display: none;
}
</style>
