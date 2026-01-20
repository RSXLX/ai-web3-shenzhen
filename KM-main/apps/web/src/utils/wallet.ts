import { ethers } from 'ethers';

declare global {
  interface Window {
    ethereum?: any;
  }
}

/**
 * 检查是否安装了 MetaMask
 */
export function isMetaMaskInstalled(): boolean {
  return typeof window !== 'undefined' && !!window.ethereum?.isMetaMask;
}

/**
 * 连接 MetaMask 钱包
 */
export async function connectMetaMask(): Promise<string> {
  if (!isMetaMaskInstalled()) {
    throw new Error('请安装 MetaMask 钱包插件');
  }

  const accounts = await window.ethereum.request({
    method: 'eth_requestAccounts',
  });

  if (!accounts || accounts.length === 0) {
    throw new Error('未能获取钱包地址');
  }

  return accounts[0];
}

/**
 * 获取当前链 ID
 */
export async function getChainId(): Promise<number> {
  if (!isMetaMaskInstalled()) {
    throw new Error('请安装 MetaMask 钱包插件');
  }

  const chainIdHex = await window.ethereum.request({
    method: 'eth_chainId',
  });

  return parseInt(chainIdHex, 16);
}

/**
 * 使用钱包签名消息
 */
export async function signMessage(message: string): Promise<string> {
  if (!isMetaMaskInstalled()) {
    throw new Error('请安装 MetaMask 钱包插件');
  }

  const provider = new ethers.providers.Web3Provider(window.ethereum);
  const signer = provider.getSigner();
  const signature = await signer.signMessage(message);
  
  return signature;
}

/**
 * 截断显示钱包地址
 */
export function formatAddress(address: string): string {
  if (!address || address.length < 10) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

/**
 * 监听账户变化
 */
export function onAccountsChanged(callback: (accounts: string[]) => void): void {
  if (isMetaMaskInstalled()) {
    window.ethereum.on('accountsChanged', callback);
  }
}

/**
 * 监听链变化
 */
export function onChainChanged(callback: (chainId: string) => void): void {
  if (isMetaMaskInstalled()) {
    window.ethereum.on('chainChanged', callback);
  }
}

/**
 * 切换到指定链
 */
export async function switchChain(chainId: number): Promise<void> {
  if (!isMetaMaskInstalled()) {
    throw new Error('请安装 MetaMask 钱包插件');
  }

  const chainIdHex = `0x${chainId.toString(16)}`;
  
  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: chainIdHex }],
    });
  } catch (error: any) {
    // 如果链不存在，尝试添加
    if (error.code === 4902) {
      if (chainId === 56) {
        await addBscMainnet();
      } else if (chainId === 97) {
        await addBscTestnet();
      } else {
        throw new Error(`不支持添加链 ${chainId}`);
      }
    } else {
      throw error;
    }
  }
}

/**
 * 添加 BSC 主网
 */
async function addBscMainnet(): Promise<void> {
  await window.ethereum.request({
    method: 'wallet_addEthereumChain',
    params: [{
      chainId: '0x38',
      chainName: 'BNB Smart Chain',
      nativeCurrency: {
        name: 'BNB',
        symbol: 'BNB',
        decimals: 18,
      },
      rpcUrls: ['https://bsc-dataseed.binance.org/'],
      blockExplorerUrls: ['https://bscscan.com/'],
    }],
  });
}

/**
 * 添加 BSC 测试网
 */
async function addBscTestnet(): Promise<void> {
  await window.ethereum.request({
    method: 'wallet_addEthereumChain',
    params: [{
      chainId: '0x61',
      chainName: 'BNB Smart Chain Testnet',
      nativeCurrency: {
        name: 'tBNB',
        symbol: 'tBNB',
        decimals: 18,
      },
      rpcUrls: ['https://data-seed-prebsc-1-s1.binance.org:8545/'],
      blockExplorerUrls: ['https://testnet.bscscan.com/'],
    }],
  });
}

/**
 * 检查是否在支持的 BSC 链上
 */
export async function isSupportedChain(): Promise<boolean> {
  const chainId = await getChainId();
  return chainId === 56 || chainId === 97;
}
