'use client'

import React from 'react'
import { WalletProvider } from '@/components/providers/WalletProvider'
import AntWeb3Provider from '@/components/providers/AntWeb3Provider'
import WalletStateSync from '@/components/providers/WalletStateSync'
import { UnifiedWalletProvider } from '@/components/wallet/UnifiedWalletProvider'
import { I18nProvider } from '@/lib/i18n/client'

export default function RootProviders({ children, locale }: { children: React.ReactNode; locale: 'en' | 'zh' }) {
  return (
    <WalletProvider>
      <AntWeb3Provider>
        <UnifiedWalletProvider>
          <WalletStateSync />
          <I18nProvider initialLocale={locale as any}>{children}</I18nProvider>
        </UnifiedWalletProvider>
      </AntWeb3Provider>
    </WalletProvider>
  )
}