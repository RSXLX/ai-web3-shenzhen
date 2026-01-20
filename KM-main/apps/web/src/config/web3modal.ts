import { createWeb3Modal, defaultConfig } from '@web3modal/ethers5/vue';

// 1. 获取 WalletConnect 的 projectId
// 你需要在 https://cloud.walletconnect.com 创建项目获取 projectId
const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID || 'demo-project-id';

// 2. 定义支持的链
const bscMainnet = {
  chainId: 56,
  name: 'BNB Smart Chain',
  currency: 'BNB',
  explorerUrl: 'https://bscscan.com',
  rpcUrl: 'https://bsc-dataseed.binance.org',
};

const bscTestnet = {
  chainId: 97,
  name: 'BNB Smart Chain Testnet',
  currency: 'tBNB',
  explorerUrl: 'https://testnet.bscscan.com',
  rpcUrl: 'https://data-seed-prebsc-1-s1.binance.org:8545',
};

// 3. 配置元数据
const metadata = {
  name: 'KMarket',
  description: 'Sports Prediction Market',
  url: window.location.origin,
  icons: ['https://avatars.githubusercontent.com/u/37784886'],
};

// 4. 创建 ethers 配置
const ethersConfig = defaultConfig({
  metadata,
  enableEIP6963: true, // 启用多钱包检测
  enableInjected: true, // 启用注入钱包（MetaMask 等）
  enableCoinbase: true, // 启用 Coinbase 钱包
});

// 5. 创建 Web3Modal 实例
export const web3Modal = createWeb3Modal({
  ethersConfig,
  chains: [bscMainnet, bscTestnet],
  projectId,
  enableAnalytics: false,
  themeMode: 'dark',
  themeVariables: {
    '--w3m-accent': '#f97316', // KMarket 主题色
    '--w3m-border-radius-master': '8px',
  },
  // 功能配置
  featuredWalletIds: [
    'c57ca95b47569778a828d19178114f4db188b89b763c899ba0be274e97267d96', // MetaMask
    '4622a2b2d6af1c9844944291e5e7351a6aa24cd7b23099efac1b2fd875da31a0', // Trust Wallet
  ],
});

// 导出链配置供其他模块使用
export const chains = { bscMainnet, bscTestnet };
