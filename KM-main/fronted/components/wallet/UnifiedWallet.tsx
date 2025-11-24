'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { Card, Space, Typography, Button, Segmented } from 'antd'
import { ConnectButton, Address } from '@ant-design/web3'
import { placeBet } from '@/lib/evm'
import { apiClient } from '@/lib/apiClient'
import AntWeb3Provider from '@/components/providers/AntWeb3Provider'
import { http } from 'wagmi'
import { bscTestnet } from 'wagmi/chains'
import { useAccount } from 'wagmi'

export default function UnifiedWallet() {
  const [evmOrderId, setEvmOrderId] = useState<string>('')
  const [mode, setMode] = useState<'evm'>('evm')
  const [evmNet, setEvmNet] = useState<'sepolia' | 'bsc-testnet'>('sepolia')
  const { address: evmAddress, connector } = useAccount()

  const evmChainAsset = useMemo(() => {
    if (evmNet === 'bsc-testnet') {
      return {
        id: bscTestnet.id,
        name: 'BNB Smart Chain Testnet',
        network: 'bsc-testnet',
        nativeCurrency: { name: 'BNB', symbol: 'BNB', decimals: 18 },
        rpcUrls: { default: { http: ['https://data-seed-prebsc-1-s1.binance.org:8545'] } },
        blockExplorers: { default: { name: 'BscScan Testnet', url: 'https://testnet.bscscan.com' } },
        wagmiChain: bscTestnet,
      }
    }
    return {
      id: 11155111,
      name: 'Sepolia',
      network: 'ethereum-sepolia',
      nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
      rpcUrls: { default: { http: [process.env.NEXT_PUBLIC_EVM_RPC_SEPOLIA || ''] } },
      blockExplorers: { default: { name: 'Etherscan', url: 'https://sepolia.etherscan.io' } },
      wagmiChain: { id: 11155111 } as any,
    }
  }, [evmNet])

  const evmTransport = useMemo(() => {
    if (evmNet === 'bsc-testnet') {
      const url = process.env.NEXT_PUBLIC_EVM_RPC_BSCTESTNET
      return url && url.length > 0 ? http(url) : http('https://data-seed-prebsc-1-s1.binance.org:8545')
    }
    const url = process.env.NEXT_PUBLIC_EVM_RPC_SEPOLIA
    return url && url.length > 0 ? http(url) : http()
  }, [evmNet])

  useEffect(() => {
    const net = evmNet === 'bsc-testnet' ? 'bsc-testnet' : 'ethereum-sepolia'
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem('unified_network', net)
        localStorage.setItem('unified_wallet_kind', 'EVM')
      }
    } catch {}
  }, [evmNet])

  useEffect(() => {
    const addr = evmAddress || ''
    if (!addr) return
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem('unified_wallet_address', addr)
        const client = (connector?.name as string) || 'Unknown'
        localStorage.setItem('unified_wallet_client', client)
      }
    } catch {}
  }, [evmAddress, connector])

  return (
    <Card>
      <Space direction="vertical" style={{ width: '100%' }}>
        <Space>
          
          {mode === 'evm' && (
            <Segmented
              value={evmNet}
              onChange={(v) => setEvmNet(v as any)}
              options={[
                { label: 'Sepolia', value: 'sepolia' },
                { label: 'BSC Testnet', value: 'bsc-testnet' },
              ]}
            />
          )}
        </Space>

        {
          <AntWeb3Provider selectedChainAsset={evmChainAsset} selectedTransport={evmTransport}>
            <Space direction="vertical" style={{ width: '100%' }}>
              <ConnectButton />
              <Card>
                <Space direction="vertical" style={{ width: '100%' }}>
                  <Address />
                  <Space>
                    <Button type="primary" onClick={async () => {
                      const hash = await placeBet({ marketId: 1 as unknown as bigint, amount: 1000000000000000000 as unknown as bigint, option: 0, currentOdds: 200 as unknown as bigint, maxSlippage: 5 as unknown as bigint })
                      setEvmOrderId(hash)
                    }}>Place Bet</Button>
                    <Button onClick={async () => {
                      const addr = evmAddress || ''
                      if (!addr) return
                      const resp = await apiClient.post('/api/positions/claim', { order_id: 1, wallet_address: addr })
                      setEvmOrderId(String(resp?.data?.txHash || resp?.data?.tx_hash || resp?.txHash || ''))
                    }}>Claim</Button>
                  </Space>
                  <Typography.Text>{evmOrderId}</Typography.Text>
                </Space>
              </Card>
            </Space>
          </AntWeb3Provider>
        }
      </Space>
    </Card>
  )
}