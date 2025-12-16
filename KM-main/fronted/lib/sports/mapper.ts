import type { MockFixture } from './mockFixtures'
import { classifyFixtureTitle, normalizeStatus } from './classification'
import { formatDateTime } from '@/lib/utils'
import type { LiveMatch } from '@/components/sports/LiveMatchCard'

function abbr(name?: string) {
  const s = String(name ?? '').trim()
  if (!s) return ''
  const letters = s.split(/\s+/).map(w => w[0] || '').join('').toUpperCase()
  return letters.slice(0, 3) || s.slice(0, 3).toUpperCase()
}

export function fixtureToLiveMatch(f: MockFixture | any): LiveMatch {
  const homeName = f.homeTeam ?? f.home_team ?? 'Home'
  const awayName = f.awayTeam ?? f.away_team ?? 'Away'
  const kickoff = f.kickoffTime ?? f.kickoff_time ?? new Date().toISOString()
  const { sport, league } = classifyFixtureTitle(String(f.title ?? ''), String(f.sport ?? 'Sports'))
  const norm = normalizeStatus(f.status)
  const isLive = norm === 'live'
  const oddsRaw = isLive ? (f.liveOdds ?? f.live_odds ?? undefined) : (f.preOdds ?? f.pre_odds ?? undefined)
  const isFinal = norm === 'final'
  const phase = isFinal ? 'Full Time' : isLive ? 'In Play' : 'Scheduled'
  const startTime = typeof kickoff === 'string' ? kickoff : new Date(kickoff).toISOString()
  const odds = oddsRaw ?? undefined
  const idStr = String(f.id)
  const hsRaw = (f.homeScore ?? f.home_score)
  const asRaw = (f.awayScore ?? f.away_score)
  const hsNum = Number(hsRaw)
  const asNum = Number(asRaw)
  let hs = Number.isFinite(hsNum) ? hsNum : undefined
  let as = Number.isFinite(asNum) ? asNum : undefined
  if (isFinal && ((hs ?? 0) === 0) && ((as ?? 0) === 0)) {
    hs = undefined
    as = undefined
  }
  const homeCode = (f.homeAbbr ?? f.home_abbr ?? undefined) || abbr(homeName)
  const awayCode = (f.awayAbbr ?? f.away_abbr ?? undefined) || abbr(awayName)
  return {
    id: String(f.id),
    sport: sport || f.sport,
    league: league ?? f.league,
    teams: {
      home: { id: f.homeTeamId, name: homeName, code: homeCode, score: typeof hs === 'number' ? hs : undefined },
      away: { id: f.awayTeamId, name: awayName, code: awayCode, score: typeof as === 'number' ? as : undefined },
    },
    status: {
      time: isLive ? undefined : formatDateTime(startTime),
      isLive,
      phase,
      finished: isFinal,
    },
    liveOdds: odds ? { home: odds.home, away: odds.away, draw: (odds as any)?.draw ?? undefined } : undefined,
    marketUrl: `/sports-betting?fixtureId=${encodeURIComponent(idStr)}`,
    startTime,
  }
}
