import { NextRequest, NextResponse } from 'next/server'
import { promises as fs } from 'fs'
import path from 'path'

export const dynamic = 'force-dynamic'

function dbPath() {
  return path.join(process.cwd(), 'lib', 'database', 'sports_live.json')
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const fixture_id = String(body?.fixture_id || '')
    const ts = Number(body?.ts || Date.now())
    const odds_home = Number(body?.odds_home)
    const odds_away = Number(body?.odds_away)
    const score_home = Number(body?.score_home ?? 0)
    const score_away = Number(body?.score_away ?? 0)
    if (!fixture_id || !Number.isFinite(odds_home) || !Number.isFinite(odds_away)) {
      return NextResponse.json({ ok: false, error: 'invalid_payload' }, { status: 400 })
    }
    const file = dbPath()
    let json: any = {}
    try {
      const raw = await fs.readFile(file, 'utf8')
      json = JSON.parse(raw || '{}')
    } catch {}
    const prev = json[fixture_id] || { updates: [] }
    const next = { ...json, [fixture_id]: { score_home, score_away, last_ts: ts, last_odds_home: odds_home, last_odds_away: odds_away, updates: [...prev.updates.slice(-999), { ts, odds_home, odds_away, score_home, score_away }] } }
    await fs.writeFile(file, JSON.stringify(next, null, 2), 'utf8')
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'internal_error' }, { status: 500 })
  }
}
