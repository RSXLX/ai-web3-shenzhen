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
  const bucket = String(arg('bucket', '1s'))
  const limit = Number(arg('limit', '500'))
  const base = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1'
  const url = `${base}/sports/history/odds`
  const data = await axios.get(url, { params: { fixture_id: fid, bucket, limit }, timeout: 8000 }).then(r => r.data)
  const items = Array.isArray(data?.series) ? data.series : (Array.isArray(data?.items) ? data.items : [])
  const n = items.length
  if (!n) { console.log(JSON.stringify({ fixture_id: fid, points: 0 })); process.exit(2) }
  let mono = true
  let last = 0
  for (const it of items) {
    const ts = new Date(it.ts).getTime()
    if (ts < last) { mono = false; break }
    last = ts
  }
  const first = items[0]
  const lastItem = items[n - 1]
  console.log(JSON.stringify({ fixture_id: fid, points: n, monotonic: mono, first: { ts: first.ts, home: Number(first.home||0), away: Number(first.away||0) }, last: { ts: lastItem.ts, home: Number(lastItem.home||0), away: Number(lastItem.away||0) } }))
}

main()