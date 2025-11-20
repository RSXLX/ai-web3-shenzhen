'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { Modal, Tabs, Space, Typography, Select } from 'antd'
import { ConnectButton, Address, Connector } from '@ant-design/web3'
import { useSwitchChain, useChainId } from 'wagmi'
import { sepolia, mainnet, bsc, bscTestnet } from 'wagmi/chains'

type WalletConnectModalProps = { open: boolean; onClose: () => void }

export default function WalletConnectModal({ open, onClose }: WalletConnectModalProps) {
  const chainId = useChainId()
  const { chains, switchChain } = useSwitchChain()
  const [activeTab, setActiveTab] = useState<'evm'>('evm')

  useEffect(() => {
    if (!open) return
    const kind = typeof window !== 'undefined' ? localStorage.getItem('unified_wallet_kind') || '' : ''
    const net = typeof window !== 'undefined' ? localStorage.getItem('unified_network') || '' : ''
    if (kind === 'EVM') setActiveTab('evm')
    if (net === 'ethereum-sepolia' && chainId !== sepolia.id) switchChain({ chainId: sepolia.id })
    if (net === 'bsc-testnet' && chainId !== bscTestnet.id) switchChain({ chainId: bscTestnet.id })
  }, [open])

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
            <Select
              style={{ minWidth: 220 }}
              options={evmOptions}
              value={chainId}
              onChange={(v) => switchChain({ chainId: Number(v) })}
            />
          </Space>
          <Connector>
            <ConnectButton />
          </Connector>
          <Address />
        </Space>
      )
    },
    
  ]), [chainId, evmOptions, switchChain])

  return (
    <Modal open={open} onCancel={onClose} onOk={onClose} title="连接钱包" footer={null} width={520}>
      <Tabs items={items} activeKey={activeTab} onChange={(k) => setActiveTab(k as any)} />
    </Modal>
  )
}