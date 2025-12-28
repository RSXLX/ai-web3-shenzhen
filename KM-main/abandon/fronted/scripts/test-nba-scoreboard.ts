type Game = {
  gameId: string
  gameStatusText?: string
  gameStatus?: string
  gameTimeUTC?: string
  homeTeam: { teamName: string; score?: number }
  awayTeam: { teamName: string; score?: number }
}

function toIso(v?: string) {
  try { return v ? new Date(v).toISOString() : new Date().toISOString() } catch { return new Date().toISOString() }
}

function mapStatus(s?: string) {
  const v = String(s || '').toLowerCase()
  if (v.includes('final') || v.includes('ended')) return 'settled'
  if (v.includes('live') || v.includes('in')) return 'active'
  return 'pending'
}

function run(g: Game) {
  const marketIdStr = String(g.gameId || '').trim()
  const cleanNumericId = marketIdStr.replace(/\D+/g, '')
  const marketIdNum = Number(cleanNumericId || Date.now())
  const homeName = String(g?.homeTeam?.teamName || '').trim() || 'Home'
  const awayName = String(g?.awayTeam?.teamName || '').trim() || 'Away'
  const startISO = toIso(g.gameTimeUTC)
  const endISO = new Date(new Date(startISO).getTime() + 2 * 60 * 60 * 1000).toISOString()
  const statusVal = mapStatus(g.gameStatusText || g.gameStatus)
  const hScore = Number(g?.homeTeam?.score ?? 0) || 0
  const aScore = Number(g?.awayTeam?.score ?? 0) || 0

  const createPayload: any = {
    market_id: marketIdNum,
    title: `${homeName} vs ${awayName}`,
    description: `${homeName} vs ${awayName}`,
    option_a: homeName,
    option_b: awayName,
    start_time: startISO,
    end_time: endISO,
    status: statusVal,
    home_name: homeName,
    away_name: awayName,
  }

  console.log('createPayload', createPayload)
  console.log('scoresPayload', { market_id: marketIdStr, ts: Date.now(), home: hScore, away: aScore })
}

const sample: Game = {
  gameId: '0022500249',
  gameStatusText: 'Final',
  gameTimeUTC: '2025-11-19T00:00:00Z',
  homeTeam: { teamName: 'Magic', score: 121 },
  awayTeam: { teamName: 'Warriors', score: 113 },
}

run(sample)