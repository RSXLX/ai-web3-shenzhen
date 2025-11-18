export {}
import 'dotenv/config'

type Json = Record<string, any>

const FRONTEND_BASE = process.env.TEST_FRONTEND_BASE || 'http://localhost:3000'
const BACKEND_BASE = (process.env.TEST_BACKEND_BASE || process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1').replace(/\/+$/, '')

function buildUrl(path: string, query?: Record<string, string | number | boolean | undefined | null>): string {
  const u = new URL(path, FRONTEND_BASE)
  if (query) {
    Object.entries(query).forEach(([k, v]) => { if (v !== undefined && v !== null) u.searchParams.set(k, String(v)) })
  }
  return u.toString()
}

async function postJson(path: string, body: any, headers?: Record<string, string>) {
  const resp = await fetch(buildUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', ...(headers || {}) },
    body: JSON.stringify(body),
  })
  const ct = resp.headers.get('Content-Type') || ''
  const raw = ct.includes('application/json') ? await resp.json() : await resp.text()
  return { status: resp.status, ok: resp.ok, raw }
}

async function getJson(path: string, query?: Record<string, any>) {
  const resp = await fetch(buildUrl(path, query), { method: 'GET', headers: { 'Accept': 'application/json' }, cache: 'no-store' })
  const ct = resp.headers.get('Content-Type') || ''
  const raw = ct.includes('application/json') ? await resp.json() : await resp.text()
  return { status: resp.status, ok: resp.ok, raw }
}

async function createPositionBackend(payload: Json) {
  const url = BACKEND_BASE.endsWith('/api/v1') ? `${BACKEND_BASE}/compat/positions` : `${BACKEND_BASE}/api/v1/compat/positions`
  const resp = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify(payload) })
  const ct = resp.headers.get('Content-Type') || ''
  const raw = ct.includes('application/json') ? await resp.json() : await resp.text()
  return { status: resp.status, ok: resp.ok, raw }
}

async function createIntent(amount: number, currency: string, network: string) {
  const url = BACKEND_BASE.endsWith('/api/v1') ? `${BACKEND_BASE}/payments/x402/intents` : `${BACKEND_BASE}/api/v1/payments/x402/intents`
  const resp = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify({ amount, currency, network }) })
  const ct = resp.headers.get('Content-Type') || ''
  const raw = ct.includes('application/json') ? await resp.json() : await resp.text()
  const status = resp.status
  const ok = resp.ok
  if (!ok) throw new Error(`intent failed: ${status} ${typeof raw === 'string' ? raw : raw?.error || ''}`)
  const intent_id = (raw?.intent_id as string) || (raw?.data?.intent_id as string) || ''
  const pay_url = (raw?.pay_url as string) || (raw?.data?.pay_url as string) || ''
  if (!intent_id) throw new Error('missing intent_id')
  return { intent_id, pay_url }
}

async function pollIntent(intent_id: string) {
  const started = Date.now()
  while (Date.now() - started < 60000) {
    await new Promise((r) => setTimeout(r, 2000))
    const url = BACKEND_BASE.endsWith('/api/v1') ? `${BACKEND_BASE}/payments/x402/status?intent_id=${encodeURIComponent(intent_id)}` : `${BACKEND_BASE}/api/v1/payments/x402/status?intent_id=${encodeURIComponent(intent_id)}`
    const resp = await fetch(url, { method: 'GET', headers: { 'Accept': 'application/json' }, cache: 'no-store' })
    const ct = resp.headers.get('Content-Type') || ''
    const raw = ct.includes('application/json') ? await resp.json() : await resp.text()
    if (!resp.ok) throw new Error(`status failed: ${typeof raw === 'string' ? raw : raw?.error || ''}`)
    const status = (raw?.status as string) || (raw?.data?.status as string) || 'pending'
    if (status === 'succeeded') return raw
    if (status === 'failed') throw new Error('支付失败')
  }
  throw new Error('支付状态轮询超时')
}

async function retryCreatePositionBackend(intent_id: string, payload: Json) {
  const url = BACKEND_BASE.endsWith('/api/v1') ? `${BACKEND_BASE}/compat/positions` : `${BACKEND_BASE}/api/v1/compat/positions`
  const resp = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-PAYMENT': intent_id }, body: JSON.stringify(payload) })
  const ct = resp.headers.get('Content-Type') || ''
  const raw = ct.includes('application/json') ? await resp.json() : await resp.text()
  return { status: resp.status, ok: resp.ok, raw }
}

async function verifyPositionsBackend(wallet_address: string) {
  const base = BACKEND_BASE.endsWith('/api/v1') ? BACKEND_BASE : `${BACKEND_BASE}/api/v1`
  const url = `${base}/compat/users/${encodeURIComponent(wallet_address)}/positions?page=1&limit=10`
  const resp = await fetch(url, { method: 'GET', headers: { 'Accept': 'application/json' }, cache: 'no-store' })
  const ct = resp.headers.get('Content-Type') || ''
  const raw = ct.includes('application/json') ? await resp.json() : await resp.text()
  if (!resp.ok) throw new Error(`verify failed: ${typeof raw === 'string' ? raw : raw?.error || ''}`)
  return raw
}

async function run() {
  const wallet = `test_wallet_${Date.now()}`
  const payload = {
    wallet_address: wallet,
    market_address: 'market_1001',
    selected_team: 1,
    amount: 1.23,
    multiplier_bps: 10000,
    gateway: 'x402',
    network: 'solana-devnet',
  }
  const first = await createPositionBackend(payload)
  const result: Json = { step: 'create', status: first.status, ok: first.ok, raw: first.raw }
  if (first.status === 402) {
    const amount = typeof first.raw === 'object' ? Number(first.raw?.amount) || payload.amount : payload.amount
    const currency = typeof first.raw === 'object' ? (first.raw?.currency as string) || 'USDC' : 'USDC'
    const network = typeof first.raw === 'object' ? (first.raw?.network as string) || payload.network : payload.network
    const intent = await createIntent(amount, currency, network)
    const status = await pollIntent(intent.intent_id)
    const retry = await retryCreatePositionBackend(intent.intent_id, payload)
    result.intent_id = intent.intent_id
    result.pay_url = intent.pay_url
    result.intent_status = status
    result.retry = { status: retry.status, ok: retry.ok, raw: retry.raw }
  }
  const verify = await verifyPositionsBackend(wallet)
  const output = { result, verify }
  console.log(JSON.stringify(output, null, 2))
}

run().catch((e) => {
  const err = { error: e?.message || String(e) }
  console.error(JSON.stringify(err))
  process.exit(1)
})
