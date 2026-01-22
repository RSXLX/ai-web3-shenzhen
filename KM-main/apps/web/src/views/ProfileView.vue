<template>
  <div class="profile-view">
    <div class="profile-header">
      <h1>{{ t('common.profile') }}</h1>
    </div>
    
    <!-- 未登录状态 -->
    <div v-if="!userStore.isLoggedIn" class="not-logged-in">
      <div class="login-prompt">
        <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
          <circle cx="12" cy="7" r="4"></circle>
        </svg>
        <p>{{ t('wallet.notInstalled') }}</p>
        <WalletButton />
      </div>
    </div>

    <!-- 已登录状态 -->
    <div v-else class="profile-content">
      <!-- 顶部用户卡片 -->
      <div class="user-card">
        <div class="user-card-left">
          <div class="avatar-wrapper">
            <img v-if="userStore.userProfile?.avatar_url" :src="userStore.userProfile.avatar_url" class="avatar-img" />
            <div v-else class="avatar-placeholder">{{ avatarInitial }}</div>
          </div>
          <div class="user-info">
            <h2 class="username">{{ displayName }}</h2>
            <div class="wallet-address">
              <code>{{ userStore.displayAddress }}</code>
              <button class="copy-btn" @click="copyAddress" :title="t('common.copy')">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                  <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"></path>
                </svg>
              </button>
            </div>
            <div v-if="userStore.userProfile?.email" class="user-email">
              📧 {{ userStore.userProfile.email }}
            </div>
          </div>
        </div>
        <div class="user-card-right">
          <router-link to="/settings" class="edit-profile-btn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"></path>
              <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"></path>
            </svg>
            {{ t('common.settings') }}
          </router-link>
        </div>
      </div>

      <!-- 余额卡片 -->
      <div class="balance-section">
        <div class="balance-card">
          <div class="balance-icon">💰</div>
          <div class="balance-content">
            <span class="balance-label">{{ t('wallet.balance') || 'Balance' }}</span>
            <div class="balance-value">
              <span class="balance-amount">{{ formattedBalance }}</span>
              <span class="balance-unit">KMARK</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 统计概览 -->
      <div class="stats-section">
        <h3 class="section-title">📊 {{ t('stats.title') || 'Trading Statistics' }}</h3>
        <div class="stats-grid" v-if="stats">
          <!-- 胜率环形图 -->
          <div class="stat-card highlight">
            <div class="win-rate-ring">
              <svg viewBox="0 0 120 120">
                <circle class="ring-bg" cx="60" cy="60" r="50" />
                <circle 
                  class="ring-progress" 
                  cx="60" cy="60" r="50" 
                  :stroke-dasharray="`${winRateCircle} 314`"
                />
              </svg>
              <div class="ring-center">
                <span class="rate-value">{{ winRate }}%</span>
                <span class="rate-label">{{ t('stats.winRate') || 'Win Rate' }}</span>
              </div>
            </div>
          </div>
          
          <!-- 交易数据 -->
          <div class="stat-card">
            <div class="stat-icon">📈</div>
            <div class="stat-info">
              <span class="stat-label">{{ t('order.totalOrders') || 'Total Trades' }}</span>
              <span class="stat-value">{{ totalTrades }}</span>
            </div>
          </div>
          
          <div class="stat-card">
            <div class="stat-icon success">✅</div>
            <div class="stat-info">
              <span class="stat-label">{{ t('order.wins') || 'Wins' }}</span>
              <span class="stat-value success">{{ stats.won_positions || 0 }}</span>
            </div>
          </div>
          
          <div class="stat-card">
            <div class="stat-icon error">❌</div>
            <div class="stat-info">
              <span class="stat-label">{{ t('order.losses') || 'Losses' }}</span>
              <span class="stat-value error">{{ stats.lost_positions || 0 }}</span>
            </div>
          </div>
          
          <div class="stat-card wide">
            <div class="stat-icon" :class="totalPnL >= 0 ? 'success' : 'error'">💵</div>
            <div class="stat-info">
              <span class="stat-label">{{ t('order.totalPnL') || 'Total P&L' }}</span>
              <span class="stat-value" :class="totalPnL >= 0 ? 'success' : 'error'">
                {{ totalPnL >= 0 ? '+' : '' }}${{ totalPnL.toFixed(2) }}
              </span>
            </div>
          </div>
          
          <div class="stat-card wide">
            <div class="stat-icon">📊</div>
            <div class="stat-info">
              <span class="stat-label">{{ t('stats.volume') || 'Total Volume' }}</span>
              <span class="stat-value">${{ Number(stats.total_volume || 0).toFixed(2) }}</span>
            </div>
          </div>
        </div>
        <div v-else class="stats-loading">
          <span class="spinner"></span>
          {{ t('common.loading') || 'Loading...' }}
        </div>
      </div>

      <!-- 盈亏走势图 -->
      <ProfileTrendChart />
      
      <!-- 最近交易 -->
      <RecentOrdersList :limit="5" />

      <!-- 快捷操作 -->
      <div class="actions-section">
        <h3 class="section-title">⚡ {{ t('common.quickActions') || 'Quick Actions' }}</h3>
        <div class="actions-grid">
          <router-link to="/orders" class="action-card">
            <span class="action-icon">📋</span>
            <span class="action-label">{{ t('wallet.orders') }}</span>
          </router-link>
          <router-link to="/rewards" class="action-card">
            <span class="action-icon">🎁</span>
            <span class="action-label">{{ t('common.rewards') || 'Rewards' }}</span>
          </router-link>
          <router-link to="/leaderboard" class="action-card">
            <span class="action-icon">🏆</span>
            <span class="action-label">{{ t('common.leaderboard') || 'Leaderboard' }}</span>
          </router-link>
          <router-link to="/sport" class="action-card primary">
            <span class="action-icon">🎯</span>
            <span class="action-label">{{ t('common.startTrading') || 'Start Trading' }}</span>
          </router-link>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useUserStore } from '../stores/user';
import WalletButton from '../components/WalletButton.vue';
import ProfileTrendChart from '../components/profile/ProfileTrendChart.vue';
import RecentOrdersList from '../components/profile/RecentOrdersList.vue';
import { getStats } from '../api/user';

const { t } = useI18n();
const userStore = useUserStore();
const stats = ref<any>(null);

onMounted(async () => {
  userStore.init();
  if (userStore.isLoggedIn) {
    userStore.fetchProfile();
    userStore.fetchBalance();
    if (userStore.walletAddress) {
      try {
        const data = await getStats(userStore.walletAddress, userStore.token || undefined);
        stats.value = data;
      } catch (e) {
        console.error('Failed to load stats:', e);
      }
    }
  }
});

const displayName = computed(() => {
  if (userStore.userProfile?.username) {
    return userStore.userProfile.username;
  }
  return userStore.displayAddress || 'User';
});

const avatarInitial = computed(() => {
  if (userStore.userProfile?.username) {
    return userStore.userProfile.username.charAt(0).toUpperCase();
  }
  if (userStore.walletAddress) {
    return userStore.walletAddress.charAt(2).toUpperCase();
  }
  return 'U';
});

const formattedBalance = computed(() => {
  const balance = userStore.balance;
  if (!balance) return '0.00';
  // 链上 API 返回的余额已经是人类可读格式（如 "123.45"），直接格式化
  const num = Number(balance);
  if (isNaN(num)) return '0.00';
  return num.toFixed(2);
});

const totalTrades = computed(() => {
  if (!stats.value) return 0;
  return (stats.value.won_positions || 0) + (stats.value.lost_positions || 0);
});

const winRate = computed(() => {
  if (!stats.value || totalTrades.value === 0) return 0;
  return Math.round((stats.value.won_positions / totalTrades.value) * 100);
});

const winRateCircle = computed(() => {
  return (winRate.value / 100) * 314;
});

const totalPnL = computed(() => {
  return Number(stats.value?.total_pnl || 0);
});

async function copyAddress() {
  if (userStore.walletAddress) {
    await navigator.clipboard.writeText(userStore.walletAddress);
    alert('Address copied!');
  }
}
</script>

<style scoped>
.profile-view {
  padding: 1.5rem;
  max-width: 900px;
  margin: 0 auto;
}

.profile-header h1 {
  color: var(--text-primary);
  margin-bottom: 1.5rem;
  font-size: 1.75rem;
  font-weight: 700;
}

/* 未登录 */
.not-logged-in {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 400px;
}

.login-prompt {
  text-align: center;
  color: var(--text-secondary);
}

.login-prompt svg {
  margin-bottom: 1rem;
  opacity: 0.5;
}

.login-prompt p {
  margin-bottom: 1.5rem;
}

/* 主内容 */
.profile-content {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

/* 用户卡片 */
.user-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: 1rem;
  padding: 1.5rem;
  box-shadow: var(--shadow-card);
}

.user-card-left {
  display: flex;
  align-items: center;
  gap: 1.25rem;
}

.avatar-wrapper {
  width: 80px;
  height: 80px;
  border-radius: 50%;
  overflow: hidden;
  flex-shrink: 0;
}

.avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.avatar-placeholder {
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, var(--color-brand), var(--color-brand-dark, #b87333));
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2rem;
  font-weight: 700;
  color: white;
}

.user-info {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.username {
  font-size: 1.375rem;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
}

.wallet-address {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.wallet-address code {
  background: var(--bg-tertiary);
  padding: 0.25rem 0.5rem;
  border-radius: 0.375rem;
  font-family: monospace;
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.copy-btn {
  background: none;
  border: none;
  cursor: pointer;
  padding: 0.25rem;
  color: var(--text-tertiary);
  transition: color 0.2s;
}

.copy-btn:hover {
  color: var(--color-brand);
}

.user-email {
  font-size: 0.875rem;
  color: var(--text-secondary);
}

.edit-profile-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1rem;
  background: var(--bg-tertiary);
  border: 1px solid var(--border-main);
  border-radius: 0.5rem;
  color: var(--text-secondary);
  font-size: 0.875rem;
  font-weight: 500;
  text-decoration: none;
  transition: all 0.2s;
}

.edit-profile-btn:hover {
  border-color: var(--color-brand);
  color: var(--color-brand);
}

/* 余额 */
.balance-section {
  display: flex;
}

.balance-card {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 1rem;
  background: linear-gradient(135deg, var(--color-brand), var(--color-brand-dark, #b87333));
  border-radius: 1rem;
  padding: 1.5rem;
  color: white;
  box-shadow: 0 4px 20px rgba(221, 150, 86, 0.3);
}

.balance-icon {
  font-size: 2.5rem;
}

.balance-content {
  display: flex;
  flex-direction: column;
}

.balance-label {
  font-size: 0.875rem;
  opacity: 0.9;
}

.balance-value {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
}

.balance-amount {
  font-size: 2rem;
  font-weight: 700;
}

.balance-unit {
  font-size: 0.875rem;
  opacity: 0.9;
}

/* 统计 */
.section-title {
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 1rem 0;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
}

.stat-card {
  background: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: 0.75rem;
  padding: 1.25rem;
  display: flex;
  align-items: center;
  gap: 1rem;
  transition: all 0.2s;
}

.stat-card:hover {
  border-color: var(--border-hover);
}

.stat-card.highlight {
  grid-row: span 2;
  justify-content: center;
}

.stat-card.wide {
  grid-column: span 1;
}

.stat-icon {
  font-size: 1.5rem;
}

.stat-icon.success { color: var(--color-success); }
.stat-icon.error { color: var(--color-error); }

.stat-info {
  display: flex;
  flex-direction: column;
}

.stat-label {
  font-size: 0.75rem;
  color: var(--text-tertiary);
  margin-bottom: 0.25rem;
}

.stat-value {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--text-primary);
}

.stat-value.success { color: var(--color-success); }
.stat-value.error { color: var(--color-error); }

/* 胜率环形图 */
.win-rate-ring {
  position: relative;
  width: 120px;
  height: 120px;
}

.win-rate-ring svg {
  transform: rotate(-90deg);
}

.ring-bg {
  fill: none;
  stroke: var(--bg-tertiary);
  stroke-width: 8;
}

.ring-progress {
  fill: none;
  stroke: var(--color-success);
  stroke-width: 8;
  stroke-linecap: round;
  transition: stroke-dasharray 0.5s ease;
}

.ring-center {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  text-align: center;
}

.rate-value {
  display: block;
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--color-success);
}

.rate-label {
  display: block;
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.stats-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 2rem;
  color: var(--text-secondary);
}

.spinner {
  width: 20px;
  height: 20px;
  border: 2px solid var(--border-main);
  border-top-color: var(--color-brand);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* 快捷操作 */
.actions-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1rem;
}

.action-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 1.25rem;
  background: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: 0.75rem;
  text-decoration: none;
  transition: all 0.2s;
}

.action-card:hover {
  border-color: var(--color-brand);
  transform: translateY(-2px);
}

.action-card.primary {
  background: linear-gradient(135deg, var(--color-brand), var(--color-brand-dark, #b87333));
  border-color: transparent;
  color: white;
}

.action-card.primary .action-label {
  color: white;
}

.action-icon {
  font-size: 1.75rem;
}

.action-label {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

/* 响应式 */
@media (max-width: 768px) {
  .user-card {
    flex-direction: column;
    gap: 1rem;
    text-align: center;
  }
  
  .user-card-left {
    flex-direction: column;
  }
  
  .stats-grid {
    grid-template-columns: 1fr 1fr;
  }
  
  .stat-card.highlight {
    grid-column: span 2;
    grid-row: span 1;
  }
  
  .stat-card.wide {
    grid-column: span 2;
  }
  
  .actions-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
