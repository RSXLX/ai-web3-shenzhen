<template>
  <div class="profile-view">
    <h1>{{ t('common.profile') }}</h1>
    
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
      <div class="profile-card">
        <div class="avatar-section">
          <div class="avatar-placeholder">
            {{ avatarInitial }}
          </div>
        </div>
        
        <div class="user-details">
          <h2>{{ displayName }}</h2>
          <p class="wallet-address">
            <span class="address-label">{{ t('common.wallet') }}:</span>
            <code>{{ userStore.displayAddress }}</code>
            <button class="copy-btn" @click="copyAddress" :title="t('common.copy')">📋</button>
          </p>
          
          <div v-if="userStore.userProfile" class="profile-info">
            <div v-if="userStore.userProfile.email" class="info-row">
              <span class="label">{{ t('settings.emailAddress') }}:</span>
              <span class="value">{{ userStore.userProfile.email }}</span>
            </div>
            <div v-if="userStore.userProfile.twitter_username" class="info-row">
              <span class="label">Twitter:</span>
              <span class="value">@{{ userStore.userProfile.twitter_username }}</span>
            </div>
            <div class="info-row">
              <span class="label">{{ t('settings.loginStatus') }}:</span>
              <span class="value status-active">{{ userStore.userProfile.status }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 快捷操作 -->
      <div class="quick-actions">
        <router-link to="/person/orders" class="action-card">
          <span class="icon">📊</span>
          <span class="label">{{ t('wallet.orders') }}</span>
        </router-link>
        <router-link to="/settings" class="action-card">
          <span class="icon">⚙️</span>
          <span class="label">{{ t('common.settings') }}</span>
        </router-link>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useUserStore } from '../stores/user';
import WalletButton from '../components/WalletButton.vue';

const { t } = useI18n();
const userStore = useUserStore();

onMounted(() => {
  userStore.init();
  if (userStore.isLoggedIn) {
    userStore.fetchProfile();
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

async function copyAddress() {
  if (userStore.walletAddress) {
    await navigator.clipboard.writeText(userStore.walletAddress);
    alert('地址已复制');
  }
}
</script>

<style scoped>
.profile-view {
  padding: 2rem;
  max-width: 800px;
  margin: 0 auto;
}

h1 {
  color: #f97316;
  margin-bottom: 2rem;
}

.not-logged-in {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 300px;
}

.login-prompt {
  text-align: center;
  color: #94a3b8;
}

.login-prompt svg {
  margin-bottom: 1rem;
  opacity: 0.5;
}

.login-prompt p {
  margin-bottom: 1.5rem;
}

.profile-content {
  display: flex;
  flex-direction: column;
  gap: 2rem;
}

.profile-card {
  display: flex;
  align-items: flex-start;
  gap: 2rem;
  background-color: #0f172a;
  padding: 2rem;
  border-radius: 1rem;
  border: 1px solid #334155;
}

.avatar-section {
  flex-shrink: 0;
}

.avatar-placeholder {
  width: 100px;
  height: 100px;
  background: linear-gradient(135deg, #f97316, #ea580c);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2.5rem;
  font-weight: 700;
  color: white;
}

.user-details {
  flex: 1;
}

.user-details h2 {
  color: #e2e8f0;
  margin: 0 0 0.5rem 0;
  font-size: 1.5rem;
}

.wallet-address {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: #94a3b8;
  margin-bottom: 1.5rem;
}

.address-label {
  color: #64748b;
}

.wallet-address code {
  background-color: #1e293b;
  padding: 0.25rem 0.5rem;
  border-radius: 0.25rem;
  font-family: monospace;
  color: #e2e8f0;
}

.copy-btn {
  background: none;
  border: none;
  cursor: pointer;
  padding: 0.25rem;
  opacity: 0.7;
  transition: opacity 0.2s;
}

.copy-btn:hover {
  opacity: 1;
}

.profile-info {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.info-row {
  display: flex;
  gap: 0.5rem;
}

.info-row .label {
  color: #64748b;
}

.info-row .value {
  color: #e2e8f0;
}

.status-active {
  color: #10b981;
}

.quick-actions {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 1rem;
}

.action-card {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1.5rem;
  background-color: #0f172a;
  border: 1px solid #334155;
  border-radius: 0.75rem;
  text-decoration: none;
  transition: all 0.2s;
}

.action-card:hover {
  border-color: #f97316;
  transform: translateY(-2px);
}

.action-card .icon {
  font-size: 2rem;
}

.action-card .label {
  color: #e2e8f0;
  font-weight: 600;
}
</style>
