import type { Metadata } from 'next'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import { WalletProvider } from '@/components/providers/WalletProvider'
import AntWeb3Provider from '@/components/providers/AntWeb3Provider'
import WalletStateSync from '@/components/providers/WalletStateSync'
import { UnifiedWalletProvider } from '@/components/wallet/UnifiedWalletProvider'
import './globals.css'
import '@solana/wallet-adapter-react-ui/styles.css'

export const metadata: Metadata = {
  title: 'K Market',
  description: 'Decentralized prediction markets platform',
  icons: {
    icon: [{ url: '/favicon.ico', type: 'image/x-icon' }],
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning className="dark">
      <body suppressHydrationWarning>
        <WalletProvider>
          <AntWeb3Provider>
            <UnifiedWalletProvider>
              <WalletStateSync />
              {children}
            </UnifiedWalletProvider>
          </AntWeb3Provider>
        </WalletProvider>
      </body>
    </html>
  )
}
