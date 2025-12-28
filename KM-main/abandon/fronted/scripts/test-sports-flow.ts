import axios from 'axios'

function arg(name: string, def?: string) {
  const a = process.argv
  const i = a.indexOf(`--${name}`)
  if (i >= 0 && a[i + 1] && !a[i + 1].startsWith('--')) return a[i + 1]
  const kv = a.find(s => s.startsWith(`--${name}=`))
  if (kv) return kv.split('=')[1]
  return def
}

async function main() {
  const marketId = String(arg('market_id') || '')
  if (!marketId) { console.error('missing --market_id'); process.exit(1) }
  const poll = Number(arg('poll', '1000'))
  const maxSec = Number(arg('max', '180'))
  const base = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1'
  const waiting = new Set(['waiting','scheduled','pre','pending','not_started','upcoming','paused'])
  const finals = new Set(['final','finished','ended','complete','settled','closed'])
  const start = Date.now()

  const rawUrl = `${base}/markets/raw/by-market-id`
  const histUrl = `${base}/sports/history/odds`

  const first = await axios.get(rawUrl, { params: { market_id: marketId, latest: true, limit: 1 }, timeout: 8000 }).then(r => r.data)
  const list = Array.isArray(first?.data) ? first.data : (Array.isArray(first) ? first : [])
  if (!list.length) { console.error('market_not_found'); process.exit(2) }
  const row = list[0] || {}
  const st0 = String(row?.status || '').toLowerCase()
  const status0 = st0 === 'active' ? 'live' : st0
  if (waiting.has(status0)) {
    console.log(JSON.stringify({ stage: 'waiting', status: status0 }))
    process.exit(0)
  }
  if (finals.has(status0)) {
    console.log(JSON.stringify({ stage: 'final', status: status0 }))
    process.exit(0)
  }

  if (status0 === 'live') {
    const hist = await axios.get(histUrl, { params: { fixture_id: marketId, bucket: '1s', limit: 500 }, timeout: 8000 }).then(r => r.data)
    const items = Array.isArray(hist?.series) ? hist.series : (Array.isArray(hist?.items) ? hist.items : [])
    console.log(JSON.stringify({ stage: 'history', points: items.length }))
  }

  let ticks = 0
  while (true) {
    if (Date.now() - start > maxSec * 1000) { console.log(JSON.stringify({ stage: 'timeout', ticks })); process.exit(0) }
    const cur = await axios.get(rawUrl, { params: { market_id: marketId, latest: true, limit: 1 }, timeout: 8000 }).then(r => r.data)
    const arr = Array.isArray(cur?.data) ? cur.data : (Array.isArray(cur) ? cur : [])
    if (!arr.length) { await new Promise(r => setTimeout(r, poll)); continue }
    const r0 = arr[0] || {}
    const st = String(r0?.status || '').toLowerCase()
    const status = st === 'active' ? 'live' : st
    if (finals.has(status)) { console.log(JSON.stringify({ stage: 'final', status })); process.exit(0) }
    ticks += 1
    console.log(JSON.stringify({ stage: 'tick', t: ticks, status, odds: { home: Number((r0.live_odds_home_bps || r0.odds_home_bps) || 0) / 10000, away: Number((r0.live_odds_away_bps || r0.odds_away_bps) || 0) / 10000 } }))
    await new Promise(r => setTimeout(r, poll))
  }
}

main()