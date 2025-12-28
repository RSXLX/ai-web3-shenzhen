import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

function seasonString(d = new Date()): string {
  const y = d.getUTCFullYear()
  const m = d.getUTCMonth() + 1
  const start = m >= 8 ? y : y - 1
  const endShort = String((start + 1) % 100).padStart(2, '0')
  return `${start}-${endShort}`
}

function toBool(v: any): boolean {
  const s = String(v ?? '').toLowerCase()
  return s === '1' || s === 'true' || s === 't' || s === 'yes'
}

function normalizeName(full: string): { first: string | null; last: string | null; full: string } {
  const v = String(full || '').trim()
  if (!v) return { first: null, last: null, full: '' }
  if (v.includes(',')) {
    const [last, first] = v.split(',').map(s => s.trim())
    return { first: first || null, last: last || null, full: `${first || ''} ${last || ''}`.trim() }
  }
  const parts = v.split(' ').filter(Boolean)
  const first = parts.slice(0, -1).join(' ') || null
  const last = parts.slice(-1).join('') || null
  return { first, last, full: v }
}

function pickResultSet(data: any): { headers: string[]; rows: any[][] } | null {
  const rs = Array.isArray(data?.resultSets) ? data.resultSets : (data?.resultSet ? [data.resultSet] : [])
  for (const set of rs) {
    const name = String(set?.name || set?.resource || '')
    const headers: string[] = Array.isArray(set?.headers) ? set.headers : []
    const rows: any[][] = Array.isArray(set?.rowSet) ? set.rowSet : []
    if (headers.includes('PERSON_ID')) return { headers, rows }
    if (/CommonAllPlayers/i.test(name)) return { headers, rows }
  }
  return null
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url)
    const season = url.searchParams.get('season') || seasonString()
    const onlyCurrent = url.searchParams.get('current') ?? '1'
    const endpoint = `https://stats.nba.com/stats/commonallplayers?IsOnlyCurrentSeason=${encodeURIComponent(onlyCurrent)}&LeagueID=00&Season=${encodeURIComponent(season)}`
    const r = await fetch(endpoint, {
      headers: {
        'accept': 'application/json, text/plain, */*',
        'x-nba-stats-origin': 'stats',
        'x-nba-stats-token': 'true',
        'referer': 'https://www.nba.com/',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'accept-encoding': 'gzip, deflate, br'
      },
      cache: 'no-store'
    })
    if (!r.ok) return NextResponse.json({ ok: false, error: `stats.nba.com ${r.status}` }, { status: r.status })
    const raw = await r.json()
    const set = pickResultSet(raw)
    if (!set) return NextResponse.json({ ok: true, items: [] })
    const idx: Record<string, number> = {}
    set.headers.forEach((h, i) => { idx[h] = i })
    const items = set.rows.map(row => {
      const personId = row[idx['PERSON_ID']]
      const displayFl = row[idx['DISPLAY_FIRST_LAST']] ?? ''
      const displayLc = row[idx['DISPLAY_LAST_COMMA_FIRST']] ?? ''
      const rosterStatus = row[idx['ROSTERSTATUS']]
      const teamId = row[idx['TEAM_ID']]
      const teamAbbr = row[idx['TEAM_ABBREVIATION']] ?? ''
      const teamName = row[idx['TEAM_NAME']] ?? ''
      const teamCity = row[idx['TEAM_CITY']] ?? ''
      const name = displayFl || String(displayLc).replace(/,.*/, '')
      const nm = normalizeName(name)
      return {
        player_id: Number(personId),
        full_name: nm.full,
        first_name: nm.first,
        last_name: nm.last,
        team_id: teamId != null ? Number(teamId) : null,
        position: null,
        birthdate: null,
        height: null,
        weight: null,
        active: toBool(rosterStatus),
        meta: { team_abbreviation: teamAbbr, team_name: teamName, team_city: teamCity, season }
      }
    })
    return NextResponse.json({ ok: true, items })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'internal error' }, { status: 500 })
  }
}