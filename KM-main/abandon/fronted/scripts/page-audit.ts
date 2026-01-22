import 'dotenv/config'

type J = Record<string, any>

function baseFrontend() {
  const raw = process.env.FRONTEND_BASE || 'http://localhost:3000'
  return raw.replace(/\/$/, '')
}

function baseBackend() {
  const raw = process.env.BACKEND_BASE || process.env.NEXT_PUBLIC_API_BASE_URL || 'http://127.0.0.1:8080/api/v1'
  const trimmed = raw.replace(/\/+$/, '')
  return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`
}

function b64url(input: Buffer | string) {
  const buf = typeof input === 'string' ? Buffer.from(input) : input
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
}

function adminToken() {
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const sub = process.env.ADMIN_EMAIL || 'admin@kmarket.local'
  const now = Math.floor(Date.now() / 1000)
  const payload = b64url(JSON.stringify({ sub, iat: now, exp: now + 3600 }))
  const secret = process.env.ADMIN_JWT_SECRET || 'dev_admin_secret'
  const sign = require('crypto').createHmac('sha256', secret).update(`${header}.${payload}`).digest()
  const sig = b64url(sign)
  return `${header}.${payload}.${sig}`
}

async function reqJson(method: string, url: string, opts?: { headers?: Record<string, string>, body?: any }): Promise<{ status: number, ok: boolean, durationMs: number, data?: any, errorText?: string }>{
  const axios = (await import('axios')).default
  const started = Date.now()
  try {
    const resp = await axios.request({ method, url, headers: { 'Accept': 'application/json', ...(opts?.headers || {}) }, data: opts?.body })
    const durationMs = Date.now() - started
    return { status: resp.status, ok: resp.status >= 200 && resp.status < 300, durationMs, data: resp.data }
  } catch (e: any) {
    const durationMs = Date.now() - started
    const status = e?.response?.status ?? 0
    const data = e?.response?.data
    const text = typeof data === 'string' ? data : (data?.error || e?.message)
    return { status, ok: false, durationMs, data: typeof data === 'object' ? data : undefined, errorText: typeof text === 'string' ? text : undefined }
  }
}

async function run() {
  const FE = baseFrontend()
  const BE = baseBackend()
  const BE_ROOT = BE.replace(/\/+api\/v1$/, '')
  const wallet = process.env.WALLET_ADDRESS || 'AyWoecj5WdNCVG4HaCyjK9NS1aiaR7FokpkiTPNDgPoa'

  const report: J = { order: ['account_positions', 'sports_betting', 'markets', 'admin_orders', 'database_status', 'rates_solusd', 'wallet_balance'] }

  const r1 = await reqJson('GET', `${FE}/api/positions?wallet_address=${encodeURIComponent(wallet)}&page=1&limit=10`)
  const positions = r1.data?.positions || []
  const p0 = positions[0] || {}
  report.account_positions = { status: r1.status, ok: r1.ok, durationMs: r1.durationMs, sampleFields: { positions_length: positions.length, total: Number(r1.data?.pagination?.total || positions.length), first_confirmation_status: p0?.confirmation_status } }

  const r2 = await reqJson('GET', `${FE}/api/sports/fixtures?page=1&limit=50`)
  const items = r2.data?.data || r2.data || []
  const i0 = Array.isArray(items) ? items[0] : undefined
  report.sports_betting = { status: r2.status, ok: r2.ok, durationMs: r2.durationMs, sampleFields: { items_length: Array.isArray(items) ? items.length : 0, first_id: i0?.id, first_status: i0?.status, first_start_time: i0?.start_time } }

  const r3 = await reqJson('GET', `${BE}/compat/markets?page=1&page_size=20`)
  const mk = r3.data?.data || r3.data || []
  const mk0 = Array.isArray(mk) ? mk[0] : undefined
  report.markets = { status: r3.status, ok: r3.ok, durationMs: r3.durationMs, sampleFields: { items_length: Array.isArray(mk) ? mk.length : 0, market_address: mk0?.market_address, odds_home_bps: mk0?.odds_home_bps, odds_away_bps: mk0?.odds_away_bps } }

  const token = adminToken()
  const r4 = await reqJson('GET', `${BE}/admin/orders?page=1&limit=20`, { headers: { Authorization: `Bearer ${token}` } })
  const odItems = r4.data?.data?.items || r4.data?.items || []
  const od0 = Array.isArray(odItems) ? odItems[0] : undefined
  report.admin_orders = { status: r4.status, ok: r4.ok, durationMs: r4.durationMs, sampleFields: { items_length: Array.isArray(odItems) ? odItems.length : 0, first_status: od0?.status, first_close_price: od0?.close_price, first_close_pnl: od0?.close_pnl } }

  const r5 = await reqJson('GET', `${BE_ROOT}/health`)
  report.database_status = { status: r5.status, ok: r5.ok, durationMs: r5.durationMs, sampleFields: { database: r5.data?.data?.database || r5.data?.database, version: r5.data?.data?.version || r5.data?.version } }

  const r6 = await reqJson('GET', `${FE}/api/rates/solusd`)
  report.rates_solusd = { status: r6.status, ok: r6.ok, durationMs: r6.durationMs, errorText: r6.errorText }

  const r7 = await reqJson('GET', `${FE}/api/wallet/balance?wallet_address=${encodeURIComponent(wallet)}`)
  report.wallet_balance = { status: r7.status, ok: r7.ok, durationMs: r7.durationMs, errorText: r7.errorText }

  console.log(JSON.stringify(report, null, 2))
}

run().catch((e) => { console.error(JSON.stringify({ error: e?.message || String(e) })); process.exit(1) })