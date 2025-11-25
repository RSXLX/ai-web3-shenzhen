'use client';

import { Bell, User, ExternalLink, Copy, Calendar } from 'lucide-react';
import { useSimpleTranslation } from '@/lib/i18n-simple'
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { LanguageSwitcher } from './LanguageSwitcher';
import UnifiedConnectButton from '@/components/wallet/UnifiedConnectButton';
import { getExplorerAddressUrl, shortenAddress } from '@/lib/explorer';
import DirectCheckinButton from '@/components/rewards/DirectCheckinButton';
import CalendarDrawer from '@/components/rewards/CalendarDrawer';
import { useUnifiedWallet } from '@/components/wallet/UnifiedWalletProvider';
import { useEffect, useMemo, useState } from 'react';
import { apiClient } from '@/lib/apiClient';
import { formatKMARK } from '@/lib/utils';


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

  const [kamrkAmount, setKamrkAmount] = useState<string>('');
  const [kamrkLoading, setKamrkLoading] = useState<boolean>(false);
  const [kamrkError, setKamrkError] = useState<string | null>(null);

  const displayKmark = useMemo(() => {
    if (kamrkLoading) return '—';
    if (kamrkError) return '—';
    const num = Number.parseFloat(kamrkAmount || '0');
    if (!Number.isFinite(num)) return '—';
    return formatKMARK(num);
  }, [kamrkAmount, kamrkLoading, kamrkError]);

  useEffect(() => {
    let interval: any;
    const fetchBalance = async (addr: string) => {
      try {
        setKamrkLoading(true);
        setKamrkError(null);
        const res = await apiClient.get(`/api/v1/wallets/${addr}/kmark_balance`, { dedupKey: `kmark:${addr}` });
        const data = (res && (res.data ?? res)) || null;
        const amountStr = data?.amount as string | undefined;
        setKamrkAmount(amountStr ?? '0');
      } catch (e) {
        setKamrkError('error');
      } finally {
        setKamrkLoading(false);
      }
    };
    if (activeAddress) {
      fetchBalance(activeAddress);
      interval = setInterval(() => fetchBalance(activeAddress), 45000);
    } else {
      setKamrkAmount('');
      setKamrkError(null);
    }
    return () => { if (interval) clearInterval(interval); };
  }, [activeAddress]);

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
          {/* KMARK Balance - Only show when wallet is connected */}
          {activeAddress && (
            <div className="hidden md:flex items-center gap-2 rounded-full border px-3 py-1 text-xs">
              <span className="font-medium">{t('navigation.topbar.kmark')}</span>
              <span className="text-muted-foreground">{displayKmark}</span>
            </div>
          )}
          {/* BSC Contracts */}
          <div className="hidden md:flex items-center space-x-2">
            <div className="flex items-center gap-2 rounded-full border px-3 py-1 text-xs">
              <span className="font-medium">{t('navigation.topbar.contractAddress')}</span>
              <span className="text-muted-foreground">{shortenAddress(pmAddr)}</span>
              <button aria-label={t('navigation.topbar.copyContract')} onClick={() => copyToClipboard(pmAddr)} className="hover:text-foreground text-muted-foreground">
                <Copy className="w-3.5 h-3.5" />
              </button>
              <a href={pmUrl} target="_blank" rel="noopener noreferrer" className="hover:text-foreground text-muted-foreground">
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            <div className="flex items-center gap-2 rounded-full border px-3 py-1 text-xs">
              <span className="font-medium">{t('navigation.topbar.mintAddress')}</span>
              <span className="text-muted-foreground">{shortenAddress(tokenAddr)}</span>
              <button aria-label={t('navigation.topbar.copyMint')} onClick={() => copyToClipboard(tokenAddr)} className="hover:text-foreground text-muted-foreground">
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
            <DirectCheckinButton 
              variant="outline" 
              size="sm" 
              showIcon={true}
              showText={true}
              className="gap-2"
            />
          )}

          {/* Calendar Button - Only show when wallet is connected */}
          {activeAddress && (
            <CalendarDrawer>
              <Button variant="outline" size="sm" className="gap-2">
                <Calendar className="w-4 h-4" />
                <span className="hidden sm:inline">{t('rewards.checkinCalendar')}</span>
              </Button>
            </CalendarDrawer>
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