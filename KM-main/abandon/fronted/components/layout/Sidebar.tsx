'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSimpleTranslation } from '@/lib/i18n-simple';
import { usePathname } from 'next/navigation';
import { 
  Home, 
  BarChart3, 
  Trophy, 
  DollarSign, 
  Newspaper, 
  Puzzle,
  LogIn,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import Image from 'next/image';
import { Separator } from '@/components/ui/separator';

// Remove external config dependency

const icons = {
  Home,
  BarChart3,
  Trophy,
  DollarSign,
  Newspaper,
  Puzzle,
  LogIn
};

interface SidebarProps {
  isCollapsed?: boolean;
  onToggle?: () => void;
  onClose?: () => void; // 接受但不使用，保持菜单始终显示
}

export function Sidebar({ isCollapsed = false, onToggle, onClose }: SidebarProps) {
  const { t } = useSimpleTranslation();
  const pathname = usePathname();

  // Define navigation items
  const mainNav = [
    { id: 'home', label: t('navigation.home'), href: '/', icon: 'Home' },
    { id: 'account-bets', label: t('navigation.accountBets'), href: '/account/bets', icon: 'BarChart3' },
    { id: 'leaderboard', label: t('navigation.leaderboard'), href: '/leaderboard', icon: 'Trophy' },
    // { id: 'admin', label: t('navigation.admin'), href: '/admin', icon: 'LogIn' },
  ];



  const footer = [
    { id: 'footer.about', href: '/about' },
    { id: 'footer.privacy', href: '/privacy' },
    { id: 'footer.terms', href: '/terms' },
    { id: 'footer.contact', href: '/contact' }
  ];

  return (
    <aside
      className={cn(
        'fixed left-0 top-0 h-full z-40 transition-all duration-300',
        'bg-card border-r border-border/40',
        isCollapsed ? 'w-16' : 'w-64'
      )}
    >
      <div className="p-4">
        <div className="flex items-center justify-between">
          {!isCollapsed && (
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-md overflow-hidden">
                <Image src="/favicon.ico" alt="Logo" width={32} height={32} />
              </div>
              <span className="font-semibold text-base">K Market</span>
            </div>
          )}
          <Button variant="ghost" size="icon" onClick={onToggle} aria-label="Toggle sidebar">
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </Button>
        </div>
      </div>

      <Separator className="opacity-50" />

      <nav className="px-2 py-3 space-y-1">
        {mainNav.map((item) => {
          const Icon = icons[item.icon as keyof typeof icons] || Home;
          const active = pathname === item.href;
          return (
            <Link key={item.id} href={item.href} aria-current={active ? 'page' : undefined}>
              <Button
                variant={active ? 'secondary' : 'ghost'}
                className={cn(
                  'w-full',
                  isCollapsed ? 'justify-center' : 'justify-start gap-3',
                  active ? 'bg-accent text-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                )}
              >
                <Icon className="w-4 h-4" />
                {!isCollapsed && <span className="text-sm">{item.label}</span>}
              </Button>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
