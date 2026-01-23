import { ethers } from 'ethers';
import type { ExternalProvider } from '@ethersproject/providers';

// Ethereum Provider 类型定义（兼容 MetaMask 和 ethers）
interface EthereumProvider extends ExternalProvider {
  isMetaMask?: boolean;
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on: (event: string, callback: (...args: unknown[]) => void) => void;
  removeListener: (event: string, callback: (...args: unknown[]) => void) => void;
}

/**
 * 获取 ethereum provider（类型安全）
 */
function getEthereumProvider(): EthereumProvider | undefined {
  if (typeof window !== 'undefined' && (window as any).ethereum) {
    return (window as any).ethereum as EthereumProvider;
  }
  return undefined;
}

/**
 * 检查是否安装了 MetaMask
 */
export function isMetaMaskInstalled(): boolean {
  const provider = getEthereumProvider();
  return !!provider?.isMetaMask;
}

/**
 * 连接 MetaMask 钱包
 */
export async function connectMetaMask(): Promise<string> {
  const provider = getEthereumProvider();
  if (!provider) {
    throw new Error('请安装 MetaMask 钱包插件');
  }

  const accounts = await provider.request({
    method: 'eth_requestAccounts',
  }) as string[];

  const firstAccount = accounts[0];
  if (!firstAccount) {
    throw new Error('未能获取钱包地址');
  }

  return firstAccount;
}

/**
 * 获取当前链 ID
 */
export async function getChainId(): Promise<number> {
  const provider = getEthereumProvider();
  if (!provider) {
    throw new Error('请安装 MetaMask 钱包插件');
  }

  const chainIdHex = await provider.request({
    method: 'eth_chainId',
  }) as string;

  return parseInt(chainIdHex, 16);
}

/**
 * 使用钱包签名消息
 */
export async function signMessage(message: string): Promise<string> {
  const ethereumProvider = getEthereumProvider();
  if (!ethereumProvider) {
    throw new Error('请安装 MetaMask 钱包插件');
  }

  const provider = new ethers.providers.Web3Provider(ethereumProvider);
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
  const provider = getEthereumProvider();
  if (provider) {
    provider.on('accountsChanged', callback as (...args: unknown[]) => void);
  }
}

/**
 * 监听链变化
 */
export function onChainChanged(callback: (chainId: string) => void): void {
  const provider = getEthereumProvider();
  if (provider) {
    provider.on('chainChanged', callback as (...args: unknown[]) => void);
  }
}

/**
 * 切换到指定链
 */
export async function switchChain(chainId: number): Promise<void> {
  const provider = getEthereumProvider();
  if (!provider) {
    throw new Error('请安装 MetaMask 钱包插件');
  }

  const chainIdHex = `0x${chainId.toString(16)}`;
  
  try {
    await provider.request({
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
  const provider = getEthereumProvider();
  if (!provider) throw new Error('请安装 MetaMask');
  await provider.request({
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
  const provider = getEthereumProvider();
  if (!provider) throw new Error('请安装 MetaMask');
  await provider.request({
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

// ============ KMARK Token 授权相关 ============

// ERC20 标准 ABI（精简版）
const ERC20_ABI = [
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function balanceOf(address account) view returns (uint256)',
  'function decimals() view returns (uint8)',
];

/**
 * 获取 KMARK Token 合约地址（从环境变量或配置）
 */
export function getKmarkTokenAddress(): string {
  // 可通过环境变量配置，默认使用测试网地址
  return import.meta.env.VITE_TOKEN_ADDRESS || '0x0000000000000000000000000000000000000000';
}

/**
 * 获取平台合约地址（用于授权）
 */
export function getPlatformAddress(): string {
  // 可通过环境变量配置
  return import.meta.env.VITE_PLATFORM_ADDRESS || import.meta.env.VITE_TOKEN_ADDRESS || '0x0000000000000000000000000000000000000000';
}

/**
 * 检查 KMARK 授权额度
 * @param ownerAddress 用户地址
 * @param spenderAddress 被授权地址（平台合约）
 * @returns 授权额度（KMARK，非 Wei）
 */
export async function checkKmarkAllowance(
  ownerAddress: string, 
  spenderAddress?: string
): Promise<{ allowance: string; allowanceWei: string; isApproved: boolean }> {
  const ethereumProvider = getEthereumProvider();
  if (!ethereumProvider) {
    throw new Error('请安装 MetaMask 钱包插件');
  }

  const provider = new ethers.providers.Web3Provider(ethereumProvider);
  const tokenAddress = getKmarkTokenAddress();
  const spender = spenderAddress || getPlatformAddress();
  
  const tokenContract = new ethers.Contract(tokenAddress, ERC20_ABI, provider);
  
  try {
    const allowanceWei = await tokenContract.allowance(ownerAddress, spender);
    const decimals = await tokenContract.decimals().catch(() => 18);
    const allowance = ethers.utils.formatUnits(allowanceWei, decimals);
    
    // 认为授权额度大于 1000 KMARK 即为已授权
    const isApproved = parseFloat(allowance) > 1000;
    
    return {
      allowance,
      allowanceWei: allowanceWei.toString(),
      isApproved
    };
  } catch (error: any) {
    console.error('检查授权额度失败:', error);
    throw new Error(`检查授权额度失败: ${error.message}`);
  }
}

/**
 * 授权 KMARK 给平台合约
 * @param spenderAddress 被授权地址（平台合约）
 * @param amount 授权金额（KMARK），默认无限授权
 * @param walletProvider Web3Modal 提供的 provider（可选，推荐传入以确保使用正确的钱包）
 * @returns 交易哈希
 */
export async function approveKmark(
  spenderAddress?: string,
  amount?: string,
  walletProvider?: any
): Promise<{ txHash: string; status: 'pending' | 'confirmed' | 'failed' }> {
  // 优先使用传入的 provider，否则回退到 getEthereumProvider()
  let provider: ethers.providers.Web3Provider;
  
  if (walletProvider) {
    provider = new ethers.providers.Web3Provider(walletProvider);
  } else {
    const ethereumProvider = getEthereumProvider();
    if (!ethereumProvider) {
      throw new Error('请连接钱包');
    }
    provider = new ethers.providers.Web3Provider(ethereumProvider);
  }

  const signer = provider.getSigner();
  const tokenAddress = getKmarkTokenAddress();
  const spender = spenderAddress || getPlatformAddress();
  
  const tokenContract = new ethers.Contract(tokenAddress, ERC20_ABI, signer);
  
  try {
    // 默认授权最大值（无限授权）
    const approveAmount = amount 
      ? ethers.utils.parseUnits(amount, 18)
      : ethers.constants.MaxUint256;
    
    console.log(`[approveKmark] Approving ${approveAmount.toString()} to ${spender}`);
    
    const tx = await tokenContract.approve(spender, approveAmount);
    console.log(`[approveKmark] Transaction sent: ${tx.hash}`);
    
    // 等待交易确认
    const receipt = await tx.wait();
    
    return {
      txHash: tx.hash,
      status: receipt.status === 1 ? 'confirmed' : 'failed'
    };
  } catch (error: any) {
    console.error('授权失败:', error);
    // 用户拒绝交易
    if (error.code === 4001 || error.code === 'ACTION_REJECTED') {
      throw new Error('用户取消了授权');
    }
    throw new Error(`授权失败: ${error.message}`);
  }
}

/**
 * 快速检查是否需要授权
 * @param ownerAddress 用户地址
 * @param requiredAmount 需要的金额（KMARK）
 * @returns 是否需要授权
 */
export async function needsApproval(
  ownerAddress: string,
  requiredAmount: number
): Promise<boolean> {
  try {
    const { allowance } = await checkKmarkAllowance(ownerAddress);
    return parseFloat(allowance) < requiredAmount;
  } catch {
    // 出错时假设需要授权
    return true;
  }
}

