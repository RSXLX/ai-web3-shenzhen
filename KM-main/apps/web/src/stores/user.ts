import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { connectMetaMask, signMessage, getChainId, formatAddress, onAccountsChanged, checkKmarkAllowance } from '../utils/wallet';
import { getNonce, verify, logout as apiLogout } from '../api/auth';
import { getProfile, getStats, getOrders, uploadAvatar, getBalance, type UserProfile, type UserStats, type UserOrder } from '../api/user';

export const useUserStore = defineStore('user', () => {
  // 状态
  const walletAddress = ref<string>('');
  const token = ref<string>('');
  const userProfile = ref<UserProfile | null>(null);
  const userStats = ref<UserStats | null>(null);
  const userOrders = ref<UserOrder[]>([]);
  const ordersTotal = ref(0);
  const ordersPage = ref(1);
  const ordersPageSize = ref(20);
  const balance = ref<string>('0');
  const isApproved = ref<boolean | null>(null);  // null=未知, true=已授权, false=未授权
  const isLoading = ref(false);
  const error = ref<string>('');

  // 计算属性
  const isConnected = computed(() => !!walletAddress.value);
  const isLoggedIn = computed(() => !!token.value);
  const displayAddress = computed(() => formatAddress(walletAddress.value));

  // 初始化：从 localStorage 恢复状态
  function init() {
    const savedAddress = localStorage.getItem('walletAddress');
    const savedToken = localStorage.getItem('userToken');
    
    if (savedAddress) {
      walletAddress.value = savedAddress;
    }
    if (savedToken) {
      token.value = savedToken;
      // 自动获取用户信息
      if (savedAddress) {
        fetchProfile();
      }
    }

    // 监听账户变化
    onAccountsChanged((accounts: string[]) => {
      if (accounts.length === 0) {
        disconnect();
      } else {
        const newAddress = accounts[0];
        if (newAddress && walletAddress.value && newAddress.toLowerCase() !== walletAddress.value.toLowerCase()) {
          // 账户切换，需要重新登录
          disconnect();
          walletAddress.value = newAddress;
          localStorage.setItem('walletAddress', newAddress);
        }
      }
    });
  }

  // 连接钱包
  async function connect() {
    try {
      isLoading.value = true;
      error.value = '';
      
      const address = await connectMetaMask();
      walletAddress.value = address;
      localStorage.setItem('walletAddress', address);
      
      return address;
    } catch (e: any) {
      error.value = e.message || '连接钱包失败';
      throw e;
    } finally {
      isLoading.value = false;
    }
  }

  // SIWE 登录
  async function login() {
    if (!walletAddress.value) {
      throw new Error('请先连接钱包');
    }

    try {
      isLoading.value = true;
      error.value = '';

      // 1. 获取链 ID 并检查是否支持
      const chainId = await getChainId();
      
      // 如果不是 BSC 链，提示用户切换
      if (chainId !== 56 && chainId !== 97) {
        error.value = '请切换到 BSC 网络 (主网: 56 或 测试网: 97)';
        isLoading.value = false;
        
        // 尝试自动切换到 BSC 测试网
        try {
          const { switchChain } = await import('../utils/wallet');
          await switchChain(97); // 默认切换到测试网
          error.value = '';
        } catch (switchError: any) {
          console.error('切换网络失败:', switchError);
          throw new Error('请手动切换到 BSC 网络');
        }
        isLoading.value = true;
      }
      
      // 重新获取链 ID（可能已切换）
      const currentChainId = await getChainId();
      
      // 2. 获取登录挑战
      const { challenge_id, message } = await getNonce(walletAddress.value, currentChainId);
      
      // 3. 签名消息
      const signature = await signMessage(message);
      
      // 4. 验证签名
      const { token: newToken } = await verify(challenge_id, walletAddress.value, signature);
      
      // 5. 保存 Token
      token.value = newToken;
      localStorage.setItem('userToken', newToken);
      
      // 6. 获取用户信息
      await fetchProfile();
      
      // 7. 检查授权状态
      await fetchApprovalStatus();
      
      return newToken;
    } catch (e: any) {
      error.value = e.message || '登录失败';
      throw e;
    } finally {
      isLoading.value = false;
    }
  }

  // 连接并登录（一步完成）
  async function connectAndLogin() {
    await connect();
    await login();
  }

  // 获取用户档案
  async function fetchProfile() {
    if (!walletAddress.value) return;

    try {
      userProfile.value = await getProfile(walletAddress.value, token.value);
    } catch (e: any) {
      console.error('获取用户档案失败:', e);
    }
  }

  // 获取用户统计
  async function fetchStats() {
    if (!walletAddress.value) return;

    try {
      userStats.value = await getStats(walletAddress.value, token.value);
    } catch (e: any) {
      console.error('获取用户统计失败:', e);
    }
  }

  // 获取用户余额
  async function fetchBalance() {
    if (!walletAddress.value) return;

    try {
      balance.value = await getBalance(walletAddress.value, token.value);
    } catch (e: any) {
      console.error('获取用户余额失败:', e);
    }
  }

  // 获取授权状态
  async function fetchApprovalStatus() {
    if (!walletAddress.value) {
      isApproved.value = null;
      return;
    }

    try {
      const result = await checkKmarkAllowance(walletAddress.value);
      isApproved.value = result.isApproved;
      console.log('[fetchApprovalStatus] isApproved:', result.isApproved, 'allowance:', result.allowance);
    } catch (e: any) {
      console.error('获取授权状态失败:', e);
      isApproved.value = null;
    }
  }

  // 获取用户订单
  // 获取用户订单
  async function fetchOrders(page: number = 1, pageSize: number = 20, status?: string) {
    if (!walletAddress.value) return;

    try {
      const response = await getOrders(walletAddress.value, { page, page_size: pageSize, status }, token.value);
      userOrders.value = response.orders;
      ordersTotal.value = response.total;
      ordersPage.value = response.page;
      ordersPageSize.value = response.page_size;
    } catch (e: any) {
      console.error('获取用户订单失败:', e);
    }
  }

  // 上传头像
  async function uploadUserAvatar(file: File) {
    if (!walletAddress.value) return;
    try {
      isLoading.value = true;
      const updatedProfile = await uploadAvatar(walletAddress.value, file, token.value);
      userProfile.value = updatedProfile;
      return updatedProfile;
    } catch (e: any) {
      error.value = e.message || '上传头像失败';
      throw e;
    } finally {
      isLoading.value = false;
    }
  }

  // 登出
  async function logout() {
    try {
      await apiLogout();
    } catch (e) {
      // 忽略登出错误
    }
    
    token.value = '';
    userProfile.value = null;
    userStats.value = null;
    userOrders.value = [];
    isApproved.value = null;
    localStorage.removeItem('userToken');
  }

  // 断开连接
  function disconnect() {
    logout();
    walletAddress.value = '';
    localStorage.removeItem('walletAddress');
  }

  return {
    // 状态
    walletAddress,
    token,
    userProfile,
    userStats,
    userOrders,
    ordersTotal,
    ordersPage,
    ordersPageSize,
    balance,
    isApproved,
    isLoading,
    error,
    
    // 计算属性
    isConnected,
    isLoggedIn,
    displayAddress,
    
    // 方法
    init,
    connect,
    login,
    connectAndLogin,
    fetchProfile,
    fetchStats,
    fetchBalance,
    fetchApprovalStatus,
    fetchOrders,
    uploadUserAvatar,
    logout,
    disconnect,
  };
});
