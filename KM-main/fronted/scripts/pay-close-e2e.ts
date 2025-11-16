import 'dotenv/config'

type J = Record<string, any>

const BACKEND = (process.env.TEST_BACKEND_BASE || process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1').replace(/\/+$/, '')

function base(path: string) { return BACKEND.endsWith('/api/v1') ? `${BACKEND}${path}` : `${BACKEND}/api/v1${path}` }

async function post(path: string, body: any, headers?: Record<string, string>) {
  const resp = await fetch(base(path), { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', ...(headers || {}) }, body: JSON.stringify(body) })
  const ct = resp.headers.get('Content-Type') || ''
  const raw = ct.includes('application/json') ? await resp.json() : await resp.text()
  return { status: resp.status, ok: resp.ok, raw }
}

async function get(path: string, headers?: Record<string, string>) {
  const resp = await fetch(base(path), { method: 'GET', headers: { 'Accept': 'application/json', ...(headers || {}) }, cache: 'no-store' })
  const ct = resp.headers.get('Content-Type') || ''
  const raw = ct.includes('application/json') ? await resp.json() : await resp.text()
  return { status: resp.status, ok: resp.ok, raw }
}

async function createPosition(payload: J, headers?: Record<string, string>) { return post('/compat/positions', payload, headers) }
async function positions(wallet: string) { const r = await get(`/compat/users/${encodeURIComponent(wallet)}/positions?page=1&limit=10`); return r.raw?.data?.positions || r.raw?.positions || [] }
async function createIntent(amount: number, currency: string, network: string) { const r = await post('/payments/x402/intents', { amount, currency, network }); const id = r.raw?.intent_id || r.raw?.data?.intent_id; return { r, intent_id: id } }
async function pollIntent(intent_id: string) {
  const started = Date.now()
  while (Date.now() - started < 60000) {
    await new Promise(r => setTimeout(r, 2000))
    const r = await get(`/payments/x402/status?intent_id=${encodeURIComponent(intent_id)}`)
    const st = r.raw?.status || r.raw?.data?.status || 'pending'
    if (st === 'succeeded') return r
    if (st === 'failed') throw new Error('支付失败')
  }
  throw new Error('支付状态轮询超时')
}
async function storeLedger(wallet: string, signature: string) { return post('/wallet-ledger', { wallet, signature, direction: 'debit', delta_lamports: 0, delta_sol: 0.0 }) }
async function closePosition(id: number, wallet?: string, price?: number) { return post('/compat/positions/close', { position_id: id, wallet_address: wallet, close_price: price }) }

function out(obj: any) { console.log(JSON.stringify(obj, null, 2)) }

function b64url(input: Buffer | string) { const buf = typeof input === 'string' ? Buffer.from(input) : input; return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_') }
async function adminLogin() {
  const email = process.env.ADMIN_EMAIL || 'admin@kmarket.local'
  const password = process.env.ADMIN_PASSWORD || 'admin123'
  const r = await post('/admin/login', { email, password })
  const token = r.raw?.data?.token || r.raw?.token
  if (token) return token
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const now = Math.floor(Date.now() / 1000)
  const payload = b64url(JSON.stringify({ sub: email, iat: now, exp: now + 1800 }))
  const secret = process.env.ADMIN_JWT_SECRET || 'dev_admin_secret'
  const sign = require('crypto').createHmac('sha256', secret).update(`${header}.${payload}`).digest()
  const sig = b64url(sign)
  return `${header}.${payload}.${sig}`
}
async function adminOrderDetail(id: number) { const token = await adminLogin(); const r = await get(`/admin/orders/${id}`, { Authorization: `Bearer ${token}` }); return r.ok ? (r.raw?.data || r.raw) : null }
async function adminSettleMarket(marketPk: number, winning: number) { const token = await adminLogin(); return post(`/admin/markets/${marketPk}/settle`, { winning_option: winning }, { Authorization: `Bearer ${token}` }) }
async function adminSettleOrder(id: number) { const token = await adminLogin(); return post(`/admin/orders/${id}/settle`, {}, { Authorization: `Bearer ${token}` }) }

async function useCasePaymentThenClose() {
  const wallet = `test_wallet_${Date.now()}`
  let market_address = 'market_6001'
  try {
    const ml = await get('/markets')
    const arr = Array.isArray(ml.raw?.data) ? ml.raw?.data : Array.isArray(ml.raw) ? ml.raw : []
    const m = arr.find((x: any) => (x?.status || '').toLowerCase().includes('active') || (x?.status || '').toLowerCase().includes('open')) || arr[0]
    if (m?.market_id || m?.id) {
      const mid = Number(m.market_id || m.id)
      if (Number.isFinite(mid)) market_address = `market_${mid}`
    }
  } catch {}
  const payload = { wallet_address: wallet, market_address, selected_team: 1, amount: 1.25, multiplier_bps: 10000, gateway: 'x402', network: 'solana-devnet' }
  const step: J[] = []
  const first = await createPosition(payload)
  step.push({ name: 'createPosition', status: first.status, ok: first.ok, raw: first.raw })
  if (first.status !== 402) throw new Error('预期返回 402 挑战体')
  const amount = typeof first.raw === 'object' ? Number(first.raw?.amount) || payload.amount : payload.amount
  const currency = typeof first.raw === 'object' ? (first.raw?.currency || 'USDC') : 'USDC'
  const network = typeof first.raw === 'object' ? (first.raw?.network || payload.network) : payload.network
  const { r: ir, intent_id } = await createIntent(amount, currency, network)
  step.push({ name: 'createIntent', status: ir.status, ok: ir.ok, intent_id, raw: ir.raw })
  const sr = await pollIntent(intent_id)
  step.push({ name: 'pollIntent', status: sr.status, ok: sr.ok, raw: sr.raw })
  const retry = await createPosition(payload, { 'X-PAYMENT': intent_id })
  step.push({ name: 'retryCreate', status: retry.status, ok: retry.ok, raw: retry.raw })
  if (!retry.ok) throw new Error('支付成功后重试下单失败')
  const order = retry.raw?.data || retry.raw
  const list = await positions(wallet)
  step.push({ name: 'positions', count: list.length })
  const one = list.find((p: any) => p.id === order.id)
  if (!one) throw new Error('持仓列表未找到订单')
  const closed = await closePosition(order.id, wallet, order.amount ? Number(order.amount) : 1.25)
  step.push({ name: 'closePosition', status: closed.status, ok: closed.ok, raw: closed.raw })
  out({ useCase: 'payment_then_close', wallet, intent_id, order_id: order.id, steps: step })
}

async function useCaseSignatureBypassThenClose() {
  const wallet = `test_wallet_${Date.now()}`
  const sig = `sig_${Date.now()}`
  const payload = { wallet_address: wallet, market_address: 'market_6002', selected_team: 2, amount: 2.34, multiplier_bps: 10000, transaction_signature: sig }
  const step: J[] = []
  const r = await createPosition(payload)
  step.push({ name: 'createPosition(sig)', status: r.status, ok: r.ok, raw: r.raw })
  if (!r.ok) throw new Error('签名绕过 402 的下单失败')
  const order = r.raw?.data || r.raw
  const led = await storeLedger(wallet, sig)
  step.push({ name: 'storeLedger', status: led.status, ok: led.ok, raw: led.raw })
  const list = await positions(wallet)
  step.push({ name: 'positions', count: list.length })
  const one = list.find((p: any) => p.id === order.id)
  if (!one) throw new Error('持仓列表未找到订单')
  const closed = await closePosition(order.id, wallet, order.amount ? Number(order.amount) : 2.34)
  step.push({ name: 'closePosition', status: closed.status, ok: closed.ok, raw: closed.raw })
  out({ useCase: 'signature_bypass_then_close', wallet, signature: sig, order_id: order.id, steps: step })
}

async function run() {
  try { await useCasePaymentThenClose() } catch (e: any) { out({ useCase: 'payment_then_close', error: e?.message || String(e) }) }
  try { await useCaseSignatureBypassThenClose() } catch (e: any) { out({ useCase: 'signature_bypass_then_close', error: e?.message || String(e) }) }
  try {
    const wallet = `test_wallet_${Date.now()}`
    const r = await createPosition({ wallet_address: wallet, market_address: 'market_6003', selected_team: 1, amount: 3.21, multiplier_bps: 15000 })
    if (!r.ok) throw new Error('创建订单失败')
    const order = r.raw?.data || r.raw
    const od = await adminOrderDetail(order.id)
    if (!od) throw new Error('管理员订单详情不可用')
    const marketPk = od.market_id
    const winning = od.option === 0 ? 0 : 1
    const sm = await adminSettleMarket(marketPk, winning)
    const so = await adminSettleOrder(order.id)
    const d2 = await adminOrderDetail(order.id)
    out({ useCase: 'admin_settle', order_id: order.id, market_id: marketPk, steps: [{ name: 'settleMarket', status: sm.status, ok: sm.ok }, { name: 'settleOrder', status: so.status, ok: so.ok }], final: d2 })
  } catch (e: any) { out({ useCase: 'admin_settle', error: e?.message || String(e) }) }
}

run()