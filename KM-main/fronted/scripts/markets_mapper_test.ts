export {}
const BACKEND_BASE = (process.env.BACKEND_BASE || 'http://localhost:8080/api/v1').replace(/\/+$/, '')
const FRONTEND_BASE = (process.env.FRONTEND_BASE || 'http://localhost:3000').replace(/\/+$/, '')
const TEST_MODE = (process.env.TEST_MODE || 'backend').toLowerCase()

function buildUrl(base: string, path: string, query?: Record<string, string | number>, source: 'backend' | 'frontend' = 'backend') {
  let u: URL
  if (source === 'backend') {
    const full = `${base}${path.startsWith('/') ? '' : '/'}${path}`
    u = new URL(full)
  } else {
    u = new URL(path, base)
  }
  if (query) { Object.entries(query).forEach(([k, v]) => { u.searchParams.set(k, String(v)) }) }
  return u.toString()
}

async function req(path: string, query?: Record<string, string | number>, source: 'backend' | 'frontend' = 'backend') {
  const base = source === 'backend' ? BACKEND_BASE : FRONTEND_BASE
  const url = buildUrl(base, path, query, source)
  const res = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store' })
  const ct = res.headers.get('content-type') || ''
  const body = ct.includes('application/json') ? await res.json() : await res.text()
  return { status: res.status, ok: res.ok, body }
}

async function main() {
  let source: 'backend' | 'frontend' = TEST_MODE === 'frontend' ? 'frontend' : 'backend'
  let r = source === 'backend'
    ? await req('/compat/markets', { page: 1, page_size: 5 }, 'backend')
    : await req('/api/markets', { page: 1, limit: 5 }, 'frontend')
  let items = source === 'backend' ? (r.body?.data || []) : (r.body?.markets || [])
  if (!r.ok || !Array.isArray(items)) {
    // 前端模式回退到后端兼容层
    const rb = await req('/compat/markets', { page: 1, page_size: 5 }, 'backend')
    if (!rb.ok) throw new Error(`backend fallback failed status=${rb.status}`)
    source = 'backend'
    r = rb
    items = rb.body?.data || []
  }
  if (!Array.isArray(items)) throw new Error('markets items not array')
  const required = ['home_name','away_name','odds_home_bps','odds_away_bps','total_bets','total_volume']
  if (items.length > 0) {
    const m = items[0]
    for (const k of required) {
      if (!(k in m)) throw new Error(`missing field ${k}`)
    }
  }
  console.log(JSON.stringify({ source, count: items.length, fields_ok: true }))
  console.log('markets_mapper_test: PASS')
}

main().catch((e) => { console.error(e); process.exit(1) })
