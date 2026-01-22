import React, { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { NBAScoreboardGame } from '@/types/sports';
import { fetchScoreboard } from '@/lib/api/sports';
import { useSimpleTranslation } from '@/lib/i18n-simple';
import { Calendar, RefreshCcw } from 'lucide-react';

export function Scoreboard() {
  const { t } = useSimpleTranslation();
  const [games, setGames] = useState<NBAScoreboardGame[]>([]);
  const [date, setDate] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await fetchScoreboard();
      setGames(data.games || []);
      setDate(data.date || '');
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 60000); // Poll every minute
    return () => clearInterval(interval);
  }, []);

  if (games.length === 0 && !loading) return null;

  return (
    <div className="w-full mb-6">
      <div className="flex items-center justify-between mb-2 px-1">
        <h3 className="text-sm font-semibold flex items-center text-muted-foreground">
          <Calendar className="w-4 h-4 mr-2" />
          NBA Games {date}
        </h3>
        <button 
          onClick={loadData} 
          disabled={loading}
          className={`text-xs text-muted-foreground hover:text-primary flex items-center ${loading ? 'opacity-50' : ''}`}
        >
          <RefreshCcw className={`w-3 h-3 mr-1 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>
      
      <ScrollArea className="w-full whitespace-nowrap rounded-md border bg-card">
        <div className="flex p-4 gap-4">
          {games.map((g) => (
            <Card key={g.gameId} className="min-w-[200px] inline-block border bg-muted/20 hover:bg-muted/40 transition-colors">
              <CardContent className="p-3">
                <div className="flex justify-between items-center mb-2">
                  <Badge variant={
                    g.gameStatus.includes('Final') ? 'outline' : 
                    g.gameStatus.includes('Scheduled') ? 'secondary' : 'default'
                  } className="text-[10px] h-5 px-1.5">
                    {g.gameStatus}
                  </Badge>
                  <span className="text-[10px] text-muted-foreground">
                    {new Date(g.gameTimeUTC).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="font-semibold text-sm truncate max-w-[120px]" title={g.awayTeam.teamName}>
                      {g.awayTeam.teamName}
                    </span>
                    {g.awayTeam.score !== undefined && (
                      <span className="font-bold text-sm">{g.awayTeam.score}</span>
                    )}
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="font-semibold text-sm truncate max-w-[120px]" title={g.homeTeam.teamName}>
                      {g.homeTeam.teamName}
                    </span>
                    {g.homeTeam.score !== undefined && (
                      <span className="font-bold text-sm">{g.homeTeam.score}</span>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
          {games.length === 0 && loading && (
             <div className="flex items-center justify-center min-w-[200px] h-[88px] text-muted-foreground text-sm">
                Loading scores...
             </div>
          )}
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </div>
  );
}
