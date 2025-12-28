import React from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { NBAStanding } from '@/types/sports';
import { Badge } from '@/components/ui/badge';
import { useSimpleTranslation } from '@/lib/i18n-simple';

interface LeagueStandingsTableProps {
  standings: NBAStanding[];
  highlightTeamId?: string; // Team ID or name to highlight
}

export function LeagueStandingsTable({ standings, highlightTeamId }: LeagueStandingsTableProps) {
  const { t } = useSimpleTranslation();

  // Filter or sort standings if necessary. Assuming they come sorted by rank/conference.
  // For simplicity, we might just show them as is, or filter by conference of the highlight team if we knew it.
  // But strictly, we'll just show the top list or the relevant conference list if provided.
  // For now, let's display nicely.

  if (!standings || standings.length === 0) {
    return (
      <Card>
        <CardContent className="p-4 text-center text-muted-foreground">
          {t('sports.team.table.noStandings')}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-bold">{t('sports.team.standings')}</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[50px]">{t('sports.team.table.rank')}</TableHead>
                <TableHead>{t('sports.team.table.team')}</TableHead>
                <TableHead className="text-center">{t('sports.team.table.wins')}</TableHead>
                <TableHead className="text-center">{t('sports.team.table.losses')}</TableHead>
                <TableHead className="text-center">{t('sports.team.table.pct')}</TableHead>
                <TableHead className="text-center">L10</TableHead>
                <TableHead className="text-center">{t('sports.team.table.streak')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {standings.map((team, index) => {
                const isHighlighted = 
                  String(team.TeamID) === highlightTeamId || 
                  team.TeamName === highlightTeamId ||
                  (highlightTeamId && team.TeamName.includes(highlightTeamId));

                return (
                  <TableRow key={team.TeamID} className={isHighlighted ? 'bg-muted/60 font-medium border-l-4 border-l-primary' : ''}>
                    <TableCell>{team.PlayoffRank || index + 1}</TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span>{team.TeamCity} {team.TeamName}</span>
                        <span className="text-[10px] text-muted-foreground">{team.Conference}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-center text-green-600">{team.WINS}</TableCell>
                    <TableCell className="text-center text-red-600">{team.LOSSES}</TableCell>
                    <TableCell className="text-center">{(team.WinPCT * 100).toFixed(1)}%</TableCell>
                    <TableCell className="text-center text-xs">{team.L10}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant={team.CurrentStreak > 0 ? 'default' : 'destructive'} className="text-[10px] px-1 h-5">
                        {team.strCurrentStreak}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
