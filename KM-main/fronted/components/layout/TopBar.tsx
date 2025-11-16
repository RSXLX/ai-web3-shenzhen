'use client';

import { Bell, User } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { LanguageSwitcher } from './LanguageSwitcher';
import UnifiedConnectButton from '@/components/wallet/UnifiedConnectButton';


interface TopBarProps {
  sidebarWidth?: number;
}

export function TopBar({ sidebarWidth = 256 }: TopBarProps) {
  return (
    <header 
      className="fixed top-0 right-0 h-16 bg-background z-30 transition-all duration-300"
      style={{ left: `${sidebarWidth}px` }}
    >
      <div className="flex items-center justify-end h-full px-6">
        {/* Right side actions */}
        <div className="flex items-center space-x-4">
          {/* Notifications */}
          <Button variant="ghost" size="icon" className="relative">
            <Bell className="w-5 h-5" />
            <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full text-xs"></span>
          </Button>

          {/* Language Switcher */}
          <LanguageSwitcher />

          {/* Personal Space */}
          <Link href="/account/profile" className="inline-flex items-center">
            <Button variant="outline" size="sm" className="gap-2">
              <User className="w-4 h-4" />
              个人空间
            </Button>
          </Link>
          <UnifiedConnectButton />
        </div>
      </div>
    </header>
  );
}