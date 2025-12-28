import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

function seasonString(d = new Date()): string {
  const y = d.getUTCFullYear()
  const m = d.getUTCMonth() + 1
  const start = m >= 8 ? y : y - 1
  const endShort = String((start + 1) % 100).padStart(2, '0')
  return `${start}-${endShort}`
}

function pickResultSet(data: any): { headers: string[]; rows: any[][] } | null {
  const rs = Array.isArray(data?.resultSets) ? data.resultSets : (data?.resultSet ? [data.resultSet] : [])
  for (const set of rs) {
    const headers: string[] = Array.isArray(set?.headers) ? set.headers : []
    const rows: any[][] = Array.isArray(set?.rowSet) ? set.rowSet : []
    if (headers.includes('TEAM_ID')) return { headers, rows }
  }
  return null
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url)
    const season = url.searchParams.get('season') || seasonString()
    const endpoint = `https://stats.nba.com/stats/commonallplayers?IsOnlyCurrentSeason=1&LeagueID=00&Season=${encodeURIComponent(season)}`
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
    const map = new Map<number, any>()
    for (const row of set.rows) {
      const tid = row[idx['TEAM_ID']]
      if (tid == null) continue
      const abbr = row[idx['TEAM_ABBREVIATION']] ?? ''
      const name = row[idx['TEAM_NAME']] ?? ''
      const city = row[idx['TEAM_CITY']] ?? ''
      if (!map.has(tid)) {
        map.set(tid, {
          team_id: Number(tid),
          full_name: `${String(city || '').trim()} ${String(name || '').trim()}`.trim(),
          abbreviation: String(abbr || '').trim() || null,
          city: String(city || '').trim() || null,
          conference: null,
          division: null
        })
      }
    }
    return NextResponse.json({ ok: true, items: Array.from(map.values()) })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'internal error' }, { status: 500 })
  }
}