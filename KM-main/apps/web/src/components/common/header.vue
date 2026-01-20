<template>
  <div class="app-container">
    <!-- 侧边栏导航 -->
    <aside class="sidebar" :class="{ 'collapsed': isSidebarCollapsed }">
      <div class="sidebar-header">
        <div class="sidebar-logo">
          <span class="logo-text" v-show="!isSidebarCollapsed">KMarket</span>
          <span class="logo-text-short" v-show="isSidebarCollapsed">K</span>
        </div>
        <button class="toggle-btn" @click="toggleSidebar" :title="isSidebarCollapsed ? t('common.expand') : t('common.collapse')">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" :class="{ 'rotated': isSidebarCollapsed }">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
        </button>
      </div>
      
      <nav class="sidebar-nav">
        <router-link to="/" class="sidebar-nav-item" exact-active-class="active" :title="isSidebarCollapsed ? t('common.home') : ''">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="nav-icon">
            <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
            <polyline points="9 22 9 12 15 12 15 22"></polyline>
          </svg>
          <span class="nav-text" v-show="!isSidebarCollapsed">{{ t('common.home') }}</span>
        </router-link>
        
        <router-link to="/sports" class="sidebar-nav-item" active-class="active" :title="isSidebarCollapsed ? t('common.sports') : ''">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="nav-icon">
            <circle cx="12" cy="12" r="10"></circle>
            <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"></path>
            <path d="M2 12h20"></path>
          </svg>
          <span class="nav-text" v-show="!isSidebarCollapsed">{{ t('common.sports') }}</span>
        </router-link>
        
        <router-link to="/casino" class="sidebar-nav-item" active-class="active" :title="isSidebarCollapsed ? t('common.casino') : ''">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="nav-icon">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
            <circle cx="8.5" cy="8.5" r="1.5"></circle>
            <circle cx="15.5" cy="8.5" r="1.5"></circle>
            <circle cx="8.5" cy="15.5" r="1.5"></circle>
            <circle cx="15.5" cy="15.5" r="1.5"></circle>
          </svg>
          <span class="nav-text" v-show="!isSidebarCollapsed">{{ t('common.casino') }}</span>
        </router-link>
        
        <router-link to="/stats" class="sidebar-nav-item" active-class="active" :title="isSidebarCollapsed ? t('common.stats') : ''">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="nav-icon">
            <line x1="12" y1="20" x2="12" y2="10"></line>
            <line x1="18" y1="20" x2="18" y2="4"></line>
            <line x1="6" y1="20" x2="6" y2="16"></line>
          </svg>
          <span class="nav-text" v-show="!isSidebarCollapsed">{{ t('common.stats') }}</span>
        </router-link>
      </nav>
    </aside>

    <!-- 右侧主区域 -->
    <div class="main-wrapper">
      <!-- 顶部栏 -->
      <header class="header">
        <div class="user-info">
          <div class="balance address-display">
            <span class="balance-label">{{ t('common.contractAddress') }}:</span>
            <div class="address-container">
              <span class="balance-amount address-text" :title="contractAddress">{{ formatAddress(contractAddress) }}</span>
              <button class="action-icon" @click="copyAddress(contractAddress)" title="Copy">
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                </svg>
              </button>
              <a :href="`https://etherscan.io/address/${contractAddress}`" target="_blank" class="action-icon" title="View on Explorer">
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                  <polyline points="15 3 21 3 21 9"></polyline>
                  <line x1="10" y1="14" x2="21" y2="3"></line>
                </svg>
              </a>
            </div>
          </div>
          <div class="balance address-display">
            <span class="balance-label">{{ t('common.mintAddress') }}:</span>
            <div class="address-container">
              <span class="balance-amount address-text" :title="mintAddress">{{ formatAddress(mintAddress) }}</span>
              <button class="action-icon" @click="copyAddress(mintAddress)" title="Copy">
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                </svg>
              </button>
              <a :href="`https://etherscan.io/address/${mintAddress}`" target="_blank" class="action-icon" title="View on Explorer">
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                  <polyline points="15 3 21 3 21 9"></polyline>
                  <line x1="10" y1="14" x2="21" y2="3"></line>
                </svg>
              </a>
            </div>
          </div>
          <WalletButton />
          <div class="header-icons">
            <div class="notification-container" @mouseenter="showNotificationDropdown = true" @mouseleave="showNotificationDropdown = false">
              <div class="icon" aria-label="Notifications">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                  <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
                </svg>
                <div class="notification-dot" v-if="hasNotifications"></div>
              </div>
              
              <!-- Notification Dropdown -->
              <div class="notification-dropdown" v-if="showNotificationDropdown">
                <div class="dropdown-header">{{ t('common.notifications') }}</div>
                <div class="dropdown-list">
                  <div 
                    class="dropdown-item" 
                    v-for="n in notifications" 
                    :key="n.id" 
                    @click="openNotificationDetail(n)"
                  >
                    <div class="dropdown-title">{{ n.title }}</div>
                    <div class="dropdown-summary">{{ n.summary }}</div>
                    <div class="dropdown-time">{{ n.time }}</div>
                  </div>
                  <div class="no-notifications" v-if="notifications.length === 0">
                    {{ t('common.noNotifications') }}
                  </div>
                </div>
              </div>
            </div>
            <div class="user-dropdown-container" @mouseenter="showUserDropdown = true" @mouseleave="showUserDropdown = false">
              <router-link to="/profile" class="icon user-avatar-icon" aria-label="Profile">
                <div class="avatar-circle">
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                    <circle cx="12" cy="7" r="4"></circle>
                  </svg>
                </div>
              </router-link>

              <!-- User Dropdown -->
              <div class="user-dropdown" v-if="showUserDropdown">
                <div class="user-dropdown-header">
                  <div class="dropdown-avatar">
                    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                      <circle cx="12" cy="7" r="4"></circle>
                    </svg>
                  </div>
                  <div class="dropdown-username">{{ userStore.userProfile?.username || userStore.displayAddress || 'User' }}</div>
                </div>
                <div class="user-dropdown-menu">
                  <div class="menu-item">
                    <span class="menu-icon">💰</span>
                    <span class="menu-text">{{ t('common.balance') }}</span>
                    <span class="menu-value">$1,237.50</span>
                  </div>
                  <div class="menu-item-address">
                    <div class="menu-item-row">
                      <span class="menu-icon">🔗</span>
                      <span class="menu-text">{{ t('common.wallet') }}</span>
                    </div>
                    <div class="wallet-address-row">
                      <span class="wallet-address">{{ userStore.displayAddress || formatAddress('0x742d35Cc6634C0532925a3b844Bc454e4438f44e') }}</span>
                      <button class="copy-btn-small" @click.stop="copyAddress(userStore.walletAddress || '0x742d35Cc6634C0532925a3b844Bc454e4438f44e')">
                        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                        </svg>
                      </button>
                    </div>
                  </div>
                  <div class="menu-item">
                    <span class="menu-icon">🎲</span>
                    <span class="menu-text">{{ t('common.bets') }}</span>
                  </div>
                  <router-link to="/orders" class="menu-item">
                    <span class="menu-icon">📋</span>
                    <span class="menu-text">{{ t('common.myPredictions') }}</span>
                  </router-link>
                  <div class="menu-item">
                    <span class="menu-icon">⭐</span>
                    <span class="menu-text">{{ t('common.favorites') }}</span>
                  </div>
                  <div class="menu-divider"></div>
                  <div class="menu-item logout">
                    <span class="menu-icon">🚪</span>
                    <span class="menu-text">{{ t('common.logout') }}</span>
                  </div>
                </div>
              </div>
            </div>
            <router-link to="/settings" class="icon" aria-label="Settings">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="3"></circle>
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
              </svg>
            </router-link>
            <button class="language-toggle" @click="toggleLanguage">
              <span class="language-text">{{ currentLanguage }}</span>
            </button>
          </div>
        </div>
      </header>

      <!-- Notification Modal -->
      <div class="modal-overlay" v-if="showNotificationModal" @click.self="showNotificationModal = false">
        <div class="notification-modal">
          <div class="modal-header">
            <h3>{{ selectedNotification?.title || t('common.notifications') }}</h3>
            <button class="close-btn" @click="showNotificationModal = false">×</button>
          </div>
          <div class="modal-body">
            <div class="notification-detail" v-if="selectedNotification">
               <div class="notification-time">{{ selectedNotification.time }}</div>
               <div class="notification-content">{{ selectedNotification.content }}</div>
            </div>
          </div>
        </div>
      </div>

      <!-- 主内容区域 -->
      <div class="main-content">
        <section class="content" ref="contentRef">
          <slot></slot>
        </section>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, nextTick, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import WalletButton from '../WalletButton.vue';
import { useUserStore } from '../../stores/user';

// 国际化
const { locale, t } = useI18n();
const route = useRoute();
const contentRef = ref<HTMLElement | null>(null);
const userStore = useUserStore();

onMounted(() => {
  userStore.init();
});

// 监听路由变化，切换页面时滚动到顶部
watch(
  () => route.path,
  () => {
    nextTick(() => {
      if (contentRef.value) {
        contentRef.value.scrollTop = 0;
      }
    });
  }
);

// 侧边栏收缩状态
const isSidebarCollapsed = ref(false);

// 切换侧边栏
const toggleSidebar = () => {
  isSidebarCollapsed.value = !isSidebarCollapsed.value;
};

// 地址数据
const contractAddress = '0x1234567890abcdef1234567890abcdef12345678';
const mintAddress = '0xabcdef1234567890abcdef1234567890abcdef12';

// 截断地址
const formatAddress = (addr: string) => {
  if (!addr) return '';
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
};

// 复制地址
const copyAddress = async (addr: string) => {
  try {
    await navigator.clipboard.writeText(addr);
    console.log('Address copied:', addr);
  } catch (err) {
    console.error('Failed to copy text: ', err);
  }
};

// 通知逻辑
const showNotificationDropdown = ref(false);
const showNotificationModal = ref(false);
const showUserDropdown = ref(false);
const selectedNotification = ref<any>(null);

const notifications = computed(() => [
  { 
    id: 1, 
    title: locale.value === 'zh' ? '欢迎奖金' : 'Welcome Bonus',
    time: locale.value === 'zh' ? '2小时前' : '2 hours ago',
    summary: locale.value === 'zh' ? '奖金已到账...' : 'Bonus credited...',
    content: locale.value === 'zh' ? '您的 $125.00 欢迎奖金已成功存入您的账户。' : 'Your welcome bonus of $125.00 has been successfully credited to your account.'
  },
  { 
    id: 2, 
    title: locale.value === 'zh' ? '系统维护' : 'System Maintenance',
    time: locale.value === 'zh' ? '1天前' : '1 day ago',
    summary: locale.value === 'zh' ? '周日进行维护...' : 'Maintenance on Sunday...',
    content: locale.value === 'zh' ? '我们将于UTC时间12月15日周日凌晨02:00至04:00进行系统维护。' : 'We will be performing scheduled system maintenance on Sunday, Dec 15th from 02:00 AM to 04:00 AM UTC.'
  }
]);
const hasNotifications = computed(() => notifications.value.length > 0);

const openNotificationDetail = (notification: any) => {
  selectedNotification.value = notification;
  showNotificationModal.value = true;
  showNotificationDropdown.value = false;
};

// 切换语言
const toggleLanguage = () => {
  locale.value = locale.value === 'zh' ? 'en' : 'zh';
  localStorage.setItem('language', locale.value);
};

// 当前语言显示
const currentLanguage = computed(() => {
  return locale.value === 'zh' ? 'CN' : 'EN';
});
</script>

<style scoped>
/* 主容器 - 使用flex布局 */
.app-container {
  display: flex;
  height: 100vh;
  overflow: hidden;
  margin: 0;
  padding: 0;
  background-color: #000000;
}

/* 侧边栏样式 */
.sidebar {
  width: 240px;
  background-color: #000000;
  border-right: 1px solid #334155;
  display: flex;
  flex-direction: column;
  padding: 1.5rem 0;
  position: fixed;
  left: 0;
  top: 0;
  height: 100vh;
  z-index: 100;
  transition: width 0.3s ease;
}

.sidebar.collapsed {
  width: 80px;
}

.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 1.5rem 1.5rem 1.5rem;
  border-bottom: 1px solid #334155;
  margin-bottom: 1.5rem;
}

.sidebar.collapsed .sidebar-header {
  padding: 0 1rem 1.5rem 1rem;
  flex-direction: column;
  gap: 1rem;
}

.sidebar-logo {
  display: flex;
  align-items: center;
}

.logo-text {
  font-size: 1.8rem;
  font-weight: 700;
  color: #f97316;
  text-transform: uppercase;
  letter-spacing: 1px;
  white-space: nowrap;
}

.logo-text-short {
  font-size: 1.8rem;
  font-weight: 700;
  color: #f97316;
  text-transform: uppercase;
}

.toggle-btn {
  background: none;
  border: 1px solid #334155;
  color: #94a3b8;
  cursor: pointer;
  padding: 0.5rem;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.3s ease;
}

.toggle-btn:hover {
  background-color: rgba(249, 115, 22, 0.1);
  border-color: #f97316;
  color: #f97316;
}

.toggle-btn svg {
  transition: transform 0.3s ease;
}

.toggle-btn svg.rotated {
  transform: rotate(180deg);
}

/* 侧边栏导航 */
.sidebar-nav {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0 1rem;
  flex: 1;
}

.sidebar.collapsed .sidebar-nav {
  padding: 0 0.5rem;
}

.sidebar-nav-item {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem 1.25rem;
  color: #94a3b8;
  text-decoration: none;
  transition: all 0.3s ease;
  border-radius: 8px;
  cursor: pointer;
  background: transparent;
  border: 1px solid transparent;
  white-space: nowrap;
  overflow: hidden;
}

.sidebar.collapsed .sidebar-nav-item {
  padding: 1rem;
  justify-content: center;
}

.sidebar-nav-item:hover {
  color: #f8fafc;
  background-color: rgba(249, 115, 22, 0.1);
}

.sidebar:not(.collapsed) .sidebar-nav-item:hover {
  transform: translateX(4px);
}

.sidebar-nav-item.active {
  background-color: rgba(249, 115, 22, 0.15);
  color: #f97316;
  font-weight: 600;
  border: 1px solid rgba(249, 115, 22, 0.3);
  box-shadow: 0 0 20px rgba(249, 115, 22, 0.2);
}

.nav-icon {
  flex-shrink: 0;
  transition: transform 0.3s ease;
}

.sidebar-nav-item:hover .nav-icon {
  transform: scale(1.1);
}

.sidebar-nav-item.active .nav-icon {
  color: #f97316;
}

.nav-text {
  font-size: 1rem;
  font-weight: 500;
  letter-spacing: 0.3px;
  opacity: 1;
  transition: opacity 0.2s ease;
}

.sidebar.collapsed .nav-text {
  opacity: 0;
  width: 0;
}

/* 右侧主区域 */
.main-wrapper {
  margin-left: 240px;
  flex: 1;
  display: flex;
  flex-direction: column;
  height: 100vh;
  overflow: hidden;
  transition: margin-left 0.3s ease;
}

.sidebar.collapsed ~ .main-wrapper {
  margin-left: 80px;
}

/* 顶部栏 */
.header {
  height: 70px;
  background-color: #000000;
  border-bottom: 1px solid #334155;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  padding: 0 2rem;
  position: relative;
  z-index: 50;
}

.user-info {
  display: flex;
  align-items: center;
  gap: 1.5rem;
}

.balance {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9rem;
}

.balance-label {
  color: #94a3b8;
}

.address-container {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.action-icon {
  background: none;
  border: none;
  color: #94a3b8;
  cursor: pointer;
  display: flex;
  align-items: center;
  padding: 2px;
  border-radius: 4px;
  transition: all 0.2s;
}

.action-icon:hover {
  color: #f97316;
  background-color: rgba(249, 115, 22, 0.1);
}

.address-display {
  font-family: 'Courier New', monospace;
  font-size: 0.85rem;
}

.address-text {
  color: #f97316;
  cursor: help;
}

.header-icons {
  display: flex;
  gap: 1.5rem;
  align-items: center;
}

.icon {
  font-size: 1.25rem;
  cursor: pointer;
  color: #cbd5e1;
  transition: color 0.2s ease;
  text-decoration: none;
}

.icon:hover {
  color: #f8fafc;
  text-decoration: underline solid 2px;
  text-underline-offset: 4px;
}

.language-toggle {
  background-color: #000000;
  color: #cbd5e1;
  border: 1px solid #334155;
  border-radius: 4px;
  padding: 0.5rem 1rem;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
}

.language-toggle:hover {
  color: #f8fafc;
  text-decoration: underline solid 2px;
  text-underline-offset: 4px;
  background-color: transparent;
}

.language-text {
  margin-right: 0.25rem;
}

/* 主内容区域 */
.main-content {
  flex: 1;
  overflow: hidden;
}

/* 主内容区 */
.content {
  height: 100%;
  padding: 1.5rem;
  overflow-y: auto;
}

/* Notification Styles */
.notification-container {
  position: relative;
  display: flex;
  align-items: center;
  padding-bottom: 20px;
  margin-bottom: -20px;
}

.notification-dot {
  position: absolute;
  top: -2px;
  right: -2px;
  width: 8px;
  height: 8px;
  background-color: #f97316;
  border-radius: 50%;
  border: 2px solid #000000;
}

/* Notification Dropdown Styles */
.notification-dropdown {
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  background-color: #000000;
  width: 300px;
  border-radius: 8px;
  border: 1px solid #334155;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
  z-index: 1000;
  overflow: hidden;
}

.dropdown-header {
  padding: 0.75rem 1rem;
  background-color: #000000;
  border-bottom: 1px solid #334155;
  font-weight: 600;
  color: #e2e8f0;
  font-size: 0.9rem;
}

.dropdown-list {
  max-height: 300px;
  overflow-y: auto;
}

.dropdown-item {
  padding: 0.75rem 1rem;
  border-bottom: 1px solid #334155;
  cursor: pointer;
  transition: all 0.2s;
}

.dropdown-item:last-child {
  border-bottom: none;
}

.dropdown-item:hover {
  background-color: #334155;
}

.dropdown-title {
  color: #e2e8f0;
  font-weight: 600;
  font-size: 0.9rem;
  margin-bottom: 0.25rem;
}

.dropdown-summary {
  color: #cbd5e1;
  font-size: 0.85rem;
  margin-bottom: 0.25rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.dropdown-time {
  color: #94a3b8;
  font-size: 0.75rem;
}

/* Modal Styles */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.notification-modal {
  background-color: #1e293b;
  border-radius: 8px;
  width: 400px;
  max-width: 90%;
  border: 1px solid #334155;
  overflow: hidden;
}

.modal-header {
  padding: 1rem;
  border-bottom: 1px solid #334155;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.modal-header h3 {
  margin: 0;
  color: #e2e8f0;
  font-size: 1.1rem;
}

.close-btn {
  background: none;
  border: none;
  color: #94a3b8;
  font-size: 1.5rem;
  cursor: pointer;
  padding: 0;
  line-height: 1;
}

.close-btn:hover {
  color: #e2e8f0;
}

.modal-body {
  padding: 1rem;
  max-height: 400px;
  overflow-y: auto;
}

.notification-content {
  color: #cbd5e1;
  font-size: 1rem;
  line-height: 1.6;
}

.no-notifications {
  text-align: center;
  color: #94a3b8;
  padding: 2rem;
}

/* User Dropdown Styles */
.user-dropdown-container {
  position: relative;
  display: flex;
  align-items: center;
  padding-bottom: 20px;
  margin-bottom: -20px;
}

.avatar-circle {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background-color: #334155;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #e2e8f0;
  border: 1px solid #475569;
  transition: all 0.2s;
}

.user-avatar-icon:hover .avatar-circle {
  border-color: #f97316;
  background-color: #1e293b;
}

.user-dropdown {
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  background-color: #000000;
  width: 250px;
  border-radius: 8px;
  border: 1px solid #334155;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
  z-index: 1000;
  overflow: hidden;
}

.user-dropdown-header {
  padding: 1rem;
  background-color: #000000;
  border-bottom: 1px solid #334155;
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.dropdown-avatar {
  background-color: #334155;
  padding: 0.5rem;
  border-radius: 50%;
  color: #94a3b8;
}

.dropdown-username {
  font-weight: 600;
  color: #e2e8f0;
  font-size: 1rem;
}

.user-dropdown-menu {
  padding: 0.5rem;
}

.menu-item {
  display: flex;
  align-items: center;
  padding: 0.75rem;
  color: #cbd5e1;
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.2s;
  text-decoration: none;
}

.menu-item:hover {
  background-color: #334155;
  color: #f8fafc;
}

.menu-icon {
  margin-right: 0.75rem;
  font-size: 1.1rem;
}

.menu-text {
  flex: 1;
  font-size: 0.9rem;
}

.menu-value {
  color: #f97316;
  font-weight: 600;
  font-size: 0.9rem;
}

.menu-divider {
  height: 1px;
  background-color: #334155;
  margin: 0.5rem 0;
}

.menu-item.logout {
  color: #ef4444;
}

.menu-item.logout:hover {
  background-color: rgba(239, 68, 68, 0.1);
}

.menu-item-address {
  padding: 0.75rem;
  color: #cbd5e1;
  border-radius: 4px;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.menu-item-address:hover {
   background-color: #334155;
}

.menu-item-row {
  display: flex;
  align-items: center;
}

.wallet-address-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background-color: #000000;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  margin-left: 1.85rem;
  border: 1px solid #334155;
}

.wallet-address {
  font-family: 'Courier New', monospace;
  font-size: 0.8rem;
  color: #f97316;
}

.copy-btn-small {
  background: none;
  border: none;
  color: #94a3b8;
  cursor: pointer;
  padding: 2px;
  display: flex;
  align-items: center;
  border-radius: 2px;
  transition: all 0.2s;
}

.copy-btn-small:hover {
  color: #e2e8f0;
  background-color: rgba(255, 255, 255, 0.1);
}
</style>