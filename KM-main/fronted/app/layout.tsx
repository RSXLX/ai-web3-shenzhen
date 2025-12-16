import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import RootProviders from '@/components/providers/RootProviders'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import './globals.css'
import { TopBar } from '@/components/layout/TopBar'
import ChatWidget from '@/components/agent/ChatWidget'

export const metadata: Metadata = {
  title: 'K Market',
  description: 'Decentralized prediction markets platform',
  icons: {
    icon: [{ url: '/favicon.ico', type: 'image/x-icon' }],
  },
}

export const dynamic = 'force-dynamic'

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const localeCookie = cookies().get('locale')?.value
  const locale = localeCookie === 'zh' ? 'zh' : 'en'
  return (
    <html lang={locale} suppressHydrationWarning className="dark">
      <body suppressHydrationWarning>
        <RootProviders locale={locale as any}>
          <TopBar sidebarWidth={0} />
          {children}
          <ChatWidget />
        </RootProviders>
      </body>
    </html>
  )
}
