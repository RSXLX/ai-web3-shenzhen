'use client'

import React, { useMemo } from 'react'
import { Modal, Space, Typography, Button, Row, Col } from 'antd'
import { ConnectButton, Address, Connector } from '@ant-design/web3'
import { useSwitchChain, useChainId } from 'wagmi'
import { sepolia, mainnet, bsc, bscTestnet } from 'wagmi/chains'
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider'
import { useI18n } from '@/lib/i18n/client'
import { LinkOutlined, KeyOutlined, LoginOutlined } from '@ant-design/icons'
import { FileText } from 'lucide-react'

const { Title, Text, Paragraph } = Typography

export default function KMarketConnectModal({ open, onClose }: { open: boolean; onClose: () => void }) {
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

  const walletFeatures = [
    {
      icon: <KeyOutlined style={{ fontSize: '24px', color: '#3b82f6' }} />,
      title: 'Manage Your Private Key and Assets',
      description: 'Manage your private key and the assets of the corresponding chain address'
    },
    {
      icon: <LinkOutlined style={{ fontSize: '24px', color: '#f59e0b' }} />,
      title: 'Help You Connect to DApp',
      description: 'Authorize DApp to get your address, similar to login'
    },
    {
      icon: <FileText style={{ fontSize: '24px', color: '#3b82f6' }} />,
      title: 'Call Smart Contract',
      description: 'Through authorization of private key signature, initiate interaction with smart contract on the chain'
    }
  ]

  const popularWallets = [
    {
      name: 'MetaMask',
      icon: <div style={{ 
        width: '20px', 
        height: '20px', 
        background: 'linear-gradient(135deg, #f6851b 0%, #e2761b 100%)',
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '12px',
        fontWeight: 'bold',
        color: 'white'
      }}>M</div>,
      tag: 'PLUGIN',
      active: true
    },
    {
      name: 'WalletConnect',
      icon: <LinkOutlined style={{ fontSize: '20px', color: '#3b99fc' }} />,
      tag: null,
      active: false
    }
  ]

  return (
    <Modal 
      open={open} 
      onCancel={onClose} 
      footer={null} 
      title={
        <div style={{ textAlign: 'center', padding: '16px 0' }}>
          <Title level={3} style={{ margin: 0, color: '#06b6d4' }}>
            Connect to KMarket
          </Title>
          <Text type="secondary" style={{ fontSize: '14px' }}>
            Your Gateway to Decentralized Prediction Markets
          </Text>
        </div>
      }
      width={800}
      style={{ top: 20 }}
      bodyStyle={{ padding: '0 24px 24px' }}
    >
      <Row gutter={[32, 0]}>
        {/* Left Panel - Wallet Selection */}
        <Col span={12}>
          <div style={{ 
            background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
            borderRadius: '12px',
            padding: '24px',
            height: '100%',
            minHeight: '400px'
          }}>
            <div style={{ marginBottom: '24px' }}>
              <Text style={{ color: '#94a3b8', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Popular
              </Text>
            </div>
            
            {popularWallets.map((wallet, index) => (
              <div 
                key={wallet.name}
                style={{
                  background: wallet.active ? 'rgba(59, 130, 246, 0.1)' : 'rgba(30, 41, 59, 0.5)',
                  border: wallet.active ? '1px solid #3b82f6' : '1px solid #334155',
                  borderRadius: '8px',
                  padding: '16px',
                  marginBottom: index === 0 ? '12px' : '0',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = wallet.active ? 'rgba(59, 130, 246, 0.2)' : 'rgba(30, 41, 59, 0.7)'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = wallet.active ? 'rgba(59, 130, 246, 0.1)' : 'rgba(30, 41, 59, 0.5)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  {wallet.icon}
                  <Text style={{ color: '#f1f5f9', fontSize: '16px', fontWeight: 500 }}>
                    {wallet.name}
                  </Text>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {wallet.active && (
                    <div style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      background: '#10b981'
                    }} />
                  )}
                  {wallet.tag && (
                    <span style={{
                      background: '#1e293b',
                      color: '#94a3b8',
                      fontSize: '10px',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      border: '1px solid #334155'
                    }}>
                      {wallet.tag}
                    </span>
                  )}
                </div>
              </div>
            ))}

            <div style={{ marginTop: '24px', marginBottom: '16px' }}>
              <Text style={{ color: '#94a3b8', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                More
              </Text>
            </div>

            <div style={{ textAlign: 'center', marginTop: '32px' }}>
              <Connector>
                <ConnectButton 
                  type="primary" 
                  size="large"
                  style={{
                    background: 'linear-gradient(135deg, #06b6d4 0%, #0891b2 100%)',
                    border: 'none',
                    borderRadius: '8px',
                    height: '48px',
                    fontSize: '16px',
                    fontWeight: 500,
                    width: '100%'
                  }}
                />
              </Connector>
              <div style={{ marginTop: '16px' }}>
                <Address />
              </div>
            </div>
          </div>
        </Col>

        {/* Right Panel - Features */}
        <Col span={12}>
          <div style={{ padding: '24px 0' }}>
            <Title level={4} style={{ color: '#f8fafc', marginBottom: '24px' }}>
              What is a Wallet?
            </Title>
            
            <Space direction="vertical" size="large" style={{ width: '100%' }}>
              {walletFeatures.map((feature, index) => (
                <div key={index} style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
                  <div style={{
                    background: 'rgba(30, 41, 59, 0.8)',
                    borderRadius: '12px',
                    padding: '12px',
                    border: '1px solid #334155',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minWidth: '48px'
                  }}>
                    {feature.icon}
                  </div>
                  <div style={{ flex: 1 }}>
                    <Text style={{ color: '#f1f5f9', fontSize: '16px', fontWeight: 500, display: 'block', marginBottom: '4px' }}>
                      {feature.title}
                    </Text>
                    <Text style={{ color: '#94a3b8', fontSize: '14px', lineHeight: '1.5' }}>
                      {feature.description}
                    </Text>
                  </div>
                </div>
              ))}
            </Space>

            <div style={{ marginTop: '32px', textAlign: 'center' }}>
              <Button
                type="text"
                icon={<LoginOutlined />}
                style={{
                  color: '#06b6d4',
                  border: '1px solid #06b6d4',
                  borderRadius: '8px',
                  height: '40px',
                  fontSize: '14px'
                }}
                onClick={() => window.open('https://docs.kmarket.com/wallet-guide', '_blank')}
              >
                Learn More
              </Button>
            </div>
          </div>
        </Col>
      </Row>
    </Modal>
  )
}