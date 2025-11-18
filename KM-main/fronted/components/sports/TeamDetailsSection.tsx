'use client';

import React, { useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { TeamInfo } from './TeamInfo';
import { PlayerInfo } from './PlayerInfo';
import { TeamStats } from './TeamStats';
import { mockTeamDetails, mockBasketballPlayer, mockFootballPlayer } from '@/lib/sports/mockTeamData';
import { mockTeamsAPI } from '@/lib/sports/mockTeamsAPI';
import { useSimpleTranslation } from '@/lib/i18n-simple';
import type { LiveMatch } from './LiveMatchCard';

interface TeamDetailsSectionProps {
  match?: LiveMatch | null;
}

export function TeamDetailsSection({ match }: TeamDetailsSectionProps) {
  const { t } = useSimpleTranslation();
  const [selectedTeam, setSelectedTeam] = useState<'home' | 'away'>('home');
  const [teamDetails, setTeamDetails] = useState(mockTeamDetails);
  
  // 根据选择的球队获取对应的数据
  const getTeamData = () => {
    if (!match) return mockTeamDetails;
    const teamName = selectedTeam === 'home' ? match.teams.home.name : match.teams.away.name;
    const short = (teamName || '').split(/\s+/).map(w => (w[0] || '')).join('').toUpperCase().slice(0, 6) || teamName.toUpperCase();
    const allTeams = mockTeamsAPI.getAllTeams();
    const foundTeam = allTeams.find(team => 
      team.name.toLowerCase() === teamName.toLowerCase() ||
      team.shortName?.toLowerCase() === teamName.toLowerCase()
    );
    if (foundTeam) return foundTeam;
    return { ...mockTeamDetails, name: teamName, shortName: short } as typeof mockTeamDetails;
  };
  
  // 当选择的球队改变时更新数据
  React.useEffect(() => {
    setTeamDetails(getTeamData());
  }, [selectedTeam, match]);
  
  // 根据运动类型选择不同的球员数据
  const getSamplePlayers = () => {
    if (match?.sport === 'Basketball') {
      return [mockBasketballPlayer, ...teamDetails.players.slice(0, 2)];
    } else if (match?.sport === 'American Football') {
      return [mockFootballPlayer, ...teamDetails.players.slice(0, 2)];
    }
    return teamDetails.players.slice(0, 4);
  };

  const samplePlayers = getSamplePlayers();

  if (!match) {
    return null;
  }

  return (
    <div className="space-y-6">
      {/* 球队选择器 */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-bold">{t('sports.team.title')}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex space-x-2 mb-4">
            <button
              onClick={() => setSelectedTeam('home')}
              className={`flex-1 p-3 rounded-lg border transition-colors ${
                selectedTeam === 'home' 
                  ? 'bg-primary text-primary-foreground border-primary' 
                  : 'bg-muted hover:bg-muted/80 border-border'
              }`}
            >
              <div className="text-center">
                <p className="font-semibold">{match.teams.home.name}</p>
                <Badge variant="secondary" className="mt-1">{t('sports.team.homeBadge')}</Badge>
              </div>
            </button>
            <button
              onClick={() => setSelectedTeam('away')}
              className={`flex-1 p-3 rounded-lg border transition-colors ${
                selectedTeam === 'away' 
                  ? 'bg-primary text-primary-foreground border-primary' 
                  : 'bg-muted hover:bg-muted/80 border-border'
              }`}
            >
              <div className="text-center">
                <p className="font-semibold">{match.teams.away.name}</p>
                <Badge variant="secondary" className="mt-1">{t('sports.team.awayBadge')}</Badge>
              </div>
            </button>
          </div>

          {/* 选中球队的详细信息 */}
          <Tabs defaultValue="info" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="info">{t('sports.team.tabs.info')}</TabsTrigger>
              <TabsTrigger value="players">{t('sports.team.tabs.players')}</TabsTrigger>
              <TabsTrigger value="stats">{t('sports.team.tabs.stats')}</TabsTrigger>
            </TabsList>

            <TabsContent value="info" className="mt-6">
              <TeamInfo team={teamDetails.info || (teamDetails as any)} />
            </TabsContent>

            <TabsContent value="players" className="mt-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">{t('sports.team.lineup.title')}</h3>
                  <Badge variant="outline">
                    {selectedTeam === 'home' ? match.teams.home.name : match.teams.away.name}
                  </Badge>
                </div>
                <div className="grid gap-4">
                  {samplePlayers.map((player) => (
                    <PlayerInfo key={player.id} player={player} />
                  ))}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="stats" className="mt-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold">{t('sports.team.stats.title')}</h3>
                  <Badge variant="outline">
                    {teamDetails.stats.season} {t('sports.team.stats.seasonSuffix')}
                  </Badge>
                </div>
                <TeamStats stats={teamDetails.stats} />
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* 对阵历史和预测 */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-bold">{t('sports.team.matchup.title')}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* 最近交锋 */}
            <div>
              <h4 className="font-semibold mb-3">{t('sports.team.matchup.recent')}</h4>
              <div className="space-y-2">
                {teamDetails.recentMatches.map((recentMatch) => (
                  <div key={recentMatch.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                    <div className="flex items-center space-x-3">
                      <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white ${
                        recentMatch.result === 'W' ? 'bg-green-500' : 
                        recentMatch.result === 'L' ? 'bg-red-500' : 'bg-yellow-500'
                      }`}>
                        {recentMatch.result}
                      </div>
                      <div>
                        <p className="text-sm font-medium">
                          {t('sports.team.vs')} {typeof recentMatch.opponent === 'string' ? recentMatch.opponent : recentMatch.opponent.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {recentMatch.date} · {recentMatch.competition}
                        </p>
                      </div>
                    </div>
                    <div className="text-sm font-bold">
                      {typeof recentMatch.score === 'string' ? recentMatch.score : `${recentMatch.score.home}-${recentMatch.score.away}`}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 即将到来的比赛 */}
            <div>
              <h4 className="font-semibold mb-3">{t('sports.team.matchup.upcoming')}</h4>
              <div className="space-y-2">
                {teamDetails.upcomingMatches.map((upcomingMatch) => (
                  <div key={upcomingMatch.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                    <div>
                      <p className="text-sm font-medium">
                        {t('sports.team.vs')} {typeof upcomingMatch.opponent === 'string' ? upcomingMatch.opponent : upcomingMatch.opponent.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {upcomingMatch.date} · {upcomingMatch.competition}
                      </p>
                      {upcomingMatch.venue && (
                        <p className="text-xs text-muted-foreground">
                          {upcomingMatch.venue}
                        </p>
                      )}
                    </div>
                    <Badge variant={upcomingMatch.isHome ? "default" : "secondary"}>
                      {upcomingMatch.isHome ? t('sports.team.matchup.home') : t('sports.team.matchup.away')}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
