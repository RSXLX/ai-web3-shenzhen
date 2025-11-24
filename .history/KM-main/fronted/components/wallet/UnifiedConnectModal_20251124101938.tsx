'use client'

import React, { useMemo } from 'react'
import { Modal, Tabs, Space, Typography, Select, Button } from 'antd'
import { ConnectButton, Address, Connector } from '@ant-design/web3'
import { useSwitchChain, useChainId } from 'wagmi'
import { sepolia, mainnet, bsc, bscTestnet } from 'wagmi/chains'
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider'
import { useI18n } from '@/lib/i18n/client'

export default function UnifiedConnectModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const chainId = useChainId()
  const { chains, switchChain } = useSwitchChain()
  const uw = useUnifiedWallet()
  const { t } = useI18n()

  const evmOptions = useMemo(() => {
    const ids = new Set(chains.map(c => c.id))
    const base = [mainnet, sepolia, bsc, bscTestnet]
    return base.filter(c => ids.has(c.id)).map(c => ({ label: c.name, value: c.id }))
  }, [chains])

  const evmConnected = uw.activeKind === 'EVM' && !!uw.activeAddress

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
          {evmConnected ? (
            <>
              <div style={{ padding: '12px', background: '#f0f9ff', border: '1px solid #bfdbfe', borderRadius: '6px' }}>
                <Typography.Text strong style={{ color: '#1e40af' }}>✓ 已连接</Typography.Text>
                <div style={{ marginTop: '8px' }}>
                  <Typography.Text type="secondary" style={{ fontSize: '12px' }}>钱包: {uw.activeClient}</Typography.Text>
                </div>
                <div style={{ marginTop: '4px' }}>
                  <Typography.Text type="secondary" style={{ fontSize: '12px' }}>地址: {uw.activeAddress}</Typography.Text>
                </div>
              </div>
              <Button danger onClick={async () => { await uw.disconnect(); onClose(); }}>断开连接</Button>
            </>
          ) : (
            <>
              <Connector>
                <ConnectButton />
              </Connector>
              <Address />
              <Button type="primary" disabled={!uw || !uw.kind || uw.kind !== 'EVM'} onClick={() => { uw.setSelectedKind('EVM'); onClose() }}>确认使用 EVM</Button>
            </>
          )}
        </Space>
      )
    }
  ]), [Address, chainId, evmOptions, switchChain, uw, evmConnected])

  return (
    <Modal open={open} onCancel={onClose} footer={null} title="连接钱包" width={520}>
      <Tabs items={items} defaultActiveKey={'evm'} />
    </Modal>
  )
}