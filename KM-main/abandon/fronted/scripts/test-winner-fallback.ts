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
  const fid = String(arg('fixture_id') || '')
  if (!fid) { console.error('missing --fixture_id'); process.exit(1) }
  const base = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1'
  const viewUrl = `${base}/sports/live/view`
  const rawUrl = `${base}/markets/raw/by-market-id`
  const view = await axios.get(viewUrl, { params: { fixture_id: fid }, timeout: 8000 }).then(r => r.data)
  const raw = await axios.get(rawUrl, { params: { market_id: fid, latest: true, limit: 1 }, timeout: 8000 }).then(r => r.data)
  const list = Array.isArray(raw?.data) ? raw.data : (Array.isArray(raw) ? raw : [])
  const row = list[0] || {}
  const hs = Number(view?.homeScore ?? row?.home_score ?? 0)
  const as = Number(view?.awayScore ?? row?.away_score ?? 0)
  const winner = view?.winningOption || (hs > as ? 'home' : hs < as ? 'away' : 'draw')
  console.log(JSON.stringify({ fixture_id: fid, view: { winningOption: view?.winningOption ?? null, homeScore: view?.homeScore ?? null, awayScore: view?.awayScore ?? null }, raw: { home_score: row?.home_score ?? null, away_score: row?.away_score ?? null }, fallback: { winner, fromScore: { hs, as } } }))
}

main()