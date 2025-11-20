'use client';

import { Bell, User, ExternalLink, Copy, Calendar } from 'lucide-react';
import { useSimpleTranslation } from '@/lib/i18n-simple'
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { LanguageSwitcher } from './LanguageSwitcher';
import UnifiedConnectButton from '@/components/wallet/UnifiedConnectButton';
import { getExplorerAddressUrl, shortenAddress } from '@/lib/explorer';
import DailyCheckinDrawer from '@/components/rewards/DailyCheckinDrawer';
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider';


interface TopBarProps {
  sidebarWidth?: number;
}

export function TopBar({ sidebarWidth = 256 }: TopBarProps) {
  const { t } = useSimpleTranslation()
  const { activeAddress } = useUnifiedWallet();
  const pmAddr = (process.env.NEXT_PUBLIC_BSC_MARKET_ADDRESS || '0x7F012E07115e0889B271b884eAD0392c3733EF94').trim();
  const tokenAddr = (process.env.NEXT_PUBLIC_BSC_TOKEN_ADDRESS || '0x39b115f027e2A9Bc05f04a051Cc3D80F9C7B6516').trim();
  const pmUrl = getExplorerAddressUrl('bsc-mainnet', pmAddr);
  const tokenUrl = getExplorerAddressUrl('bsc-mainnet', tokenAddr);

  const copyToClipboard = async (text: string) => {
    try { await navigator.clipboard.writeText(text); } catch {}
  };

  return (
    <header 
      className="fixed top-0 right-0 h-16 bg-background z-30 transition-all duration-300"
      style={{ left: `${sidebarWidth}px` }}
    >
      <div className="flex items-center justify-end h-full px-6">
        {/* Right side actions */}
        <div className="flex items-center space-x-4">
          {/* BSC Contracts */}
          <div className="hidden md:flex items-center space-x-2">
            <div className="flex items-center gap-2 rounded-full border px-3 py-1 text-xs">
              <span className="font-medium">PM</span>
              <span className="text-muted-foreground">{shortenAddress(pmAddr)}</span>
              <button aria-label="Copy PM" onClick={() => copyToClipboard(pmAddr)} className="hover:text-foreground text-muted-foreground">
                <Copy className="w-3.5 h-3.5" />
              </button>
              <a href={pmUrl} target="_blank" rel="noopener noreferrer" className="hover:text-foreground text-muted-foreground">
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            <div className="flex items-center gap-2 rounded-full border px-3 py-1 text-xs">
              <span className="font-medium">KMARK</span>
              <span className="text-muted-foreground">{shortenAddress(tokenAddr)}</span>
              <button aria-label="Copy KMARK" onClick={() => copyToClipboard(tokenAddr)} className="hover:text-foreground text-muted-foreground">
                <Copy className="w-3.5 h-3.5" />
              </button>
              <a href={tokenUrl} target="_blank" rel="noopener noreferrer" className="hover:text-foreground text-muted-foreground">
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
          {/* Notifications */}
          <Button variant="ghost" size="icon" className="relative">
            <Bell className="w-5 h-5" />
            <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full text-xs"></span>
          </Button>

          {/* Daily Check-in Button - Only show when wallet is connected */}
          {activeAddress && (
            <DailyCheckinDrawer>
              <Button variant="outline" size="sm" className="gap-2">
                <Calendar className="w-4 h-4" />
                <span className="text-sm">{t('rewards.dailyCheckin')}</span>
              </Button>
            </DailyCheckinDrawer>
          )}

          {/* Language Switcher */}
          <LanguageSwitcher />

          {/* Personal Space */}
          <Link href="/account/profile" className="inline-flex items-center">
            <Button variant="outline" size="sm" className="gap-2">
              <User className="w-4 h-4" />
              <span className="text-sm">{t('navigation.personalSpace')}</span>
            </Button>
          </Link>
          <UnifiedConnectButton />
        </div>
      </div>
    </header>
  );
}