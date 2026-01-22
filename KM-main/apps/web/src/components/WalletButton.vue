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

      <!-- 授权状态指示器 -->
      <div 
        v-if="userStore.isLoggedIn" 
        class="approval-indicator" 
        :class="approvalClass"
        :title="approvalTitle"
        @click="handleApprovalClick"
      >
        <span class="approval-icon">{{ approvalIcon }}</span>
        <span class="approval-text">{{ approvalText }}</span>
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
const isManuallyLoggedOut = ref(false);  // 防止登出后自动重新登录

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
    // 注意：用户手动登出时不自动重新登录
    if (!userStore.isLoggedIn && !savedToken && provider && !isLoggingIn.value && !isManuallyLoggedOut.value) {
      await performLogin();
    }
  } else {
    userStore.walletAddress = '';
    localStorage.removeItem('walletAddress');
    // 钱包断开时重置标志，允许下次连接时自动登录
    isManuallyLoggedOut.value = false;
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

// 授权状态显示
const approvalClass = computed(() => {
  if (userStore.isApproved === null) return 'unknown';
  return userStore.isApproved ? 'approved' : 'not-approved';
});

const approvalIcon = computed(() => {
  if (userStore.isApproved === null) return '•';
  return userStore.isApproved ? '✓' : '⚠';
});

const approvalText = computed(() => {
  if (userStore.isApproved === null) return '检查中';
  return userStore.isApproved ? '已授权' : '未授权';
});

const approvalTitle = computed(() => {
  if (userStore.isApproved === null) return '正在检查授权状态...';
  return userStore.isApproved 
    ? '已授权平台扣款，可正常下注' 
    : '未授权，首次下注时需要授权';
});

// 点击授权状态时的处理
async function handleApprovalClick() {
  if (userStore.isApproved === false) {
    // 未授权时，引导用户去下注页面
    const { ElMessage } = await import('element-plus');
    ElMessage.info('请在下注时完成授权');
  } else {
    // 已授权或未知状态时，刷新授权状态
    await userStore.fetchApprovalStatus();
  }
}

// 打开 Web3Modal 连接界面
function handleConnect() {
  isManuallyLoggedOut.value = false;  // 用户主动连接，允许自动登录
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
    
    // 6. 获取授权状态
    await userStore.fetchApprovalStatus();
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
  isManuallyLoggedOut.value = true;  // 标记为手动断开
  web3Disconnect();
  userStore.disconnect();
}

// 登出（保持钱包连接）
function handleLogout() {
  isManuallyLoggedOut.value = true;  // 标记为手动登出，阻止自动重新登录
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
}

/* 连接按钮 - 品牌风格 */
.connect-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1.25rem;
  background: var(--color-brand);
  border: none;
  border-radius: var(--border-radius);
  color: #FFFFFF;
  font-weight: 600;
  font-size: 0.875rem;
  cursor: pointer;
  transition: all 0.2s ease;
  box-shadow: var(--shadow-sm);
}

.connect-btn:hover:not(:disabled) {
  background: var(--color-brand-hover);
  transform: translateY(-1px);
  box-shadow: var(--shadow-md);
}

.connect-btn:active:not(:disabled) {
  transform: translateY(0);
}

.connect-btn:disabled {
  opacity: 0.7;
  cursor: not-allowed;
  background: var(--bg-tertiary);
  color: var(--text-secondary);
}

.wallet-icon {
  display: flex;
  align-items: center;
}

/* 钱包卡片 - 扁平化风格 */
.wallet-card {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0.5rem;
  background: var(--bg-tertiary);
  border: 1px solid var(--border-main);
  border-radius: var(--border-radius);
  transition: all 0.2s ease;
}

.wallet-card.logged-in {
  border-color: var(--color-brand);
  background: var(--color-brand-bg);
}

/* 网络指示器 */
.network-indicator {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.375rem 0.625rem;
  background: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: var(--border-radius-sm);
  font-size: 0.75rem;
  font-weight: 500;
}

.network-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--color-warning); /* Default/Unknown */
}

/* 主网 - 品牌色或特定色 */
.network-indicator.bsc-mainnet .network-dot {
  background: #f0b90b; /* BSC Yellow serves as brand logic for network */
}

/* 测试网 - 绿色 */
.network-indicator.bsc-testnet .network-dot {
  background: var(--color-success);
}

.network-name {
  color: var(--text-secondary);
}

/* 授权状态指示器 */
.approval-indicator {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.375rem 0.625rem;
  background: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: var(--border-radius-sm);
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.approval-indicator:hover {
  border-color: var(--border-hover);
}

.approval-indicator.approved {
  background: var(--color-success-bg, rgba(34, 197, 94, 0.1));
  border-color: var(--color-success);
  color: var(--color-success);
}

.approval-indicator.not-approved {
  background: var(--color-warning-bg, rgba(245, 158, 11, 0.1));
  border-color: var(--color-warning);
  color: var(--color-warning);
}

.approval-indicator.unknown {
  color: var(--text-tertiary);
}

.approval-icon {
  font-size: 0.875rem;
}

.approval-text {
  white-space: nowrap;
}

/* 地址显示 */
.address-pill {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.375rem 0.75rem;
  background: var(--bg-card);
  border: 1px solid var(--border-main);
  border-radius: var(--border-radius-sm);
  cursor: pointer;
  transition: all 0.2s ease;
}

.address-pill:hover {
  background: var(--bg-card-hover);
  border-color: var(--border-hover);
}

.address-text {
  font-family: 'Inter', monospace;
  font-size: 0.875rem;
  color: var(--text-primary);
  font-weight: 500;
}

.copy-icon {
  color: var(--text-tertiary);
  transition: color 0.2s;
}

.address-pill:hover .copy-icon {
  color: var(--color-brand);
}

/* 操作按钮 */
.wallet-actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  margin-left: 0.25rem;
}

.action-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: var(--border-radius-sm);
  cursor: pointer;
  transition: all 0.2s;
}

.action-btn.sign-in {
  padding: 0.375rem 0.75rem;
  background: var(--color-brand);
  color: #FFFFFF;
  font-weight: 600;
  font-size: 0.8125rem;
}

.action-btn.sign-in:hover:not(:disabled) {
  background: var(--color-brand-hover);
}

.action-btn.disconnect {
  padding: 0.375rem;
  background: transparent;
  color: var(--text-secondary);
}

.action-btn.disconnect:hover {
  color: var(--color-error);
  background: var(--color-error-bg);
}

/* 加载动画 */
.loading-spinner {
  width: 16px;
  height: 16px;
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-top-color: currentColor;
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
  background: var(--bg-card);
  border: 1px solid var(--color-error);
  border-radius: var(--border-radius);
  box-shadow: var(--shadow-md);
  z-index: 100;
  min-width: 200px;
}

.error-icon {
  flex-shrink: 0;
  color: var(--color-error);
}

.error-text {
  color: var(--text-primary);
  font-size: 0.8125rem;
}

.close-error {
  flex-shrink: 0;
  background: none;
  border: none;
  color: var(--text-secondary);
  font-size: 1.25rem;
  cursor: pointer;
  padding: 0;
  margin-left: auto;
}

.close-error:hover {
  color: var(--text-primary);
}

/* 复制成功提示 */
.copied-toast {
  position: absolute;
  top: 120%;
  left: 50%;
  transform: translateX(-50%);
  padding: 0.375rem 0.75rem;
  background: var(--color-success);
  color: white;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 500;
  white-space: nowrap;
  box-shadow: var(--shadow-sm);
  z-index: 101;
}

/* 过渡动画 */
.fade-enter-active,
.fade-leave-active {
  transition: all 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
