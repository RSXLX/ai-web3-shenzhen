import React from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { NBATeamGameLog } from '@/types/sports';
import { Badge } from '@/components/ui/badge';
import { useSimpleTranslation } from '@/lib/i18n-simple';

interface TeamGameLogTableProps {
  games: NBATeamGameLog[];
}

export function TeamGameLogTable({ games }: TeamGameLogTableProps) {
  const { t } = useSimpleTranslation();

  if (!games || games.length === 0) {
    return (
      <Card>
        <CardContent className="p-4 text-center text-muted-foreground">
          {t('sports.team.table.noGames')}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-bold">{t('sports.team.recentGames')}</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('sports.team.table.date')}</TableHead>
                <TableHead>{t('sports.team.table.matchup')}</TableHead>
                <TableHead className="text-center">{t('sports.team.table.result')}</TableHead>
                <TableHead className="text-center">{t('sports.team.table.score')}</TableHead>
                <TableHead className="text-center">FG%</TableHead>
                <TableHead className="text-center hidden md:table-cell">3P%</TableHead>
                <TableHead className="text-center">AST</TableHead>
                <TableHead className="text-center">REB</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {games.slice(0, 5).map((game) => (
                <TableRow key={game.Game_ID}>
                  <TableCell className="whitespace-nowrap text-xs">{game.GAME_DATE}</TableCell>
                  <TableCell className="text-xs font-medium">{game.MATCHUP}</TableCell>
                  <TableCell className="text-center">
                    <Badge variant={game.WL === 'W' ? 'default' : 'destructive'} className="text-[10px] px-1.5 h-5">
                      {game.WL}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-center font-bold text-sm">
                    {game.PTS}
                  </TableCell>
                  <TableCell className="text-center text-xs">{(game.FG_PCT * 100).toFixed(1)}%</TableCell>
                  <TableCell className="text-center text-xs hidden md:table-cell">{(game.FG3_PCT * 100).toFixed(1)}%</TableCell>
                  <TableCell className="text-center text-xs">{game.AST}</TableCell>
                  <TableCell className="text-center text-xs">{game.REB}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
