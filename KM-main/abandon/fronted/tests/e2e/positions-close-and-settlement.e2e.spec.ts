import { test, expect } from '@playwright/test'

const BACKEND_BASE = process.env.BACKEND_BASE || 'http://127.0.0.1:8080'
const FRONTEND_BASE = process.env.FRONTEND_BASE || 'http://localhost:3000'
const FIXTURE_ID = process.env.MARKET_ID || '900001'

test.describe('Positions close and settlement (E2E via frontend routes)', () => {
  test('create positions -> close via frontend route -> finish match -> verify settlement', async ({ request }) => {
    const wallet = `e2e_user_${Date.now()}`
    const amount = 10
    const bps = 20000

    // 1) Create two positions (win/lose)
    const createBody = (team: number) => ({
      wallet_address: wallet,
      fixture_id: Number(FIXTURE_ID),
      selected_team: team,
      amount,
      multiplier_bps: bps,
      odds_home_bps: team === 1 ? bps : undefined,
      odds_away_bps: team === 2 ? bps : undefined,
    })
    const r1 = await request.post(`${BACKEND_BASE}/api/v1/compat/positions`, { data: createBody(1) })
    expect(r1.ok()).toBeTruthy()
    const p1 = await r1.json()
    const r2 = await request.post(`${BACKEND_BASE}/api/v1/compat/positions`, { data: createBody(2) })
    expect(r2.ok()).toBeTruthy()
    const p2 = await r2.json()

    // 2) Query open positions
    const q1 = await request.get(`${BACKEND_BASE}/api/v1/compat/users/${encodeURIComponent(wallet)}/positions?fixture_id=${FIXTURE_ID}`)
    expect(q1.ok()).toBeTruthy()
    const q1j = await q1.json()
    const positions = (q1j?.data?.positions || q1j?.positions || []) as any[]
    const open = positions.filter(p => p.status === 1)
    expect(open.length).toBeGreaterThanOrEqual(2)

    // 3) Close one position via frontend route proxy
    const toClose = open[0]
    const closeResp = await request.post(`${FRONTEND_BASE}/api/positions/close`, {
      data: { position_id: toClose.id, wallet_address: wallet, close_price: 12 },
    })
    expect(closeResp.ok()).toBeTruthy()
    const closeJson = await closeResp.json()
    expect(closeJson?.ok ?? true).toBeTruthy()

    // 4) Finish match (simulation -> auto admin settle + batch orders)
    const finishResp = await request.post(`${BACKEND_BASE}/api/v1/sports/live/finish`, {
      data: { market_id: String(FIXTURE_ID), home: 1, away: 0 },
    })
    expect(finishResp.ok()).toBeTruthy()

    // small wait before verifying batch settlement
    await new Promise(r => setTimeout(r, 800))

    // 5) Verify all positions settled and arithmetic correct
    const q2 = await request.get(`${BACKEND_BASE}/api/v1/compat/users/${encodeURIComponent(wallet)}/positions?fixture_id=${FIXTURE_ID}`)
    expect(q2.ok()).toBeTruthy()
    const q2j = await q2.json()
    const all = (q2j?.data?.positions || q2j?.positions || []) as any[]
    expect(all.length).toBeGreaterThanOrEqual(2)
    const settled = all.filter(p => p.status !== 1)
    expect(settled.length).toBeGreaterThanOrEqual(2)

    for (const p of settled) {
      const amountN = Number(p.amount || 0)
      const cp = Number(p.close_price ?? p.closePrice ?? 0)
      const pnl = Number(p.close_pnl ?? p.closePnl ?? p.pnl ?? 0)
      expect(Boolean(p.closed_at || p.closedAt)).toBeTruthy()
      expect(Math.abs(pnl - (cp - amountN)) < 1e-6).toBeTruthy()
    }
  })
})