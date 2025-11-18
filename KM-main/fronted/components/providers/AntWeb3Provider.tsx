'use client'

import React, { useMemo } from 'react'
import { ConfigProvider, theme } from 'antd'
import { WagmiWeb3ConfigProvider, MetaMask, WalletConnect, Sepolia as SepoliaAsset, Mainnet as MainnetAsset, BSC as BscAsset } from '@ant-design/web3-wagmi'
import { http } from 'wagmi'
import { sepolia, mainnet, bsc, bscTestnet } from 'wagmi/chains'

interface AntWeb3ProviderProps {
  children: React.ReactNode;
  selectedChainAsset?: any;
  selectedTransport?: any;
}

export default function AntWeb3Provider({
  children,
  selectedChainAsset,
  selectedTransport
}: AntWeb3ProviderProps) {
  const bscTestnetAsset = useMemo(() => ({
    id: bscTestnet.id,
    name: 'BNB Smart Chain Testnet',
    network: 'bsc-testnet',
    nativeCurrency: { name: 'BNB', symbol: 'BNB', decimals: 18 },
    rpcUrls: { default: { http: ['https://data-seed-prebsc-1-s1.binance.org:8545'] } },
    blockExplorers: { default: { name: 'BscScan Testnet', url: 'https://testnet.bscscan.com' } },
    wagmiChain: bscTestnet,
  }), [])

  const chainsAssets = useMemo(() => {
    if (selectedChainAsset) return [selectedChainAsset]
    return [SepoliaAsset, MainnetAsset, BscAsset, bscTestnetAsset]
  }, [selectedChainAsset, bscTestnetAsset])

  const transports = useMemo(() => {
    if (selectedChainAsset && selectedTransport) {
      return { [selectedChainAsset.id]: selectedTransport }
    }
    return {
      [sepolia.id]: http(),
      [mainnet.id]: http(),
      [bsc.id]: http(),
      [bscTestnet.id]: http(),
    }
  }, [selectedChainAsset, selectedTransport])
  const walletConnectCfg = useMemo(() => ({ projectId: process.env.NEXT_PUBLIC_WC_PROJECT_ID, useWalletConnectOfficialModal: true }), [])
  const walletsCfg = useMemo(() => [MetaMask(), WalletConnect()], [])
  return (
    <ConfigProvider
      theme={{
        algorithm: theme.darkAlgorithm,
        token: {
          colorPrimary: '#0ea5e9',
          borderRadius: 8
        }
      }}
    >
      <WagmiWeb3ConfigProvider
        chains={chainsAssets}
        transports={transports}
        eip6963={{ autoAddInjectedWallets: true }}
        walletConnect={walletConnectCfg}
        wallets={walletsCfg}
      >
        {children}
      </WagmiWeb3ConfigProvider>
    </ConfigProvider>
  )
}