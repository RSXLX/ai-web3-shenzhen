'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { TeamInfo } from './TeamInfo';
import { PlayerInfo } from './PlayerInfo';
import { TeamStats } from './TeamStats';
import { mockTeamDetails } from '@/lib/sports/mockTeamData';
import { useSimpleTranslation } from '@/lib/i18n-simple';
import type { LiveMatch } from './LiveMatchCard';
import { fetchTeamDetails, fetchStandings, fetchTeamGameLog } from '@/lib/api/sports';
import { TeamDetails, NBAStanding, NBATeamGameLog } from '@/types/sports';
import { mockTeamsAPI } from '@/lib/sports/mockTeamsAPI';
import { LeagueStandingsTable } from './LeagueStandingsTable';
import { TeamGameLogTable } from './TeamGameLogTable';

interface TeamDetailsSectionProps {
  match?: LiveMatch | null;
}

/**
 * 验证 teamId 是否有效
 * 只有有效的正整数数字ID才被认为是有效的球队ID
 */
function isValidTeamId(id: string | number | undefined | null): boolean {
  if (id === undefined || id === null) return false;
  const strId = String(id).trim();
  if (!strId || strId === 'undefined' || strId === 'null') return false;
  
  // 只有纯数字且大于0的ID才被认为是有效的
  const numId = Number(strId);
  if (isNaN(numId) || numId <= 0) return false;
  
  // 确保是纯数字（不包含字母）
  if (!/^\d+$/.test(strId)) return false;
  
  return true;
}

/**
 * 通过球队名称从本地数据中查找球队详情
 */
function findTeamByName(teamName: string): TeamDetails | null {
  // First try to find by ID if the name looks like an ID
  if (/^\d+$/.test(teamName)) {
    const byId = mockTeamsAPI.getTeamById(teamName);
    if (byId) {
      return {
        ...byId,
        info: {
          id: byId.id || teamName,
          name: byId.name,
          shortName: byId.shortName || byId.name.substring(0, 3).toUpperCase(),
          logo: byId.logo || '',
          founded: byId.founded,
          country: byId.country || '',
          city: byId.city || '',
          stadium: byId.stadium,
          capacity: byId.capacity,
          website: byId.website,
          colors: byId.colors,
          league: byId.league || '',
          achievements: byId.achievements
        }
      } as TeamDetails;
    }
  }

  // Then try to search by name
  const results = mockTeamsAPI.searchTeams(teamName);
  if (results.length > 0) {
    const team = results[0];
    return {
      ...team,
      info: {
        id: team.id || '',
        name: team.name,
        shortName: team.shortName,
        logo: team.logo || '',
        founded: team.founded,
        country: team.country || '',
        city: team.city || '',
        stadium: team.stadium,
        capacity: team.capacity,
        website: team.website,
        colors: team.colors,
        league: team.league || '',
        achievements: team.achievements
      }
    } as TeamDetails;
  }
  return null;
}



export function TeamDetailsSection({ match }: TeamDetailsSectionProps) {
  const { t } = useSimpleTranslation();
  const [selectedTeam, setSelectedTeam] = useState<'home' | 'away'>('home');
  const [teamDetails, setTeamDetails] = useState<TeamDetails>(mockTeamDetails);
  const [loading, setLoading] = useState(false);
  const [standings, setStandings] = useState<NBAStanding[]>([]);
  const [gameLogs, setGameLogs] = useState<NBATeamGameLog[]>([]);
  
  // 缓存已请求的球队数据，避免重复请求
  const [cachedTeams, setCachedTeams] = useState<Map<string, TeamDetails>>(new Map());
  
  // 防抖机制，记录上次请求的teamId
  const lastRequestedTeamIdRef = useRef<string | null>(null);

  // Fetch standings once on mount
  useEffect(() => {
    fetchStandings().then(data => {
      setStandings(data);
    }).catch(console.error);
  }, []);
  
  // 组件卸载时清理缓存
  useEffect(() => {
    return () => {
      setCachedTeams(new Map());
    };
  }, []);
  
  // 当选择的球队或比赛改变时更新数据
  useEffect(() => {
    if (!match) return;

    const team = selectedTeam === 'home' ? match.teams.home : match.teams.away;
    const teamId = team.teamId || team.id;
    
    console.log(`[TeamDetails] 处理球队数据:`, {
      selectedTeam,
      teamName: team.name,
      teamId: teamId
    });
    
    // 如果teamId为空，直接返回，不进行任何请求
    if (!teamId) {
      console.log(`[TeamDetails] ⚠️ teamId为空，跳过请求`);
      return;
    }
    
    // 验证是否为有效的球队 ID
    if (!isValidTeamId(teamId)) {
      console.log(`[TeamDetails] ❌ 无效的球队ID "${teamId}", 尝试本地数据查找: "${team.name}"`);
      
      // 直接使用本地mock数据，避免重复请求nba_teams表
      const localTeam = findTeamByName(team.name);
      if (localTeam) {
        console.log(`[TeamDetails] ✅ 找到本地球队数据: "${team.name}"`);
        setTeamDetails(localTeam);
      } else {
        // 回退到 mock 数据并更新名称
        console.log(`[TeamDetails] ⚠️ 使用mock数据: "${team.name}"`);
        setTeamDetails({ ...mockTeamDetails, info: { ...mockTeamDetails.info, name: team.name } });
      }
      return;
    }

    // 防抖检查：如果上次请求的是同一个teamId，跳过请求
    const cacheKey = String(teamId);
    if (cachedTeams && lastRequestedTeamIdRef.current === cacheKey && cachedTeams.has(cacheKey)) {
      console.log(`[TeamDetails] 📦 使用缓存数据（防抖）: teamId="${teamId}"`);
      const cachedData = cachedTeams.get(cacheKey);
      if (cachedData) {
        setTeamDetails(cachedData);
      }
      return;
    }
    
    // 检查缓存中是否已有该球队数据
    if (cachedTeams && cachedTeams.has(cacheKey)) {
      console.log(`[TeamDetails] 📦 使用缓存数据: teamId="${teamId}"`);
      const cachedData = cachedTeams.get(cacheKey);
      if (cachedData) {
        setTeamDetails(cachedData);
        lastRequestedTeamIdRef.current = cacheKey;
      }
      return;
    }

    console.log(`[TeamDetails] 🚀 开始API请求: /api/v1/sports/teams/${teamId}`);
    setLoading(true);
    
    // Fetch basic details
    fetchTeamDetails(String(teamId))
      .then(data => {
        console.log(`[TeamDetails] ✅ API请求成功: teamId="${teamId}", 获取到数据:`, data?.info?.name || 'unknown');
        
        // 缓存成功获取的数据
        setCachedTeams(prev => {
          if (!prev) return new Map([[cacheKey, data]]);
          const newCache = new Map(prev);
          newCache.set(cacheKey, data);
          return newCache;
        });
        
        // 记录成功请求的teamId
        lastRequestedTeamIdRef.current = cacheKey;
        
        setTeamDetails(data);
      })
      .catch(err => {
        console.warn(`[TeamDetails] ❌ API请求失败: teamId="${teamId}", 错误:`, err.message);
        
        // API 失败时尝试本地数据查找
        const localTeam = findTeamByName(team.name);
        if (localTeam) {
          console.log(`[TeamDetails] 🔄 回退到本地数据: "${team.name}"`);
          setTeamDetails(localTeam);
        } else {
          console.log(`[TeamDetails] ⚠️ 最终回退到mock数据: "${team.name}"`);
          // 最后回退到 mock 数据
          setTeamDetails({ ...mockTeamDetails, info: { ...mockTeamDetails.info, name: team.name } });
        }
      })
      .finally(() => {
        setLoading(false);
      });

    // Fetch game logs (separate from main loading state to allow partial display)
    const gameLogsCacheKey = `gamelogs_${cacheKey}`;
    if (!cachedTeams || !cachedTeams.has(gameLogsCacheKey)) {
      fetchTeamGameLog(String(teamId))
        .then(data => {
          // 缓存game logs数据
          setCachedTeams(prev => {
            if (!prev) return new Map([[gameLogsCacheKey, data as any]]);
            const newCache = new Map(prev);
            newCache.set(gameLogsCacheKey, data as any);
            return newCache;
          });
          setGameLogs(data);
        })
        .catch(e => {
          console.error('Failed to fetch game logs', e);
          setGameLogs([]);
        });
    } else {
      // 使用缓存的game logs
      const cachedGameLogs = cachedTeams.get(gameLogsCacheKey);
      if (cachedGameLogs) {
        setGameLogs(cachedGameLogs as NBATeamGameLog[]);
      }
    }
  }, [selectedTeam, match?.teams?.home?.teamId, match?.teams?.away?.teamId, match?.teams?.home?.name, match?.teams?.away?.name]);
  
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

          {loading ? (
            <div className="flex justify-center p-10">
               <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : (
            /* 选中球队的详细信息 */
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
                      {teamDetails.info?.name || (selectedTeam === 'home' ? match.teams.home.name : match.teams.away.name)}
                    </Badge>
                  </div>
                  <div className="grid gap-4">
                    {teamDetails.players && teamDetails.players.length > 0 ? (
                      teamDetails.players.slice(0, 10).map((player) => (
                        <PlayerInfo 
                          key={player.id} 
                          player={{
                            ...player,
                            stats: player.stats || {}
                          }} 
                        />
                      ))
                    ) : (
                      <div className="text-center text-muted-foreground p-4">暂无球员数据</div>
                    )}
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
                  
                  {/* New: Game Logs and Standings */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="space-y-4">
                       <h4 className="font-semibold text-sm text-muted-foreground">Recent Performance</h4>
                       <TeamGameLogTable games={gameLogs} />
                    </div>
                    <div className="space-y-4">
                       <h4 className="font-semibold text-sm text-muted-foreground">League Context</h4>
                       <LeagueStandingsTable standings={standings} highlightTeamId={teamDetails.info?.name || teamDetails.name} />
                    </div>
                  </div>

                  <TeamStats stats={teamDetails.stats} />
                </div>
              </TabsContent>
            </Tabs>
          )}
        </CardContent>
      </Card>

      {/* 对阵历史和预测 */}
      {!loading && (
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
                  {teamDetails.recentMatches && teamDetails.recentMatches.length > 0 ? (
                    teamDetails.recentMatches.map((recentMatch) => (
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
                    ))
                  ) : (
                     <div className="text-sm text-muted-foreground">暂无近期比赛</div>
                  )}
                </div>
              </div>

              {/* 即将到来的比赛 */}
              <div>
                <h4 className="font-semibold mb-3">{t('sports.team.matchup.upcoming')}</h4>
                <div className="space-y-2">
                  {teamDetails.upcomingMatches && teamDetails.upcomingMatches.length > 0 ? (
                    teamDetails.upcomingMatches.map((upcomingMatch) => (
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
                    ))
                  ) : (
                    <div className="text-sm text-muted-foreground">暂无未来赛程</div>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
