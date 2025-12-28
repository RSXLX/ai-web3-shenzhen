<template>
  <div class="wallet-section" :class="{ 'has-error': userStore.error }">
    <!-- 未连接状态 - 现代化按钮 -->
    <button 
      v-if="!isConnected" 
      class="connect-btn"
      @click="handleConnect" 
      :disabled="isLoading"
    >
      <span v-if="isLoading" class="loading-spinner"></span>
      <span v-else class="wallet-icon">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M19 7H5C3.89543 7 3 7.89543 3 9V18C3 19.1046 3.89543 20 5 20H19C20.1046 20 21 19.1046 21 18V9C21 7.89543 20.1046 7 19 7Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M16 14C16 14.5523 15.5523 15 15 15C14.4477 15 14 14.5523 14 14C14 13.4477 14.4477 13 15 13C15.5523 13 16 13.4477 16 14Z" fill="currentColor"/>
          <path d="M3 9L12 2L21 9" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </span>
      <span class="btn-text">{{ isLoading ? t('wallet.connecting') : t('wallet.connect') }}</span>
    </button>

    <!-- 已连接状态 - 地址卡片 -->
    <div v-else class="wallet-card" :class="{ 'logged-in': userStore.isLoggedIn }">
      <!-- 网络指示器 -->
      <div class="network-indicator" :class="networkClass" :title="networkName">
        <span class="network-dot"></span>
        <span class="network-name">{{ networkShort }}</span>
      </div>

      <!-- 地址显示 -->
      <div class="address-pill" @click="copyAddress">
        <span class="address-text">{{ displayAddress }}</span>
        <svg class="copy-icon" width="14" height="14" viewBox="0 0 24 24" fill="none">
          <rect x="9" y="9" width="13" height="13" rx="2" stroke="currentColor" stroke-width="2"/>
          <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" stroke="currentColor" stroke-width="2"/>
        </svg>
      </div>

      <!-- 操作按钮 -->
      <div class="wallet-actions">
        <button 
          v-if="!userStore.isLoggedIn" 
          class="action-btn sign-in"
          @click="handleLogin"
          :disabled="isLoading"
        >
          <span v-if="isLoading" class="loading-spinner small"></span>
          <span v-else>{{ t('wallet.signIn') }}</span>
        </button>
        
        <button 
          class="action-btn disconnect" 
          @click="userStore.isLoggedIn ? handleLogout() : handleDisconnect()"
          :title="userStore.isLoggedIn ? t('wallet.logout') : '断开连接'"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            <polyline points="16,17 21,12 16,7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            <line x1="21" y1="12" x2="9" y2="12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          </svg>
        </button>
      </div>
    </div>

    <!-- 错误提示气泡 -->
    <Transition name="fade">
      <div v-if="userStore.error" class="error-toast">
        <svg class="error-icon" width="16" height="16" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2"/>
          <line x1="12" y1="8" x2="12" y2="12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          <circle cx="12" cy="16" r="1" fill="currentColor"/>
        </svg>
        <span class="error-text">{{ userStore.error }}</span>
        <button class="close-error" @click="userStore.error = ''">×</button>
      </div>
    </Transition>

    <!-- 复制成功提示 -->
    <Transition name="fade">
      <div v-if="showCopied" class="copied-toast">✓ 已复制</div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useWeb3ModalAccount, useWeb3Modal, useWeb3ModalProvider, useDisconnect } from '@web3modal/ethers5/vue';
import { ethers } from 'ethers';
import { useUserStore } from '../stores/user';
import { getNonce, verify } from '../api/auth';

const { t } = useI18n();
const userStore = useUserStore();

// Web3Modal hooks
const { open } = useWeb3Modal();
const { address, isConnected, chainId } = useWeb3ModalAccount();
const { walletProvider } = useWeb3ModalProvider();
const { disconnect: web3Disconnect } = useDisconnect();

const showCopied = ref(false);
const isLoggingIn = ref(false);

// 同步 Web3Modal 状态到 userStore，并在连接成功后自动签名登录
watch([isConnected, address, walletProvider], async ([connected, addr, provider]) => {
  if (connected && addr) {
    userStore.walletAddress = addr;
    localStorage.setItem('walletAddress', addr);
    
    // 检查是否已有保存的 token（页面刷新场景）
    const savedToken = localStorage.getItem('userToken');
    if (savedToken && !userStore.isLoggedIn) {
      // 恢复登录状态，无需重新签名
      userStore.token = savedToken;
      userStore.fetchProfile();
      return;
    }
    
    // 连接成功但尚未登录且无保存 token 时，自动触发签名登录
    if (!userStore.isLoggedIn && !savedToken && provider && !isLoggingIn.value) {
      await performLogin();
    }
  } else {
    userStore.walletAddress = '';
    localStorage.removeItem('walletAddress');
  }
}, { immediate: true });

// 监听错误自动消失
watch(() => userStore.error, (error) => {
  if (error) {
    setTimeout(() => {
      userStore.error = '';
    }, 6000);
  }
});

// 网络信息 - 使用 Web3Modal 的 chainId
const networkClass = computed(() => {
  const id = chainId.value;
  if (id === 56) return 'bsc-mainnet';
  if (id === 97) return 'bsc-testnet';
  return 'unknown';
});

const networkName = computed(() => {
  const id = chainId.value;
  if (id === 56) return 'BSC Mainnet';
  if (id === 97) return 'BSC Testnet';
  return id ? `Chain ${id}` : 'Unknown';
});

const networkShort = computed(() => {
  const id = chainId.value;
  if (id === 56) return 'BSC';
  if (id === 97) return 'tBSC';
  return id ? id.toString() : '?';
});

// 截断显示地址
const displayAddress = computed(() => {
  const addr = address.value || userStore.walletAddress;
  if (!addr || addr.length < 10) return addr || '';
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
});

// 是否正在加载
const isLoading = computed(() => userStore.isLoading || isLoggingIn.value);

// 打开 Web3Modal 连接界面
function handleConnect() {
  open();
}

// 执行 SIWE 登录流程
async function performLogin() {
  if (!walletProvider.value || !address.value) {
    userStore.error = '请先连接钱包';
    return;
  }

  try {
    isLoggingIn.value = true;
    userStore.error = '';

    const currentChainId = chainId.value || 97;
    
    // 检查是否在支持的链上
    if (currentChainId !== 56 && currentChainId !== 97) {
      userStore.error = '请切换到 BSC 网络';
      return;
    }

    // 1. 获取登录挑战
    const { challenge_id, message } = await getNonce(address.value, currentChainId);

    // 2. 使用 Web3Modal provider 签名
    const provider = new ethers.providers.Web3Provider(walletProvider.value);
    const signer = provider.getSigner();
    const signature = await signer.signMessage(message);

    // 3. 验证签名获取 token
    const { token } = await verify(challenge_id, address.value, signature);

    // 4. 保存 token
    userStore.token = token;
    localStorage.setItem('userToken', token);

    // 5. 获取用户信息
    await userStore.fetchProfile();
  } catch (e: any) {
    console.error('登录失败:', e);
    userStore.error = e.message || '登录失败';
  } finally {
    isLoggingIn.value = false;
  }
}

// 手动触发登录（按钮点击）
function handleLogin() {
  performLogin();
}

// 断开钱包连接
function handleDisconnect() {
  web3Disconnect();
  userStore.disconnect();
}

// 登出（保持钱包连接）
function handleLogout() {
  userStore.logout();
}

// 复制地址
async function copyAddress() {
  const addr = address.value || userStore.walletAddress;
  if (addr) {
    await navigator.clipboard.writeText(addr);
    showCopied.value = true;
    setTimeout(() => {
      showCopied.value = false;
    }, 2000);
  }
}

// 初始化时恢复登录状态
onMounted(() => {
  userStore.init();
});
</script>

<style scoped>
.wallet-section {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

/* 连接按钮 - 现代渐变风格 */
.connect-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1.25rem;
  background: linear-gradient(135deg, #f97316, #ea580c);
  border: none;
  border-radius: 12px;
  color: white;
  font-weight: 600;
  font-size: 0.9rem;
  cursor: pointer;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  box-shadow: 0 4px 14px rgba(249, 115, 22, 0.4);
}

.connect-btn:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(249, 115, 22, 0.5);
}

.connect-btn:active:not(:disabled) {
  transform: translateY(0);
}

.connect-btn:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

.wallet-icon {
  display: flex;
  align-items: center;
}

/* 钱包卡片 - 玻璃态效果 */
.wallet-card {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.375rem 0.5rem;
  background: rgba(30, 41, 59, 0.8);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(71, 85, 105, 0.5);
  border-radius: 14px;
  transition: all 0.3s;
}

.wallet-card.logged-in {
  border-color: rgba(16, 185, 129, 0.5);
  box-shadow: 0 0 20px rgba(16, 185, 129, 0.15);
}

/* 网络指示器 */
.network-indicator {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.625rem;
  background: rgba(51, 65, 85, 0.6);
  border-radius: 8px;
  font-size: 0.75rem;
  font-weight: 500;
}

.network-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  animation: pulse 2s infinite;
}

.network-indicator.bsc-mainnet .network-dot {
  background: #f0b90b;
}

.network-indicator.bsc-testnet .network-dot {
  background: #10b981;
}

.network-indicator.unknown .network-dot {
  background: #f59e0b;
}

.network-name {
  color: #94a3b8;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

/* 地址显示 */
.address-pill {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.375rem 0.625rem;
  background: rgba(15, 23, 42, 0.6);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
}

.address-pill:hover {
  background: rgba(51, 65, 85, 0.6);
}

.address-text {
  font-family: 'SF Mono', 'Fira Code', monospace;
  font-size: 0.85rem;
  color: #e2e8f0;
  letter-spacing: 0.02em;
}

.copy-icon {
  color: #64748b;
  transition: color 0.2s;
}

.address-pill:hover .copy-icon {
  color: #f97316;
}

/* 操作按钮 */
.wallet-actions {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

.action-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
}

.action-btn.sign-in {
  padding: 0.375rem 0.875rem;
  background: linear-gradient(135deg, #3b82f6, #2563eb);
  color: white;
  font-weight: 600;
  font-size: 0.85rem;
}

.action-btn.sign-in:hover:not(:disabled) {
  background: linear-gradient(135deg, #2563eb, #1d4ed8);
  transform: scale(1.02);
}

.action-btn.disconnect {
  padding: 0.375rem;
  background: transparent;
  color: #64748b;
}

.action-btn.disconnect:hover {
  color: #ef4444;
  background: rgba(239, 68, 68, 0.1);
}

/* 加载动画 */
.loading-spinner {
  width: 18px;
  height: 18px;
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-top-color: white;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

.loading-spinner.small {
  width: 14px;
  height: 14px;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* 错误提示 */
.error-toast {
  position: absolute;
  top: 100%;
  right: 0;
  margin-top: 0.75rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  background: linear-gradient(135deg, #7f1d1d, #991b1b);
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: 10px;
  box-shadow: 0 4px 20px rgba(239, 68, 68, 0.3);
  z-index: 100;
  max-width: 320px;
}

.error-icon {
  flex-shrink: 0;
  color: #fca5a5;
}

.error-text {
  color: #fecaca;
  font-size: 0.85rem;
  line-height: 1.4;
}

.close-error {
  flex-shrink: 0;
  background: none;
  border: none;
  color: #fca5a5;
  font-size: 1.25rem;
  cursor: pointer;
  padding: 0 0.25rem;
  opacity: 0.7;
  transition: opacity 0.2s;
}

.close-error:hover {
  opacity: 1;
}

/* 复制成功提示 */
.copied-toast {
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  margin-top: 0.5rem;
  padding: 0.5rem 1rem;
  background: rgba(16, 185, 129, 0.9);
  color: white;
  border-radius: 6px;
  font-size: 0.85rem;
  font-weight: 500;
  white-space: nowrap;
}

/* 过渡动画 */
.fade-enter-active,
.fade-leave-active {
  transition: all 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}
</style>
