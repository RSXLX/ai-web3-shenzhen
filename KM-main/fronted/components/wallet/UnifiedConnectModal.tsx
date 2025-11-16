'use client'

import React, { useMemo } from 'react'
import { Modal, Tabs, Space, Typography, Select } from 'antd'
import { ConnectButton, Address, Connector } from '@ant-design/web3'
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui'
import { useWallet } from '@solana/wallet-adapter-react'
import { useSwitchChain, useChainId } from 'wagmi'
import { sepolia, mainnet, bsc, bscTestnet } from 'wagmi/chains'
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider'

export default function UnifiedConnectModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const chainId = useChainId()
  const { chains, switchChain } = useSwitchChain()
  const { publicKey } = useWallet()
  const uw = useUnifiedWallet()

  const evmOptions = useMemo(() => {
    const ids = new Set(chains.map(c => c.id))
    const base = [mainnet, sepolia, bsc, bscTestnet]
    return base.filter(c => ids.has(c.id)).map(c => ({ label: c.name, value: c.id }))
  }, [chains])

  const items = useMemo(() => ([
    {
      key: 'evm',
      label: 'EVM',
      children: (
        <Space direction="vertical" style={{ width: '100%' }}>
          <Space align="center" style={{ width: '100%', justifyContent: 'space-between' }}>
            <Typography.Text>当前链</Typography.Text>
            <Select style={{ minWidth: 220 }} options={evmOptions} value={chainId} onChange={(v) => switchChain({ chainId: Number(v) })} />
          </Space>
          <Connector>
            <ConnectButton />
          </Connector>
          <Address />
        </Space>
      )
    },
    {
      key: 'sol',
      label: 'Solana',
      children: (
        <Space direction="vertical" style={{ width: '100%' }}>
          <Space align="center" style={{ width: '100%', justifyContent: 'space-between' }}>
            <Typography.Text>当前网络</Typography.Text>
            <Select
              style={{ minWidth: 220 }}
              options={[
                { label: 'Devnet', value: 'solana-devnet' },
                { label: 'Mainnet', value: 'solana-mainnet-beta' },
              ]}
              value={uw.network?.startsWith('solana-') ? uw.network : 'solana-devnet'}
              onChange={(v) => uw.switchNetwork(v)}
            />
          </Space>
          <WalletMultiButton />
          <Typography.Text>{publicKey?.toBase58() || ''}</Typography.Text>
        </Space>
      )
    }
  ]), [Address, chainId, evmOptions, publicKey, switchChain, uw])

  return (
    <Modal open={open} onCancel={onClose} footer={null} title="连接钱包" width={520}>
      <Tabs items={items} defaultActiveKey={uw.kind === 'Solana' ? 'sol' : 'evm'} />
    </Modal>
  )
}