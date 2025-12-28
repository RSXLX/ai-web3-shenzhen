'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { ConfigProvider } from 'antd';
import { useSimpleTranslation } from '@/lib/i18n-simple';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { t } = useSimpleTranslation();
  const nav = [
    { href: '/admin', label: t('admin.nav.overview') },
    { href: '/admin/markets', label: t('admin.nav.markets') },
    { href: '/admin/orders', label: t('admin.nav.orders') },
    { href: '/admin/users', label: t('admin.nav.users') },
    { href: '/admin/carousel', label: t('admin.nav.carousel') },
  ];

  return (
    <ConfigProvider theme={{ token: { borderRadius: 8 }, components: { Table: { cellPaddingBlock: 8 } } }} componentSize="small">
      <div className="min-h-screen bg-background pt-16">
        <div className="flex">
          <aside className="w-56 shrink-0 border-r bg-card">
          <div className="p-4 border-b">
            <div className="font-semibold">{t('admin.header.title')}</div>
            <div className="text-xs text-muted-foreground">{t('admin.header.subtitle')}</div>
          </div>
          <nav className="p-2 space-y-1">
            {nav.map((n) => {
              const active = pathname === n.href;
              return (
                <Link key={n.href} href={n.href} className={cn(
                  'block rounded px-3 py-2 text-sm hover:bg-accent hover:text-accent-foreground',
                  active && 'bg-accent text-foreground'
                )}>{n.label}</Link>
              );
            })}
          </nav>
          </aside>

          <main className="flex-1 min-h-screen">
            <div className="max-w-7xl mx-auto px-6 py-6">{children}</div>
          </main>
        </div>
      </div>
    </ConfigProvider>
  );
}