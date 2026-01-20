// 统一的卡片宽度配置
// 用于确保所有组件的卡片宽度保持一致

export const CARD_WIDTHS = {
  // 分类按钮宽度（体育联赛分类）
  category: {
    sm: '100px',    // < 640px
    md: '120px',    // >= 640px  
    lg: '140px',    // >= 768px
    xl: '160px',    // >= 1024px
    '2xl': '180px', // >= 1280px
  },
  
  // 赛事卡片宽度（比赛卡片）
  event: {
    sm: '220px',    // < 640px
    md: '240px',    // >= 640px
    lg: '260px',    // >= 768px  
    xl: '280px',    // >= 1024px
    '2xl': '300px', // >= 1280px
    '3xl': '320px', // >= 1536px
  },
  
  // 轮播卡片宽度（图片卡片）
  carousel: {
    sm: '220px',    // < 640px
    md: '240px',    // >= 640px
    lg: '260px',    // >= 768px
    xl: '280px',    // >= 1024px  
    '2xl': '300px', // >= 1280px
    '3xl': '320px', // >= 1536px
  }
} as const;

// 获取当前断点对应的宽度
export const getCardWidth = (
  containerWidth: number, 
  type: 'category' | 'event' | 'carousel' = 'event'
) => {
  const widths = CARD_WIDTHS[type];
  
  if (containerWidth >= 1536) return widths['3xl'] || widths['2xl'];
  if (containerWidth >= 1280) return widths['2xl'];
  if (containerWidth >= 1024) return widths.xl;
  if (containerWidth >= 768) return widths.lg;
  if (containerWidth >= 640) return widths.md;
  return widths.sm;
};

// 获取响应式类名（用于Tailwind）
export const getResponsiveWidthClasses = (type: 'category' | 'event' | 'carousel' = 'event') => {
  const widths = CARD_WIDTHS[type];
  
  if (type === 'category') {
    return `w-[${widths.sm}] sm:w-[${widths.md}] md:w-[${widths.lg}] lg:w-[${widths.xl}] xl:w-[${widths['2xl']}]`;
  }
  
  // event 和 carousel 使用相同的宽度规则
  return `w-[${widths.sm}] sm:w-[${widths.md}] md:w-[${widths.lg}] lg:w-[${widths.xl}] xl:w-[${widths['2xl']}] 2xl:w-[${widths['3xl']}]`;
};