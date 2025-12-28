'use client';

import { useSimpleTranslation } from '@/lib/i18n-simple';

interface TopicCardProps {
  topic: {
    id: string;
    label: string;
    icon: string;
    color: string;
  };
  onClick: () => void;
}

export function TopicCard({ topic, onClick }: TopicCardProps) {
  const { t } = useSimpleTranslation();

  // Mock market count for each topic
  const getMarketCount = (topicId: string) => {
    const counts: Record<string, number> = {
      crypto: 24,
      sports: 18,
      politics: 12,
      economy: 15,
      gaming: 21,
      culture: 9,
      tech: 16
    };
    return counts[topicId] || 10;
  };

  return (
    <div 
      className="tech-card group cursor-pointer transition-all duration-300 hover:scale-105 hover:-translate-y-2"
      onClick={onClick}
    >
      <div className="p-6 text-center">
        {/* Icon */}
        <div 
          className="w-16 h-16 mx-auto mb-4 rounded-2xl flex items-center justify-center text-2xl text-white shadow-lg group-hover:shadow-xl transition-all duration-300"
          style={{ backgroundColor: topic.color }}
        >
          {topic.icon}
        </div>

        {/* Title */}
        <h3 className="text-xl font-bold text-foreground mb-2 group-hover:text-primary transition-colors">
          {t(`topics.${topic.id}`)}
        </h3>

        {/* Market Count */}
        <p className="text-sm text-muted-foreground mb-4">
          {getMarketCount(topic.id)} {t('markets.topic.activeMarkets')}
        </p>

        {/* Description based on topic */}
        <p className="text-xs text-muted-foreground line-clamp-2">
          {t(`topics.desc.${topic.id}`)}
        </p>

        {/* Hover indicator */}
        <div className="mt-4 text-xs text-primary opacity-0 group-hover:opacity-100 transition-opacity">
          {t('markets.topic.explore')}
        </div>
      </div>
    </div>
  );
}

// function getTopicDescription(topicId: string): string {
//   return t(`topics.desc.${topicId}`);
// }