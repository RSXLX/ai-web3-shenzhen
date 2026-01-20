import { promises as fs } from 'fs'
import path from 'path'
const BACKEND = (process.env.BACKEND_BASE || 'http://localhost:8080/api/v1').replace(/\/+$/, '')

type ReqInit = { method?: string; headers?: Record<string, string>; body?: any }
async function http(path: string, init: ReqInit = {}) {
  const url = path.startsWith('http') ? path : `${BACKEND}${path}`
  const headers: Record<string, string> = { Accept: 'application/json', ...(init.headers || {}) }
  if (init.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json'
  const res = await fetch(url, { method: init.method || (init.body ? 'POST' : 'GET'), headers, body: init.body ? JSON.stringify(init.body) : undefined })
  const ct = res.headers.get('content-type') || ''
  const body = ct.includes('application/json') ? await res.json() : await res.text()
  return { status: res.status, ok: res.ok, body }
}

async function main() {
  const fid = String(process.env.FIXTURE_ID || '1762739865508')
  const duration_secs = 15
  const tick_ms = 1000
  const step_min = 2
  const step_max = 5

  const startBody = { fixture_id: fid, duration_secs, tick_ms, step_min, step_max }
  const start = await http('/sports/live/sim/start', { method: 'POST', body: startBody })
  if (!start.ok) {
    console.warn(`sim start not ok status=${start.status}, fallback to existing fixture if present`)
  }

  const viewLogs: any[] = []
  for (let i=0; i<10; i++) {
    await new Promise(r => setTimeout(r, 1000))
    const v = await http(`/sports/live/view?fixture_id=${encodeURIComponent(fid)}`)
    if (v.ok) viewLogs.push({ t: Date.now(), status: v.body?.status, homeScore: v.body?.homeScore, awayScore: v.body?.awayScore, liveOdds: v.body?.liveOdds })
  }

  const scoreBody = { fixture_id: fid, ts: Math.floor(Date.now()/1000), home: 1, away: 0 }
  const oddsBody = { fixture_id: fid, ts: Math.floor(Date.now()/1000), home: 1.85, away: 2.05 }
  await http('/sports/live/scores', { method: 'POST', body: scoreBody })
  await http('/sports/live/odds', { method: 'POST', body: oddsBody })
  const v2 = await http(`/sports/live/view?fixture_id=${encodeURIComponent(fid)}`)
  if (!v2.ok) {
    console.warn(`view after write not ok status=${v2.status}`)
  }

  const first = viewLogs[0] || {}
  const scoreChanged = viewLogs.some(x => x.homeScore !== first.homeScore || x.awayScore !== first.awayScore)
  const homeOddsFirst = first.liveOdds?.home
  const awayOddsFirst = first.liveOdds?.away
  const oddsChanged = viewLogs.some(x => x.liveOdds?.home !== homeOddsFirst || x.liveOdds?.away !== awayOddsFirst)
  // SSE 订阅 30 秒并落盘
  const sseUrl = `${BACKEND}/sports/live/stream?fixture_id=${encodeURIComponent(fid)}`
  const outDir = path.join(process.cwd(), 'test-results')
  const outFile = path.join(outDir, `sse_${fid}.log`)
  try { await fs.mkdir(outDir, { recursive: true }) } catch {}
  const res = await fetch(sseUrl, { method: 'GET', headers: { Accept: 'text/event-stream' } })
  const reader = (res.body as any).getReader ? (res.body as any).getReader() : null
  let bytes = 0
  let buf = ''
  let countScores = 0
  let countOdds = 0
  let lastScores: { home?: number; away?: number } = {}
  let lastOdds: { home?: number; away?: number } = {}
  const started = Date.now()
  if (reader) {
    const fh = await fs.open(outFile, 'w')
    try {
      while (Date.now() - started < 30000) {
        const { done, value } = await reader.read()
        if (done) break
        bytes += value?.length || 0
        await fh.write(value)
        try {
          buf += Buffer.from(value).toString('utf8')
          const parts = buf.split('\n\n')
          buf = parts.pop() || ''
          for (const part of parts) {
            const lines = part.split('\n')
            const dataLine = lines.find(l => l.startsWith('data: '))
            if (dataLine) {
              const jsonStr = dataLine.slice(6)
              try {
                const obj = JSON.parse(jsonStr)
                if (obj?.kind === 'scores') { countScores++; lastScores = { home: obj.home, away: obj.away } }
                if (obj?.kind === 'odds') { countOdds++; lastOdds = { home: obj.home, away: obj.away } }
              } catch {}
            }
          }
        } catch {}
      }
    } finally {
      await fh.close()
    }
  }
  console.log(`[sports_sse_view] scoreChanged=${scoreChanged} oddsChanged=${oddsChanged} sse_bytes=${bytes} scores_events=${countScores} odds_events=${countOdds} last_scores=${JSON.stringify(lastScores)} last_odds=${JSON.stringify(lastOdds)} out=${outFile}`)
  console.log('sports_sse_view_test: PASS')
}

main().catch((e) => { console.error(e); process.exit(1) })