import { createWeb3Modal, defaultConfig } from '@web3modal/ethers5/vue';

// 1. 获取 WalletConnect 的 projectId
// 你需要在 https://cloud.walletconnect.com 创建项目获取 projectId
const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID || 'demo-project-id';

// 2. 定义支持的链
const hashKeyTestnet = {
  chainId: 133,
  name: 'HashKey Chain Testnet',
  currency: 'HSK',
  explorerUrl: 'https://testnet-explorer.hsk.xyz',
  rpcUrl: 'https://testnet.hsk.xyz',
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
  enableEIP6963: true,
  enableInjected: true,
  enableCoinbase: true,
});

// 5. 创建 Web3Modal 实例
export const web3Modal = createWeb3Modal({
  ethersConfig,
  chains: [hashKeyTestnet],
  projectId,
  enableAnalytics: false,
  themeMode: 'dark',
  themeVariables: {
    '--w3m-accent': '#f97316',
    '--w3m-border-radius-master': '8px',
  },
  featuredWalletIds: [
    'c57ca95b47569778a828d19178114f4db188b89b763c899ba0be274e97267d96', // MetaMask
    '4622a2b2d6af1c9844944291e5e7351a6aa24cd7b23099efac1b2fd875da31a0', // Trust Wallet
  ],
});

export const chains = { hashKeyTestnet };
