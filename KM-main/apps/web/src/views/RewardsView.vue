<template>
  <div class="rewards-view">
    <!-- 页面标题 -->
    <div class="page-header">
      <h1 class="page-title">每日签到</h1>
      <p class="page-subtitle">坚持签到，赢取更多 KMARK 奖励</p>
    </div>

    <!-- 登录提示 -->
    <div v-if="!isLoggedIn" class="login-prompt">
      <div class="login-icon">🔐</div>
      <h2>请先登录</h2>
      <p>连接钱包并登录后即可参与每日签到</p>
      <button class="btn-login" @click="handleLogin">连接钱包</button>
    </div>

    <!-- 已登录内容 -->
    <template v-else>
      <!-- 签到卡片 -->
      <div class="checkin-card">
        <div class="card-glow"></div>
        
        <!-- 连签信息 -->
        <div class="streak-section">
          <div class="streak-badge" :class="streakBadgeClass">
            <span class="streak-icon">🔥</span>
            <span class="streak-count">{{ currentStreak }}</span>
            <span class="streak-label">天</span>
          </div>
          <div class="streak-info">
            <div class="streak-title">连续签到</div>
            <div class="streak-bonus" v-if="multiplier > 1">
              <span class="bonus-tag">+{{ Math.round((multiplier - 1) * 100) }}%</span>
              加成中
            </div>
          </div>
        </div>

        <!-- 奖励展示 -->
        <div class="reward-display">
          <div class="reward-amount">
            <span class="amount-value">{{ todayReward }}</span>
            <span class="amount-unit">KMARK</span>
          </div>
          <div class="reward-label">今日可得奖励</div>
        </div>

        <!-- 签到按钮 -->
        <div class="checkin-action">
          <button 
            class="btn-checkin"
            :class="checkinButtonClass"
            :disabled="!canCheckin && !canClaim || loading || claiming"
            @click="handleAction"
          >
            <span v-if="loading || claiming" class="btn-loading">
              <span class="spinner"></span>
              {{ claiming ? '领取中...' : '签到中...' }}
            </span>
            <span v-else-if="claimedToday" class="btn-done">
              ✓ 今日已完成
            </span>
            <span v-else-if="checkedToday && canClaim" class="btn-claim">
              🎁 领取奖励
            </span>
            <span v-else-if="checkedToday && claimPolling" class="btn-processing">
              ⏳ 处理中...
            </span>
            <span v-else-if="checkedToday" class="btn-checked">
              ✓ 已签到
            </span>
            <span v-else class="btn-checkin-text">
              ✨ 立即签到
            </span>
          </button>
        </div>

        <!-- 进度提示 -->
        <div class="progress-hint" v-if="streakProgress.nextMilestone">
          <span class="hint-text">
            再签到 <strong>{{ streakProgress.daysRemaining }}</strong> 天，
            可解锁 <strong>{{ streakProgress.nextBonus }}</strong> 加成
          </span>
        </div>
        <div class="progress-hint max-bonus" v-else>
          <span class="hint-text">🎉 已达成最高加成！</span>
        </div>
      </div>

      <!-- 连签规则 -->
      <div class="streak-rules">
        <h3 class="section-title">连签奖励规则</h3>
        <div class="rules-grid">
          <div class="rule-item" :class="{ active: currentStreak >= 7 }">
            <div class="rule-days">7天</div>
            <div class="rule-bonus">+20%</div>
          </div>
          <div class="rule-item" :class="{ active: currentStreak >= 14 }">
            <div class="rule-days">14天</div>
            <div class="rule-bonus">+50%</div>
          </div>
          <div class="rule-item" :class="{ active: currentStreak >= 30 }">
            <div class="rule-days">30天</div>
            <div class="rule-bonus">+100%</div>
          </div>
        </div>
      </div>

      <!-- 签到日历 -->
      <div class="calendar-section">
        <h3 class="section-title">
          签到日历
          <span class="calendar-stats" v-if="calendar">
            共签到 {{ calendar.totalCheckins }} 天
          </span>
        </h3>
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
            <span class="day-number">{{ day.dayNumber }}</span>
            <span class="check-mark" v-if="day.checked">✓</span>
          </div>
        </div>
        <div class="calendar-loading" v-else>
          <span class="spinner"></span>
          加载中...
        </div>
      </div>

      <!-- 领取记录 -->
      <div class="claim-history" v-if="latestClaim">
        <h3 class="section-title">最近领取</h3>
        <div class="claim-record">
          <div class="claim-status" :class="latestClaim.status">
            <span v-if="latestClaim.status === 'succeeded'">✓ 成功</span>
            <span v-else-if="latestClaim.status === 'pending'">⏳ 处理中</span>
            <span v-else-if="latestClaim.status === 'processing'">⏳ 处理中</span>
            <span v-else-if="latestClaim.status === 'failed'">✗ 失败</span>
          </div>
          <div class="claim-time">{{ formatTime(latestClaim.createdAt) }}</div>
          <a 
            v-if="latestClaim.txHash" 
            :href="getTxUrl(latestClaim.txHash)" 
            target="_blank" 
            class="claim-tx"
          >
            查看交易 ↗
          </a>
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
const multiplier = computed(() => rewardsStore.multiplier);
const todayReward = computed(() => rewardsStore.todayReward);
const canClaim = computed(() => rewardsStore.canClaim);
const claimedToday = computed(() => rewardsStore.claimedToday);
const latestClaim = computed(() => rewardsStore.latestClaim);
const streakProgress = computed(() => rewardsStore.streakProgress);
const calendar = computed(() => rewardsStore.calendar);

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
    console.error('登录失败:', e);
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

function formatTime(isoString: string) {
  const date = new Date(isoString);
  return date.toLocaleString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getTxUrl(txHash: string) {
  // 根据配置返回区块浏览器 URL
  const chainId = rewardsStore.config?.network || '97';
  if (chainId === '56') {
    return `https://bscscan.com/tx/${txHash}`;
  }
  return `https://testnet.bscscan.com/tx/${txHash}`;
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
  max-width: 600px;
  margin: 0 auto;
  padding: 1.5rem;
}

/* 页面标题 */
.page-header {
  text-align: center;
  margin-bottom: 2rem;
}

.page-title {
  font-size: 2rem;
  font-weight: 700;
  color: #f8fafc;
  margin-bottom: 0.5rem;
}

.page-subtitle {
  color: #94a3b8;
  font-size: 1rem;
}

/* 登录提示 */
.login-prompt {
  text-align: center;
  padding: 3rem 2rem;
  background: linear-gradient(135deg, #1e1e2e, #2a2a3e);
  border-radius: 1rem;
  border: 1px solid #334155;
}

.login-icon {
  font-size: 3rem;
  margin-bottom: 1rem;
}

.login-prompt h2 {
  color: #f8fafc;
  margin-bottom: 0.5rem;
}

.login-prompt p {
  color: #94a3b8;
  margin-bottom: 1.5rem;
}

.btn-login {
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  color: white;
  border: none;
  padding: 0.75rem 2rem;
  border-radius: 0.5rem;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s;
}

.btn-login:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(59, 130, 246, 0.3);
}

/* 签到卡片 */
.checkin-card {
  position: relative;
  background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
  border-radius: 1.5rem;
  padding: 2rem;
  margin-bottom: 2rem;
  border: 1px solid #334155;
  overflow: hidden;
}

.card-glow {
  position: absolute;
  top: -50%;
  left: -50%;
  width: 200%;
  height: 200%;
  background: radial-gradient(circle, rgba(59, 130, 246, 0.1) 0%, transparent 60%);
  pointer-events: none;
}

/* 连签信息 */
.streak-section {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.streak-badge {
  display: flex;
  align-items: baseline;
  gap: 0.25rem;
  background: linear-gradient(135deg, #374151, #1f2937);
  padding: 0.75rem 1rem;
  border-radius: 1rem;
  border: 1px solid #4b5563;
}

.streak-badge.level-1 {
  background: linear-gradient(135deg, #f59e0b, #d97706);
  border-color: #f59e0b;
}

.streak-badge.level-2 {
  background: linear-gradient(135deg, #8b5cf6, #7c3aed);
  border-color: #8b5cf6;
}

.streak-badge.level-3 {
  background: linear-gradient(135deg, #ec4899, #db2777);
  border-color: #ec4899;
}

.streak-icon {
  font-size: 1.25rem;
}

.streak-count {
  font-size: 1.5rem;
  font-weight: 700;
  color: white;
}

.streak-label {
  font-size: 0.875rem;
  color: rgba(255, 255, 255, 0.8);
}

.streak-info {
  flex: 1;
}

.streak-title {
  color: #e2e8f0;
  font-weight: 600;
  font-size: 1rem;
}

.streak-bonus {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.25rem;
  color: #94a3b8;
  font-size: 0.875rem;
}

.bonus-tag {
  background: linear-gradient(135deg, #10b981, #059669);
  color: white;
  padding: 0.125rem 0.5rem;
  border-radius: 0.25rem;
  font-size: 0.75rem;
  font-weight: 600;
}

/* 奖励展示 */
.reward-display {
  text-align: center;
  margin-bottom: 1.5rem;
}

.reward-amount {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 0.5rem;
}

.amount-value {
  font-size: 3rem;
  font-weight: 800;
  background: linear-gradient(135deg, #f8fafc, #e2e8f0);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.amount-unit {
  font-size: 1.25rem;
  color: #94a3b8;
  font-weight: 600;
}

.reward-label {
  color: #64748b;
  font-size: 0.875rem;
  margin-top: 0.25rem;
}

/* 签到按钮 */
.checkin-action {
  margin-bottom: 1rem;
}

.btn-checkin {
  width: 100%;
  padding: 1rem 2rem;
  border: none;
  border-radius: 1rem;
  font-size: 1.125rem;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.3s;
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  color: white;
  box-shadow: 0 4px 15px rgba(59, 130, 246, 0.3);
}

.btn-checkin:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 8px 25px rgba(59, 130, 246, 0.4);
}

.btn-checkin:disabled {
  opacity: 0.7;
  cursor: not-allowed;
  transform: none;
}

.btn-checkin.checked {
  background: linear-gradient(135deg, #10b981, #059669);
  box-shadow: 0 4px 15px rgba(16, 185, 129, 0.3);
}

.btn-checkin.can-claim {
  background: linear-gradient(135deg, #f59e0b, #d97706);
  box-shadow: 0 4px 15px rgba(245, 158, 11, 0.3);
  animation: pulse 2s infinite;
}

.btn-checkin.done {
  background: linear-gradient(135deg, #6b7280, #4b5563);
  box-shadow: none;
}

.btn-checkin.processing {
  background: linear-gradient(135deg, #6366f1, #4f46e5);
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.85; }
}

/* 加载动画 */
.spinner {
  display: inline-block;
  width: 1rem;
  height: 1rem;
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-top-color: white;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
  margin-right: 0.5rem;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.btn-loading {
  display: flex;
  align-items: center;
  justify-content: center;
}

/* 进度提示 */
.progress-hint {
  text-align: center;
  color: #94a3b8;
  font-size: 0.875rem;
}

.progress-hint strong {
  color: #f8fafc;
}

.progress-hint.max-bonus {
  color: #f59e0b;
}

/* 连签规则 */
.streak-rules {
  background: #1e1e2e;
  border-radius: 1rem;
  padding: 1.5rem;
  margin-bottom: 2rem;
  border: 1px solid #334155;
}

.section-title {
  color: #e2e8f0;
  font-size: 1.125rem;
  font-weight: 600;
  margin-bottom: 1rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.calendar-stats {
  font-size: 0.875rem;
  color: #64748b;
  font-weight: 400;
}

.rules-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
}

.rule-item {
  text-align: center;
  padding: 1rem;
  background: #16213e;
  border-radius: 0.75rem;
  border: 1px solid #334155;
  transition: all 0.3s;
}

.rule-item.active {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.2), rgba(5, 150, 105, 0.1));
  border-color: #10b981;
}

.rule-days {
  color: #94a3b8;
  font-size: 0.875rem;
  margin-bottom: 0.25rem;
}

.rule-bonus {
  color: #f8fafc;
  font-size: 1.25rem;
  font-weight: 700;
}

.rule-item.active .rule-bonus {
  color: #10b981;
}

/* 签到日历 */
.calendar-section {
  background: #1e1e2e;
  border-radius: 1rem;
  padding: 1.5rem;
  margin-bottom: 2rem;
  border: 1px solid #334155;
}

.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 0.5rem;
}

.calendar-day {
  aspect-ratio: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: #16213e;
  border-radius: 0.5rem;
  border: 1px solid #334155;
  position: relative;
  font-size: 0.875rem;
  color: #94a3b8;
}

.calendar-day.today {
  border-color: #3b82f6;
  color: #3b82f6;
}

.calendar-day.checked {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.3), rgba(5, 150, 105, 0.2));
  border-color: #10b981;
  color: #10b981;
}

.calendar-day.future {
  opacity: 0.5;
}

.day-number {
  font-weight: 500;
}

.check-mark {
  position: absolute;
  top: 2px;
  right: 4px;
  font-size: 0.625rem;
  color: #10b981;
}

.calendar-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 2rem;
  color: #94a3b8;
}

/* 领取记录 */
.claim-history {
  background: #1e1e2e;
  border-radius: 1rem;
  padding: 1.5rem;
  border: 1px solid #334155;
}

.claim-record {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem;
  background: #16213e;
  border-radius: 0.75rem;
}

.claim-status {
  padding: 0.25rem 0.75rem;
  border-radius: 0.375rem;
  font-size: 0.875rem;
  font-weight: 500;
}

.claim-status.succeeded {
  background: rgba(16, 185, 129, 0.2);
  color: #10b981;
}

.claim-status.pending,
.claim-status.processing {
  background: rgba(99, 102, 241, 0.2);
  color: #6366f1;
}

.claim-status.failed {
  background: rgba(239, 68, 68, 0.2);
  color: #ef4444;
}

.claim-time {
  flex: 1;
  color: #94a3b8;
  font-size: 0.875rem;
}

.claim-tx {
  color: #3b82f6;
  font-size: 0.875rem;
  text-decoration: none;
}

.claim-tx:hover {
  text-decoration: underline;
}

/* 错误提示 */
.error-toast {
  position: fixed;
  bottom: 2rem;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 0.75rem;
  background: rgba(239, 68, 68, 0.9);
  color: white;
  padding: 1rem 1.5rem;
  border-radius: 0.75rem;
  font-size: 0.875rem;
  box-shadow: 0 4px 20px rgba(239, 68, 68, 0.3);
  z-index: 1000;
}

.error-icon {
  font-size: 1.25rem;
}

.error-close {
  background: none;
  border: none;
  color: white;
  font-size: 1.25rem;
  cursor: pointer;
  margin-left: 0.5rem;
  opacity: 0.8;
}

.error-close:hover {
  opacity: 1;
}

/* 响应式 */
@media (max-width: 480px) {
  .rewards-view {
    padding: 1rem;
  }
  
  .checkin-card {
    padding: 1.5rem;
  }
  
  .amount-value {
    font-size: 2.5rem;
  }
  
  .rules-grid {
    gap: 0.5rem;
  }
  
  .rule-item {
    padding: 0.75rem 0.5rem;
  }
  
  .rule-bonus {
    font-size: 1rem;
  }
}
</style>
