<template>
  <div class="rewards-view">
    <!-- Ambient Background Effects -->
    <div class="ambient-glow glow-1"></div>
    <div class="ambient-glow glow-2"></div>

    <!-- 页面标题 -->
    <div class="page-header">
      <h1 class="page-title">Daily Rewards</h1>
      <p class="page-subtitle">Check in daily to earn KMARK and boost your trading power</p>
    </div>

    <!-- 登录提示 -->
    <div v-if="!isLoggedIn" class="login-prompt glass-panel">
      <div class="login-content">
        <div class="login-icon">🔐</div>
        <h2>Connect to Start</h2>
        <p>Login with your wallet to track your streak and claim rewards</p>
        <button class="btn-primary" @click="handleLogin">Connect Wallet</button>
      </div>
    </div>

    <!-- 已登录内容-->
    <template v-else>
      <!-- 签到卡片 -->
      <div class="checkin-card glass-panel">
        
        <div class="checkin-content">
          <!-- 连签信息 -->
          <div class="streak-section">
            <div class="streak-display">
              <div class="streak-ring" :class="streakBadgeClass">
                <div class="streak-number">{{ currentStreak }}</div>
                <div class="streak-label">DAY STREAK</div>
              </div>
            </div>
            
            <div class="streak-milestone" v-if="streakProgress.nextMilestone">
              <div class="progress-info">
                <span class="progress-text">Next Milestone: <strong>{{ streakProgress.nextBonus }} Boost</strong></span>
                <span class="days-left">{{ streakProgress.daysRemaining }} days left</span>
              </div>
              <div class="progress-bar-track">
                <div class="progress-bar-fill" :style="{ width: streakProgressPercent + '%' }"></div>
              </div>
            </div>
          </div>

          <!-- 奖励展示 -->
          <div class="reward-section">
            <div class="reward-amount-container">
              <div class="reward-amount">
                <span class="amount-value">{{ todayReward }}</span>
                <span class="amount-unit">KMARK</span>
              </div>
              <div class="reward-subtitle">Available Today</div>
            </div>

            <!-- 签到按钮 -->
            <button 
              class="btn-checkin-action"
              :class="checkinButtonClass"
              :disabled="!canCheckin && !canClaim || loading || claiming"
              @click="handleAction"
            >
              <div class="btn-content">
                <span v-if="loading || claiming" class="btn-state">
                  <span class="spinner"></span>
                  {{ claiming ? 'Claiming...' : 'Checking in...' }}
                </span>
                <span v-else-if="claimedToday" class="btn-state done">
                  <span class="icon">✓</span> Claimed
                </span>
                <span v-else-if="checkedToday && canClaim" class="btn-state claim">
                  <span class="icon">🎁</span> Claim Reward
                </span>
                <span v-else-if="checkedToday && claimPolling" class="btn-state processing">
                  Processing...
                </span>
                <span v-else-if="checkedToday" class="btn-state checked">
                  <span class="icon">✓</span> Checked In
                </span>
                <span v-else class="btn-state ready">
                   Check In Now
                </span>
              </div>
              <div class="btn-glow"></div>
            </button>
          </div>
        </div>
      </div>

      <!-- 连签规则 -->
      <div class="rules-section">
        <h3 class="section-title">Streak Bonuses</h3>
        <div class="rules-grid">
          <div class="rule-card" :class="{ active: currentStreak >= 7 }">
            <div class="rule-days">7 Days</div>
            <div class="rule-bonus">+20%</div>
            <div class="rule-desc">Bonus Multiplier</div>
          </div>
          <div class="rule-card" :class="{ active: currentStreak >= 14 }">
            <div class="rule-days">14 Days</div>
            <div class="rule-bonus">+50%</div>
            <div class="rule-desc">Bonus Multiplier</div>
          </div>
          <div class="rule-card" :class="{ active: currentStreak >= 30 }">
            <div class="rule-days">30 Days</div>
            <div class="rule-bonus">+100%</div>
            <div class="rule-desc">Max Bonus</div>
          </div>
        </div>
      </div>

      <!-- 签到日历 -->
      <div class="calendar-section glass-panel">
        <div class="calendar-header">
          <h3 class="section-title">Check-in History</h3>
          <span class="total-stats" v-if="calendar">
            {{ calendar.totalCheckins }} Total Check-ins
          </span>
        </div>
        
        <div class="calendar-grid" v-if="calendar">
          <div 
            v-for="day in calendarDays" 
            :key="day.date"
            class="calendar-day"
            :class="{ 
              'checked': day.checked, 
              'today': day.isToday,
              'future': day.isFuture 
            }"
          >
            <span class="day-number" v-if="!day.checked">{{ day.dayNumber }}</span>
            <div class="day-status" v-if="day.checked">
               <svg viewBox="0 0 24 24" class="check-icon"><polyline points="20 6 9 17 4 12"></polyline></svg>
            </div>
          </div>
        </div>
        <div class="calendar-loading" v-else>
          <span class="spinner"></span>
        </div>
      </div>

    </template>

    <!-- 错误提示 -->
    <div class="error-toast" v-if="error">
      <span class="error-icon">⚠️</span>
      {{ error }}
      <button class="error-close" @click="clearError">×</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue';
import { useRewardsStore } from '../stores/rewards';
import { useUserStore } from '../stores/user';

// Stores
const rewardsStore = useRewardsStore();
const userStore = useUserStore();

// 计算属性
const isLoggedIn = computed(() => userStore.isLoggedIn);
const loading = computed(() => rewardsStore.loading);
const claiming = computed(() => rewardsStore.claiming);
const claimPolling = computed(() => rewardsStore.claimPolling);
const error = computed(() => rewardsStore.error);

const canCheckin = computed(() => rewardsStore.canCheckin);
const checkedToday = computed(() => rewardsStore.checkedToday);
const currentStreak = computed(() => rewardsStore.currentStreak);
const todayReward = computed(() => rewardsStore.todayReward);
const canClaim = computed(() => rewardsStore.canClaim);
const claimedToday = computed(() => rewardsStore.claimedToday);
const streakProgress = computed(() => rewardsStore.streakProgress);
const calendar = computed(() => rewardsStore.calendar);

// 进度条百分比
const streakProgressPercent = computed(() => {
  if (!streakProgress.value.nextMilestone) return 100;
  // 简单的进度估算：总天数 - 剩余天数 / 总天数 ?? 这里简化处理，可以根据具体 Milestone 逻辑优化
  // 假设 nextMilestone 是目标天数 (e.g. 7, 14, 30)
  // 这里暂时用一个 visually pleasing 的 mock 逻辑，或者如果 known currentStreak and next target
  // 实际上 streakProgress.nextBonus 是 string "+20%"
  // 我们根据 currentStreak 算一下
  let nextTarget = 7;
  if (currentStreak.value >= 7) nextTarget = 14;
  if (currentStreak.value >= 14) nextTarget = 30;
  if (currentStreak.value >= 30) return 100;
  
  const prevTarget = nextTarget === 7 ? 0 : (nextTarget === 14 ? 7 : 14);
  const progress = (currentStreak.value - prevTarget) / (nextTarget - prevTarget);
  return Math.min(Math.max(progress * 100, 5), 100);
});

// 连签徽章样式
const streakBadgeClass = computed(() => ({
  'level-1': currentStreak.value >= 7 && currentStreak.value < 14,
  'level-2': currentStreak.value >= 14 && currentStreak.value < 30,
  'level-3': currentStreak.value >= 30,
}));

// 签到按钮样式
const checkinButtonClass = computed(() => ({
  'checked': checkedToday.value && !canClaim.value,
  'can-claim': canClaim.value,
  'done': claimedToday.value,
  'processing': claimPolling.value,
}));

// 生成日历数据（当月）
const calendarDays = computed(() => {
  const days: { date: string; dayNumber: number; checked: boolean; isToday: boolean; isFuture: boolean }[] = [];
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const today = now.getDate();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    days.push({
      date: dateStr,
      dayNumber: d,
      checked: calendar.value?.checkins[dateStr] ?? false,
      isToday: d === today,
      isFuture: d > today,
    });
  }
  return days;
});

// 方法
async function handleLogin() {
  try {
    await userStore.connectAndLogin();
    await rewardsStore.init();
    await rewardsStore.loadCalendar();
  } catch (e) {
    console.error('Login failed:', e);
  }
}

async function handleAction() {
  if (canClaim.value) {
    await rewardsStore.claimReward();
  } else if (canCheckin.value) {
    await rewardsStore.doCheckin();
  }
}

function clearError() {
  rewardsStore.error = '';
}



// 生命周期
onMounted(async () => {
  if (isLoggedIn.value) {
    await rewardsStore.init();
    await rewardsStore.loadCalendar();
  }
});

onUnmounted(() => {
  rewardsStore.cleanup();
});
</script>

<style scoped>
.rewards-view {
  position: relative;
  max-width: 720px;
  margin: 0 auto;
  padding: 3rem 1.5rem;
  color: var(--text-primary);
  font-family: 'Inter', sans-serif;
  min-height: 80vh;
}

/* Ambient Glow Effects - Subtle in light mode, more visible in dark */
.ambient-glow {
  position: fixed;
  border-radius: 50%;
  filter: blur(100px);
  z-index: -1;
  opacity: 0.15;
  pointer-events: none;
}

.glow-1 {
  top: 10%;
  left: 20%;
  width: 400px;
  height: 400px;
  background: radial-gradient(circle, var(--color-brand) 0%, transparent 70%);
}

.glow-2 {
  bottom: 10%;
  right: 10%;
  width: 300px;
  height: 300px;
  background: radial-gradient(circle, var(--color-info) 0%, transparent 70%);
}

/* Page Header */
.page-header {
  text-align: center;
  margin-bottom: 3rem;
  position: relative;
  z-index: 2;
}

.page-title {
  font-size: 2.5rem;
  font-weight: 800;
  margin-bottom: 0.5rem;
  color: var(--text-primary);
  letter-spacing: -0.02em;
}

.page-subtitle {
  color: var(--text-secondary);
  font-size: 1.125rem;
}

/* Glass Panel Utility */
.glass-panel {
  background: var(--bg-card);
  /* Add slight transparency if supported by opacity on the color, but standard var is safe */
  /* For true glass feel without breaking light mode, we can use a very subtle border and shadow */
  border: 1px solid var(--border-main);
  border-radius: 24px;
  box-shadow: var(--shadow-card);
  overflow: hidden;
  transition: transform 0.3s ease, box-shadow 0.3s ease;
  backdrop-filter: blur(10px); /* Works if bg has transparency, but harmless if solid */
}

/* Login Prompt */
.login-prompt {
  text-align: center;
  padding: 4rem 2rem;
}

.login-content {
  max-width: 320px;
  margin: 0 auto;
}

.login-icon {
  font-size: 3.5rem;
  margin-bottom: 1.5rem;
  animation: float 3s ease-in-out infinite;
}

.login-prompt h2 {
  font-size: 1.5rem;
  margin-bottom: 0.75rem;
  font-weight: 700;
  color: var(--text-primary);
}

.login-prompt p {
  color: var(--text-secondary);
  margin-bottom: 2rem;
  line-height: 1.6;
}

/* Check-in Card */
.checkin-card {
  margin-bottom: 2rem;
  padding: 2.5rem;
  /* Use a gradient that respects the theme */
  background: linear-gradient(145deg, var(--bg-card) 0%, var(--bg-tertiary) 100%);
  border: 1px solid var(--border-main);
}

.checkin-content {
  display: flex;
  flex-direction: column;
  gap: 2.5rem;
}

/* Streak Section */
.streak-section {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  align-items: center;
}

.streak-display {
  position: relative;
}

.streak-ring {
  width: 140px;
  height: 140px;
  border-radius: 50%;
  border: 4px solid var(--border-main);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle, var(--color-brand-bg) 0%, transparent 70%);
  position: relative;
  box-shadow: var(--shadow-lg);
}

.streak-ring::before {
  content: '';
  position: absolute;
  inset: -2px;
  border-radius: 50%;
  padding: 2px;
  background: linear-gradient(180deg, var(--color-brand), transparent);
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
}

.streak-number {
  font-size: 3.5rem;
  font-weight: 800;
  line-height: 1;
  color: var(--text-primary);
  text-shadow: var(--shadow-sm);
}

.streak-label {
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--color-brand);
  letter-spacing: 0.1em;
  margin-top: 0.25rem;
}

/* Milestones */
.streak-milestone {
  width: 100%;
  max-width: 400px;
}

.progress-info {
  display: flex;
  justify-content: space-between;
  margin-bottom: 0.5rem;
  font-size: 0.875rem;
}

.progress-text strong {
  color: var(--color-brand);
}

.days-left {
  color: var(--text-secondary);
}

.progress-bar-track {
  height: 6px;
  background: var(--bg-tertiary);
  border-radius: 3px;
  overflow: hidden;
}

.progress-bar-fill {
  height: 100%;
  background: var(--color-brand);
  border-radius: 3px;
  box-shadow: 0 0 10px var(--color-brand-bg);
  transition: width 0.5s cubic-bezier(0.4, 0, 0.2, 1);
}

/* Reward Section */
.reward-section {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.5rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--border-main);
}

.reward-amount-container {
  text-align: center;
}

.amount-value {
  font-size: 3rem;
  font-weight: 800;
  color: var(--color-brand);
}

.amount-unit {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-secondary);
  margin-left: 0.5rem;
}

.reward-subtitle {
  color: var(--text-secondary);
  font-size: 0.875rem;
  margin-top: 0.25rem;
}

/* Action Button */
.btn-checkin-action {
  position: relative;
  width: 100%;
  max-width: 360px;
  height: 60px;
  border: none;
  background: var(--color-brand);
  border-radius: 16px;
  cursor: pointer;
  overflow: hidden;
  transition: all 0.3s ease;
  transform: translateY(0);
  box-shadow: var(--shadow-md);
}

.btn-content {
  position: relative;
  z-index: 2;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.125rem;
  font-weight: 700;
  color: #fff; /* Always white for primary button text */
  gap: 0.5rem;
}

.btn-glow {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent);
  transform: skewX(-20deg) translateX(-150%);
  transition: transform 0.5s;
}

.btn-checkin-action:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: var(--shadow-lg);
  background: var(--color-brand-hover);
}

.btn-checkin-action:hover .btn-glow {
  transform: skewX(-20deg) translateX(150%);
  transition: transform 0.8s ease-in-out;
}

.btn-checkin-action:disabled {
  background: var(--border-main);
  cursor: not-allowed;
  opacity: 0.7;
}

.btn-state.done, .btn-state.checked {
  color: rgba(255, 255, 255, 0.9);
}

.btn-checkin-action.checked {
  background: var(--color-success);
}

.btn-checkin-action.can-claim {
  background: linear-gradient(135deg, var(--color-brand), var(--color-brand-dark));
  animation: pulse 2s infinite;
}

/* Rules Grid */
.rules-section {
  margin-bottom: 2rem;
}

.section-title {
  color: var(--text-primary);
  font-size: 1.25rem;
  font-weight: 700;
  margin-bottom: 1rem;
}

.rules-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
}

.rule-card {
  background: var(--bg-tertiary);
  border: 1px solid var(--border-main);
  border-radius: 16px;
  padding: 1.25rem 1rem;
  text-align: center;
  transition: all 0.3s ease;
}

.rule-card.active {
  background: var(--color-success-bg);
  border-color: var(--color-success);
  box-shadow: 0 0 10px var(--color-success-bg);
}

.rule-days {
  font-size: 0.875rem;
  color: var(--text-secondary);
  margin-bottom: 0.5rem;
}

.rule-bonus {
  font-size: 1.5rem;
  font-weight: 800;
  color: var(--text-primary);
  margin-bottom: 0.25rem;
}

.rule-desc {
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.rule-card.active .rule-bonus {
  color: var(--color-success);
}

/* Calendar */
.calendar-section {
  padding: 2rem;
  background: var(--bg-card);
  border: 1px solid var(--border-main);
}

.calendar-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.5rem;
}

.total-stats {
  font-size: 0.875rem;
  color: var(--text-secondary);
  background: var(--bg-tertiary);
  padding: 0.25rem 0.75rem;
  border-radius: 999px;
}

.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 0.75rem;
}

.calendar-day {
  aspect-ratio: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: var(--bg-tertiary);
  border: 1px solid transparent;
  position: relative;
  transition: all 0.2s;
}

.calendar-day:hover {
  background: var(--bg-card-hover);
  transform: scale(1.05);
  box-shadow: var(--shadow-sm);
}

.day-number {
  font-size: 0.875rem;
  color: var(--text-secondary);
  font-weight: 500;
  z-index: 1;
}

.calendar-day.today {
  border-color: var(--color-brand);
  background: var(--bg-card);
}

.calendar-day.today .day-number {
  color: var(--color-brand);
  font-weight: 700;
}

.calendar-day.checked {
  background: var(--color-success-bg);
  border-color: transparent;
}

.calendar-day.checked .day-number {
  color: var(--color-success);
}

.day-status {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.check-icon {
  width: 1.5rem;
  height: 1.5rem;
  stroke: var(--color-success);
  stroke-width: 3;
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0.8;
}

/* Animations */
@keyframes pulse {
  0% { box-shadow: 0 0 0 0 var(--color-warning-bg); }
  70% { box-shadow: 0 0 0 15px rgba(0, 0, 0, 0); }
  100% { box-shadow: 0 0 0 0 rgba(0, 0, 0, 0); }
}

@keyframes float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-10px); }
}

/* Mobile Responsive */
@media (max-width: 640px) {
  .rewards-view {
    padding: 2rem 1rem;
  }

  .checkin-card {
    padding: 1.5rem;
  }
  
  .streak-ring {
    width: 120px;
    height: 120px;
  }
  
  .streak-number {
    font-size: 2.5rem;
  }
  
  .rules-grid {
    gap: 0.5rem;
  }
  
  .calendar-grid {
    gap: 0.5rem;
  }
  
  .calendar-day {
    border-radius: 8px;
  }
}

/* Error Toast */
.error-toast {
  position: fixed;
  bottom: 2rem;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 0.75rem;
  background: var(--bg-card);
  color: var(--color-error);
  padding: 1rem 1.5rem;
  border-radius: var(--border-radius-lg);
  font-size: 0.875rem;
  box-shadow: var(--shadow-lg);
  border: 1px solid var(--color-error);
  z-index: 100;
}

.error-close {
  background: none;
  border: none;
  color: var(--text-secondary);
  font-size: 1.25rem;
  cursor: pointer;
}
</style>
