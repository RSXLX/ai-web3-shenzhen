import { get, post } from './index'

interface TeamImport {
  team_id: number
  abbreviation: string
  city: string
  nickname: string
  logo_url?: string
}

interface PlayerImport {
  player_id: number
  team_id: number
  first_name: string
  last_name: string
  jersey_number?: string
  position?: string
}

export function importTeams(teams: TeamImport[]) {
  return post<{ imported: number }>('/admin/nba/teams/import', teams)
}

export function importPlayers(players: PlayerImport[]) {
  return post<{ imported: number }>('/admin/nba/players/import', players)
}

export function simulateMarket(params: {
  home_team: string
  away_team: string
  game_time?: string
  count?: number
}) {
  return post<{ markets: unknown[] }>('/admin/nba/simulate-market', params)
}

export function resolveTeams(query: string) {
  return get<{ teams: unknown[] }>('/admin/nba/teams/resolve', { params: { q: query } })
}

export function importStats() {
  return get<{ imported: number }>('/admin/nba/import/stats')
}
