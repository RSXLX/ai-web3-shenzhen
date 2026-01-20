'use client';

import React, { useEffect, useState } from 'react';
import { EnhancedCarousel } from '@/components/ui/EnhancedCarousel';
import type { CarouselItem } from '@/types/carousel';
import { apiClient } from '@/lib/apiClient';

export default function TestCarouselPage() {
  const [items, setItems] = useState<CarouselItem[]>([]);
  useEffect(() => {
    (async () => {
      const raw = await apiClient.get('/api/admin/carousel');
      const payload = raw?.data ?? raw;
      const list: any[] = Array.isArray(payload?.items) ? payload.items : Array.isArray(raw?.items) ? raw.items : [];
      const toAbs = (u: string) => {
        if (!u) return '';
        if (u.startsWith('http://') || u.startsWith('https://')) return u;
        if (u.startsWith('/')) return u; // 由前端同源路由/重写转发
        return u;
      };
      const normalize = (u: string) => {
        if (!u) return '';
        const s = String(u);
        const m1 = s.match(/^https?:\/\/[^/]+\/api\/v1\/api\/wallpaper\/(.+)$/);
        if (m1) return `/api/wallpaper/${m1[1]}`;
        const m2 = s.match(/^https?:\/\/[^/]+\/api\/wallpaper\/(.+)$/);
        if (m2) return `/api/wallpaper/${m2[1]}`;
        if (s.startsWith('/api/v1/api/wallpaper/')) return s.replace('/api/v1', '');
        if (s.startsWith('/')) return s;
        return s;
      };
      const mapped = list.map((it) => ({
        id: String(it.id || ''),
        title: String(it.title || ''),
        subtitle: it.subtitle || undefined,
        imageUrl: normalize(String(it.image_url || it.imageUrl || '')),
        href: String(it.href || ''),
        order: Number(it.order || 1),
        enabled: Boolean(it.enabled ?? true),
        createdAt: it.created_at || it.createdAt || undefined,
        updatedAt: it.updated_at || it.updatedAt || undefined,
      }));
      setItems(mapped);
    })();
  }, []);
  return (
    <div className="container mx-auto px-4 py-6">
      <h1 className="text-xl font-semibold mb-3">Enhanced Carousel 预览</h1>
      <div className="space-y-8">
        <div>
          <h2 className="text-base font-medium mb-2">模式：cover（默认）</h2>
          <EnhancedCarousel items={items} fit="cover" aspectRatio={{ base: '1/1', md: '4/3', lg: '16/9' }} align="center" />
        </div>
        <div>
          <h2 className="text-base font-medium mb-2">模式：contain（留白适配）</h2>
          <EnhancedCarousel items={items} fit="contain" aspectRatio={{ base: '1/1', md: '4/3', lg: '16/9' }} align="center" bgClassName="bg-neutral-900" />
        </div>
      </div>
    </div>
  );
}