<template>
  <div class="wallet-section">
    <!-- Web3Modal 按钮 - 简洁的一键连接 -->
    <w3m-button 
      :balance="showBalance ? 'show' : 'hide'" 
      size="md"
    />
    
    <!-- 网络切换按钮 -->
    <w3m-network-button v-if="isConnected" />
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted } from 'vue';
import { useWeb3ModalAccount, useWeb3ModalProvider, useDisconnect } from '@web3modal/ethers5/vue';
import { useUserStore } from '../stores/user';

// Web3Modal hooks
const { address, isConnected, chainId } = useWeb3ModalAccount();
const { walletProvider } = useWeb3ModalProvider();
const { disconnect: _disconnect } = useDisconnect(); void _disconnect; // 保留供将来使用

// 用户 store
const userStore = useUserStore();

// 是否显示余额
const showBalance = ref(true);

// 监听连接状态变化
watch([isConnected, address], async ([connected, addr]) => {
  if (connected && addr) {
    // 更新 userStore 的钱包地址
    userStore.walletAddress = addr;
    localStorage.setItem('walletAddress', addr);
    
    // 自动进行 SIWE 登录
    if (!userStore.isLoggedIn) {
      try {
        await performSiweLogin();
      } catch (e: any) {
        console.error('SIWE 登录失败:', e);
        userStore.error = e.message || '登录失败';
      }
    }
  } else {
    // 断开连接时清理状态
    userStore.disconnect();
  }
});

// 监听链变化
watch(chainId, (newChainId) => {
  if (newChainId && newChainId !== 56 && newChainId !== 97) {
    console.warn('当前网络不受支持，请切换到 BSC');
  }
});

// SIWE 登录
async function performSiweLogin() {
  if (!walletProvider.value || !address.value) return;

  const { ethers } = await import('ethers');
  const provider = new ethers.providers.Web3Provider(walletProvider.value);
  const signer = provider.getSigner();
  const currentChainId = chainId.value || 97;

  // 获取 nonce
  const { getNonce, verify } = await import('../api/auth');
  const { challenge_id, message } = await getNonce(address.value, currentChainId);

  // 签名
  const signature = await signer.signMessage(message);

  // 验证
  const { token } = await verify(challenge_id, address.value, signature);

  // 保存 token
  userStore.token = token;
  localStorage.setItem('userToken', token);

  // 获取用户信息
  await userStore.fetchProfile();
}

onMounted(() => {
  // 初始化时检查是否已连接
  if (isConnected.value && address.value) {
    userStore.walletAddress = address.value;
  }
});
</script>

<style scoped>
.wallet-section {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

/* 自定义 Web3Modal 按钮样式覆盖 */
:deep(w3m-button) {
  --w3m-accent: #DD9656;
}

:deep(w3m-network-button) {
  --w3m-accent: #DD9656;
}
</style>
