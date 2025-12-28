'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import NextImage from 'next/image';
import type { CarouselItem, CarouselConfig } from '@/types/carousel';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getCardWidth } from '@/lib/constants/cardSizes';

type FitMode = 'cover' | 'contain' | 'fill' | 'none' | 'scale-down';
type ResponsiveAspect = string | { base?: string; sm?: string; md?: string; lg?: string; xl?: string };

type EnhancedCarouselProps = {
  items: CarouselItem[];
  config?: CarouselConfig;
  className?: string;
  fit?: FitMode;
  align?: 'center' | 'top' | 'bottom' | 'left' | 'right' | string;
  aspectRatio?: ResponsiveAspect;
  bgClassName?: string;
  priorityFirst?: boolean;
};

const defaultConfig: Required<CarouselConfig> = {
  scale: 1.2,
  paddingPx: 16,
  radiusPx: 10,
  shadow: '0 6px 18px rgba(0,0,0,0.12)',
  gapPx: 12,
  autoplayMs: 4000,
  preloadAdjacent: true,
  maxVisible: 3,
};

export function EnhancedCarousel({ items, config, className, fit = 'cover', align = 'center', aspectRatio = '16/9', bgClassName, priorityFirst = true }: EnhancedCarouselProps) {
  const cfg = { ...defaultConfig, ...(config ?? {}) };
  const enabledItems = useMemo(() => items.filter(i => i.enabled), [items]);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(0);
  const [startIndex, setStartIndex] = useState<number>(0);
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const itemWidth = useMemo(() => {
    // 使用统一的卡片宽度配置，移除px单位转换为数字
    const widthStr = getCardWidth(containerWidth, 'carousel');
    return parseInt(widthStr, 10);
  }, [containerWidth]);

  const visibleSlots = useMemo(() => {
    const slot = Math.max(1, Math.floor((containerWidth + cfg.gapPx) / (itemWidth + cfg.gapPx)));
    return Math.min(cfg.maxVisible, slot);
  }, [containerWidth, itemWidth, cfg.gapPx, cfg.maxVisible]);

  const nextPage = () => {
    const delta = (itemWidth + cfg.gapPx) * Math.max(1, visibleSlots);
    const el = scrollerRef.current; if (!el) return; el.scrollBy({ left: delta, behavior: 'smooth' });
  };
  const prevPage = () => {
    const delta = (itemWidth + cfg.gapPx) * Math.max(1, visibleSlots);
    const el = scrollerRef.current; if (!el) return; el.scrollBy({ left: -delta, behavior: 'smooth' });
  };

  const mapAlign = (v: string) => {
    if (v === 'center') return 'center';
    if (v === 'top') return 'center top';
    if (v === 'bottom') return 'center bottom';
    if (v === 'left') return 'left center';
    if (v === 'right') return 'right center';
    return v;
  };

  const aspectClasses = (() => {
    const known: Record<string, string> = {
      '16/9': 'aspect-[16/9]',
      '4/3': 'aspect-[4/3]',
      '1/1': 'aspect-[1/1]',
    };
    if (typeof aspectRatio === 'string') return known[aspectRatio] || 'aspect-[16/9]';
    const base = aspectRatio.base ? (known[aspectRatio.base] || '') : 'aspect-[16/9]';
    const sm = aspectRatio.sm ? ` sm:${known[aspectRatio.sm] || ''}` : '';
    const md = aspectRatio.md ? ` md:${known[aspectRatio.md] || ''}` : '';
    const lg = aspectRatio.lg ? ` lg:${known[aspectRatio.lg] || ''}` : '';
    const xl = aspectRatio.xl ? ` xl:${known[aspectRatio.xl] || ''}` : '';
    return `${base}${sm}${md}${lg}${xl}`.trim();
  })();

  const imageFitClass = fit === 'contain' ? 'object-contain' : fit === 'cover' ? 'object-cover' : '';
  const containerBg = bgClassName || (fit === 'contain' ? 'bg-neutral-900' : '');

  return (
    <div ref={containerRef} className={className || ''}>
      <div className="relative w-full max-w-full overflow-hidden">
        <div className="absolute left-2 top-1/2 -translate-y-1/2 z-10">
          <Button variant="ghost" size="sm" aria-label="上一屏" onClick={prevPage}>
            <ChevronLeft className="w-4 h-4" />
          </Button>
        </div>
        <div className="absolute right-2 top-1/2 -translate-y-1/2 z-10">
          <Button variant="ghost" size="sm" aria-label="下一屏" onClick={nextPage}>
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
        <div ref={scrollerRef} className="flex gap-[4px] w-full max-w-full overflow-x-auto scroll-smooth scrollbar-hide snap-x snap-mandatory pb-0 box-border">
          {enabledItems.map((item) => {
            const isPriority = priorityFirst && enabledItems[0]?.id === item.id;
            return (
            <div key={item.id} style={{ width: itemWidth }} className="snap-start flex-shrink-0">
              <Link href={item.href} className="block" prefetch>
                <Card className="cursor-pointer select-none tech-card border rounded-md transition-transform duration-300 ease-out hover:scale-[1.01] hover:shadow-md">
                  <CardContent className="p-2">
                    <div className={`w-full relative overflow-hidden rounded-md ${aspectClasses} ${containerBg}`}>
                      <NextImage src={item.imageUrl} alt={item.title} fill sizes="(max-width: 640px) 100vw, 50vw" priority={isPriority} {...(!isPriority ? { loading: 'lazy' as const } : {})} className={imageFitClass} style={{ objectPosition: mapAlign(align) }} />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </div>
          );})}
        </div>
      </div>
    </div>
  );
}

export default EnhancedCarousel;
