import { createPublicClient, createWalletClient, http, custom } from 'viem';
import { mainnet, arbitrum, optimism, polygon, bsc, bscTestnet, sepolia } from 'viem/chains';

const net = (process.env.NEXT_PUBLIC_EVM_NETWORK || '').toLowerCase();
const DEFAULT_CHAIN = net === 'mainnet' ? mainnet : net === 'bsc' ? bsc : net === 'bsctestnet' ? bscTestnet : sepolia;

export const publicClient = createPublicClient({
  chain: DEFAULT_CHAIN,
  transport: http()
});

export const getWalletClient = () => {
  if (typeof window === 'undefined' || !(window as any).ethereum) return null;
  return createWalletClient({
    chain: DEFAULT_CHAIN,
    transport: custom((window as any).ethereum)
  });
};

export const SUPPORTED_CHAINS = [mainnet, sepolia, arbitrum, optimism, polygon, bsc, bscTestnet];

export const config = {
  chains: SUPPORTED_CHAINS,
  publicClient
};

export const getActivePublicClient = () => {
  if (typeof window !== 'undefined' && (window as any).ethereum) {
    try {
      const net = typeof window !== 'undefined' ? (localStorage.getItem('unified_network') || '') : '';
      const cid = (() => {
        if (net === 'ethereum-sepolia') return 11155111;
        if (net === 'bsc-testnet') return 97;
        if (net === 'bsc') return 56;
        if (net === 'mainnet') return 1;
        return DEFAULT_CHAIN.id;
      })();
      const chain = SUPPORTED_CHAINS.find(c => c.id === cid) || DEFAULT_CHAIN;
      return createPublicClient({ chain, transport: custom((window as any).ethereum) });
    } catch {}
  }
  return publicClient;
};

// Minimal ABIs for contracts
export const erc20Abi = [
  { type: 'function', name: 'approve', stateMutability: 'nonpayable', inputs: [
    { name: 'spender', type: 'address' },
    { name: 'amount', type: 'uint256' }
  ], outputs: [{ name: '', type: 'bool' }] },
  { type: 'function', name: 'allowance', stateMutability: 'view', inputs: [
    { name: 'owner', type: 'address' },
    { name: 'spender', type: 'address' }
  ], outputs: [{ name: '', type: 'uint256' }] },
  { type: 'function', name: 'decimals', stateMutability: 'view', inputs: [], outputs: [{ name: '', type: 'uint8' }] }
];

export const predictionMarketAbi = [
  { type: 'error', name: 'OwnableUnauthorizedAccount', inputs: [
    { name: 'account', type: 'address' }
  ] },
  { type: 'error', name: 'OwnableInvalidOwner', inputs: [
    { name: 'owner', type: 'address' }
  ] },
  { type: 'function', name: 'placeBet', stateMutability: 'nonpayable', inputs: [
    { name: 'marketId', type: 'uint256' },
    { name: 'amount', type: 'uint256' },
    { name: 'option', type: 'uint8' },
    { name: 'currentOdds', type: 'uint256' },
    { name: 'maxSlippage', type: 'uint256' }
  ], outputs: [{ name: 'orderId', type: 'uint256' }] },
  { type: 'function', name: 'claimReward', stateMutability: 'nonpayable', inputs: [
    { name: 'orderId', type: 'uint256' }
  ], outputs: [] },
  { type: 'function', name: 'getUserOrders', stateMutability: 'view', inputs: [
    { name: 'user', type: 'address' }
  ], outputs: [{ name: '', type: 'uint256[]' }] },
  { type: 'function', name: 'getMarketStats', stateMutability: 'view', inputs: [
    { name: 'marketId', type: 'uint256' }
  ], outputs: [
    { name: 'totalBetsA', type: 'uint256' },
    { name: 'totalBetsB', type: 'uint256' },
    { name: 'totalAmountA', type: 'uint256' },
    { name: 'totalAmountB', type: 'uint256' },
    { name: 'totalOrders', type: 'uint256' }
  ] },
  { type: 'function', name: 'createMarket', stateMutability: 'nonpayable', inputs: [
    { name: 'title', type: 'string' },
    { name: 'description', type: 'string' },
    { name: 'optionA', type: 'string' },
    { name: 'optionB', type: 'string' },
    { name: 'startTime', type: 'uint256' },
    { name: 'endTime', type: 'uint256' }
  ], outputs: [{ name: 'marketId', type: 'uint256' }] },
  { type: 'function', name: 'nextMarketId', stateMutability: 'view', inputs: [], outputs: [{ name: '', type: 'uint256' }] },
  { type: 'function', name: 'owner', stateMutability: 'view', inputs: [], outputs: [{ name: '', type: 'address' }] },
  { type: 'function', name: 'paused', stateMutability: 'view', inputs: [], outputs: [{ name: '', type: 'bool' }] },
  { type: 'function', name: 'updateMarketStatus', stateMutability: 'nonpayable', inputs: [
    { name: 'marketId', type: 'uint256' },
    { name: 'newStatus', type: 'uint8' }
  ], outputs: [] },
  { type: 'function', name: 'cancelMarket', stateMutability: 'nonpayable', inputs: [
    { name: 'marketId', type: 'uint256' }
  ], outputs: [] },
  { type: 'function', name: 'settleMarket', stateMutability: 'nonpayable', inputs: [
    { name: 'marketId', type: 'uint256' },
    { name: 'result', type: 'uint8' }
  ], outputs: [] },
  { type: 'function', name: 'withdrawPlatformFee', stateMutability: 'nonpayable', inputs: [
    { name: 'marketId', type: 'uint256' }
  ], outputs: [] },
  { type: 'function', name: 'setDefaultPlatformFeeRate', stateMutability: 'nonpayable', inputs: [
    { name: 'feeRate', type: 'uint256' }
  ], outputs: [] },
  { type: 'function', name: 'setPlatformFeeWallet', stateMutability: 'nonpayable', inputs: [
    { name: 'newWallet', type: 'address' }
  ], outputs: [] },
  { type: 'function', name: 'setBetLimits', stateMutability: 'nonpayable', inputs: [
    { name: 'minAmount', type: 'uint256' },
    { name: 'maxAmount', type: 'uint256' }
  ], outputs: [] },
  { type: 'function', name: 'setPaused', stateMutability: 'nonpayable', inputs: [
    { name: '_paused', type: 'bool' }
  ], outputs: [] },
  { type: 'function', name: 'orders', stateMutability: 'view', inputs: [
    { name: 'orderId', type: 'uint256' }
  ], outputs: [
    { name: 'id', type: 'uint256' },
    { name: 'user', type: 'address' },
    { name: 'marketId', type: 'uint256' },
    { name: 'amount', type: 'uint256' },
    { name: 'odds', type: 'uint256' },
    { name: 'option', type: 'uint8' },
    { name: 'potentialPayout', type: 'uint256' },
    { name: 'actualPayout', type: 'uint256' },
    { name: 'platformFee', type: 'uint256' },
    { name: 'timestamp', type: 'uint256' },
    { name: 'settled', type: 'bool' },
    { name: 'claimed', type: 'bool' }
  ] },
  { type: 'function', name: 'markets', stateMutability: 'view', inputs: [
    { name: 'marketId', type: 'uint256' }
  ], outputs: [
    { name: 'id', type: 'uint256' },
    { name: 'title', type: 'string' },
    { name: 'description', type: 'string' },
    { name: 'optionA', type: 'string' },
    { name: 'optionB', type: 'string' },
    { name: 'startTime', type: 'uint256' },
    { name: 'endTime', type: 'uint256' },
    { name: 'status', type: 'uint8' },
    { name: 'result', type: 'uint8' },
    { name: 'totalBetsA', type: 'uint256' },
    { name: 'totalBetsB', type: 'uint256' },
    { name: 'totalAmountA', type: 'uint256' },
    { name: 'totalAmountB', type: 'uint256' },
    { name: 'totalOrders', type: 'uint256' },
    { name: 'platformFeeRate', type: 'uint256' },
    { name: 'platformFeeCollected', type: 'uint256' },
    { name: 'createdAt', type: 'uint256' },
    { name: 'settledAt', type: 'uint256' }
  ] }
];

export const getPredictionMarketContract = (address: `0x${string}`) => ({
  address,
  abi: predictionMarketAbi as any
});

export const getErc20Contract = (address: `0x${string}`) => ({
  address,
  abi: erc20Abi as any
});
