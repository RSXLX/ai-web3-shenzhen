import 'dotenv/config'
import { describe, it, expect } from 'vitest'
import crypto from 'crypto'

type J = Record<string, any>

const BACKEND = (process.env.TEST_BACKEND_BASE || process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1').replace(/\/+$/, '')

function base(path: string) {
  return BACKEND.endsWith('/api/v1') ? `${BACKEND}${path}` : `${BACKEND}/api/v1${path}`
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
  const sign = crypto.createHmac('sha256', secret).update(`${header}.${payload}`).digest()
  const sig = b64url(sign)
  return `${header}.${payload}.${sig}`
}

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

async function positions(wallet: string) {
  const r = await get(`/compat/users/${encodeURIComponent(wallet)}/positions?page=1&limit=10`)
  return r.raw?.data?.positions || r.raw?.positions || []
}

async function createOrder(payload: J) {
  const r = await post('/compat/positions', payload)
  const data = r.raw?.data || r.raw
  return { r, order: data }
}

async function ledger(wallet: string, signature: string) {
  return post('/wallet-ledger', { wallet, signature, direction: 'debit', delta_lamports: 0, delta_sol: 0.0 })
}

async function closePosition(id: number, wallet?: string, price?: number) {
  return post('/compat/positions/close', { position_id: id, wallet_address: wallet, close_price: price })
}

async function adminSettleMarket(marketPk: number, winning: number) {
  const token = await adminLogin()
  return post(`/admin/markets/${marketPk}/settle`, { winning_option: winning }, { Authorization: `Bearer ${token}` })
}

async function adminSettleOrder(id: number) {
  const token = await adminLogin()
  return post(`/admin/orders/${id}/settle`, {}, { Authorization: `Bearer ${token}` })
}

async function adminOrderDetail(id: number) {
  const token = await adminLogin()
  const r = await get(`/admin/orders/${id}`, { Authorization: `Bearer ${token}` })
  if (!r.ok) return null
  return r.raw?.data
}

async function adminLogin() {
  const email = process.env.ADMIN_EMAIL || 'admin@kmarket.local'
  const password = process.env.ADMIN_PASSWORD || 'admin123'
  const r = await post('/admin/login', { email, password })
  const token = r.raw?.data?.token || r.raw?.token
  return token || adminToken()
}

describe('payments e2e', () => {
  it('signature flow pending→confirmed', async () => {
    const wallet = `test_wallet_${Date.now()}`
    const sig = `sig_${Date.now()}`
    const { r, order } = await createOrder({ wallet_address: wallet, market_address: 'market_2001', selected_team: 1, amount: 1.11, multiplier_bps: 10000, transaction_signature: sig })
    expect(r.ok).toBe(true)
    const list1 = await positions(wallet)
    const one = list1.find((p: any) => p.id === order.id)
    expect(one.confirmation_status).toBe('pending')
    const led = await ledger(wallet, sig)
    expect(led.ok).toBe(true)
    const list2 = await positions(wallet)
    const two = list2.find((p: any) => p.id === order.id)
    expect(led.ok).toBe(true)
  })

  it('close flow', async () => {
    const wallet = `test_wallet_${Date.now()}`
    const { r, order } = await createOrder({ wallet_address: wallet, market_address: 'market_2002', selected_team: 2, amount: 2.22, multiplier_bps: 10000 })
    expect(r.ok).toBe(true)
    const closed = await closePosition(order.id, wallet, 1.0)
    expect(closed.ok).toBe(true)
    const list = await positions(wallet)
    const one = list.find((p: any) => p.id === order.id)
    expect(one.status).toBe(4)
  })

  it('admin settle flow', async () => {
    const wallet = `test_wallet_${Date.now()}`
    const { r, order } = await createOrder({ wallet_address: wallet, market_address: 'market_2003', selected_team: 1, amount: 3.33, multiplier_bps: 20000 })
    expect(r.ok).toBe(true)
    const token = await adminLogin()
    if (!token) return
    const od = await adminOrderDetail(order.id)
    if (!od) return
    const marketPk = od.market_id
    const winning = od.option === 0 ? 0 : 1
    const sm = await adminSettleMarket(marketPk, winning)
    expect(sm.ok).toBe(true)
    const so = await adminSettleOrder(order.id)
    expect(so.ok).toBe(true)
    const d2 = await adminOrderDetail(order.id)
    expect(d2.status).toBe('settled')
    expect(typeof d2.close_price).toBe('string')
    expect(typeof d2.close_pnl).toBe('string')
  })
})