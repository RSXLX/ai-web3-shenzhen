import React, { useEffect, useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { apiClient } from '@/lib/apiClient';

interface PlayerStats {
  personId: number;
  name: string;
  position?: string;
  points: number;
  rebounds: number;
  assists: number;
  minutes: string;
  fieldGoalsMade: number;
  fieldGoalsAttempted: number;
}

interface TeamStats {
  teamId: number;
  teamName: string;
  teamCity: string;
  players: PlayerStats[];
}

interface PlayerStatsTableProps {
  gameId: string | number;
  homeTeamId?: number;
  awayTeamId?: number;
  homeTeamName?: string;
  awayTeamName?: string;
  status?: string; // 'pre', 'live', 'final'
}

export function PlayerStatsTable({ gameId, homeTeamId, awayTeamId, homeTeamName, awayTeamName, status = 'pre' }: PlayerStatsTableProps) {
  const [data, setData] = useState<{ home: TeamStats | null; away: TeamStats | null }>({ home: null, away: null });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Helper to normalize status
  const normalizedStatus = (status || 'pre').toLowerCase();
  const isPre = normalizedStatus === 'pre' || normalizedStatus === 'pending' || normalizedStatus === 'scheduled';
  
  useEffect(() => {
    // If no gameId, we can still show rosters if we have teamIds
    if (!gameId && !homeTeamId && !awayTeamId) return;

    const fetchData = async () => {
      setLoading(true);
      try {
        // Fetch DB players first (we need them for enrichment or fallback)
        const dbPlayersMap = new Map<number, any>();
        const dbHomePlayers: any[] = [];
        const dbAwayPlayers: any[] = [];
        
        try {
            const fetchTeamPlayers = async (tid: any) => {
                if (!tid) return [];
                const res = await apiClient.get('/api/v1/sports/nba/players', { query: { team_id: tid, active: true } });
                return res?.data?.players || res?.players || (Array.isArray(res?.data) ? res.data : []) || [];
            };

            const [homeP, awayP] = await Promise.all([
                fetchTeamPlayers(homeTeamId),
                fetchTeamPlayers(awayTeamId)
            ]);
            
            homeP.forEach((p: any) => { dbHomePlayers.push(p); if(p.playerId) dbPlayersMap.set(p.playerId, p); });
            awayP.forEach((p: any) => { dbAwayPlayers.push(p); if(p.playerId) dbPlayersMap.set(p.playerId, p); });
        } catch (e) {
            console.warn('Failed to fetch DB players', e);
        }

        // Try fetch live boxscore only if not strictly pre-match or if we want to check for early start
        // But if isPre is true, we might just want to show Roster immediately to save calls, 
        // unless we suspect game might have started.
        // Let's always try fetching if gameId looks valid, but prioritize DB if isPre.
        
        let boxscoreGame: any = null;
        if (!isPre) {
            try {
                const baseUrl = process.env.NEXT_PUBLIC_NBA_SERVICE_URL || 'http://localhost:5005';
                let targetId = String(gameId);
                if (/^\d+$/.test(targetId)) {
                    if (targetId.length < 10) targetId = targetId.padStart(10, '0');
                    const res = await fetch(`${baseUrl}/nba/game/${targetId}/boxscore`);
                    if (res.ok) {
                        const json = await res.json();
                        if (json.game) boxscoreGame = json.game;
                    }
                }
            } catch (e) {
                console.warn('Failed to fetch boxscore', e);
            }
        }

        if (boxscoreGame) {
            // Strategy A: Use Boxscore and enrich
            const parsePlayers = (teamNode: any): TeamStats => {
                const players: PlayerStats[] = (teamNode.players || []).map((p: any) => {
                    const dbP = dbPlayersMap.get(p.personId);
                    return {
                        personId: p.personId,
                        name: dbP ? (dbP.fullName || dbP.full_name) : (p.name || p.nameI),
                        position: dbP ? dbP.position : (p.position || ''),
                        points: parseInt(p.statistics.points || 0),
                        rebounds: parseInt(p.statistics.reboundsTotal || 0),
                        assists: parseInt(p.statistics.assists || 0),
                        minutes: p.statistics.minutes || '0:00',
                        fieldGoalsMade: parseInt(p.statistics.fieldGoalsMade || 0),
                        fieldGoalsAttempted: parseInt(p.statistics.fieldGoalsAttempted || 0),
                    };
                });
                players.sort((a, b) => b.points - a.points);
                return {
                    teamId: teamNode.teamId,
                    teamName: teamNode.teamName,
                    teamCity: teamNode.teamCity,
                    players
                };
            };
            setData({
                home: parsePlayers(boxscoreGame.homeTeam),
                away: parsePlayers(boxscoreGame.awayTeam)
            });
        } else {
            // Strategy B: Fallback to DB Roster (Pre-match or Data Unavailable)
            const mapDB = (list: any[], tid: number, name: string, city: string): TeamStats => {
                const players: PlayerStats[] = list.map(p => ({
                    personId: p.playerId,
                    name: p.fullName || p.full_name,
                    position: p.position || '',
                    points: 0,
                    rebounds: 0,
                    assists: 0,
                    minutes: '-',
                    fieldGoalsMade: 0,
                    fieldGoalsAttempted: 0
                }));
                // Sort by name or position?
                return {
                    teamId: tid,
                    teamName: name,
                    teamCity: city,
                    players
                };
            };
            
            if (dbHomePlayers.length > 0 || dbAwayPlayers.length > 0) {
                setData({
                    home: mapDB(dbHomePlayers, homeTeamId || 0, homeTeamName || 'Home', ''),
                    away: mapDB(dbAwayPlayers, awayTeamId || 0, awayTeamName || 'Away', '')
                });
            } else {
                setData({ home: null, away: null });
            }
        }
        setError(null);
      } catch (err) {
        console.error(err);
        setError('Could not load player stats');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
    // Only poll if not pre-match
    if (!isPre) {
        const interval = setInterval(fetchData, 30000); 
        return () => clearInterval(interval);
    }
  }, [gameId, homeTeamId, awayTeamId, isPre]); // Add isPre to deps

  if (loading && !data.home) return <div className="text-sm text-muted-foreground p-4">Loading roster...</div>;
  if (error) return null;
  if (!data.home || !data.away) return null;

  const renderTable = (team: TeamStats) => (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[140px]">Player</TableHead>
            <TableHead className="w-[60px]">Pos</TableHead>
            {!isPre && (
                <>
                <TableHead className="text-right">PTS</TableHead>
                <TableHead className="text-right">REB</TableHead>
                <TableHead className="text-right">AST</TableHead>
                <TableHead className="text-right">MIN</TableHead>
                </>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {team.players.slice(0, isPre ? 50 : 15).map((p) => (
            <TableRow key={p.personId}>
              <TableCell className="font-medium">{p.name}</TableCell>
              <TableCell className="text-xs text-muted-foreground">{p.position}</TableCell>
              {!isPre && (
                  <>
                  <TableCell className="text-right">{p.points}</TableCell>
                  <TableCell className="text-right">{p.rebounds}</TableCell>
                  <TableCell className="text-right">{p.assists}</TableCell>
                  <TableCell className="text-right">{p.minutes}</TableCell>
                  </>
              )}
            </TableRow>
          ))}
          {team.players.length === 0 && (
              <TableRow>
                  <TableCell colSpan={isPre ? 2 : 6} className="text-center text-muted-foreground">
                      No players found
                  </TableCell>
              </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <Card className="mt-4">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Player Stats (Live)</CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="home">
          <TabsList className="grid w-full grid-cols-2 mb-4">
            <TabsTrigger value="home">{data.home.teamCity} {data.home.teamName}</TabsTrigger>
            <TabsTrigger value="away">{data.away.teamCity} {data.away.teamName}</TabsTrigger>
          </TabsList>
          <TabsContent value="home">{renderTable(data.home)}</TabsContent>
          <TabsContent value="away">{renderTable(data.away)}</TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
