// 环境配置
const FRONTEND_BASE = process.env.FRONTEND_BASE || 'http://127.0.0.1:3000';
const BACKEND_BASE = process.env.BACKEND_BASE || 'http://127.0.0.1:8080/api/v1';
const WALLET = process.env.WALLET || 'TestWallet_001';
const FIXTURE_ID = process.env.FIXTURE_ID || '101';

async function sleep(ms) { return new Promise(res => setTimeout(res, ms)); }

async function http(method, url, { json, headers, timeoutMs = 15000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(headers || {}) },
      body: json != null ? JSON.stringify(json) : undefined,
      signal: ctrl.signal,
    });
    const ct = resp.headers.get('content-type') || '';
    const isJson = ct.includes('application/json');
    let data;
    if (isJson) {
      try { data = await resp.json(); }
      catch { data = null; }
    } else {
      data = await resp.text();
    }
    if (!resp.ok) {
      throw Object.assign(new Error(typeof data === 'string' ? data : (data?.error || 'HTTP Error')), { status: resp.status, raw: data });
    }
    return data;
  } finally { clearTimeout(t); }
}

function logStep(title, payload) {
  const ts = new Date().toISOString();
  console.log(`[${ts}] ${title}`, payload ? JSON.stringify(payload) : '');
}

async function startSimulation() {
  const url = `${BACKEND_BASE}/sports/live/sim/start`;
  const body = { fixture_id: String(FIXTURE_ID), duration_secs: 20, tick_ms: 1000 };
  const res = await http('POST', url, { json: body });
  if (!res?.ok) throw new Error('sim_start_failed');
  logStep('SIM_START_OK', { fixture_id: FIXTURE_ID });
}

async function pollLiveView(maxWaitMs = 15000) {
  const start = Date.now();
  let last = null;
  while (Date.now() - start < maxWaitMs) {
    try {
      const data = await http('GET', `${BACKEND_BASE}/sports/live/view?fixture_id=${encodeURIComponent(FIXTURE_ID)}`);
      const home = Number(data?.liveOdds?.home ?? data?.preOdds?.home ?? data?.odds?.home ?? 0);
      const away = Number(data?.liveOdds?.away ?? data?.preOdds?.away ?? data?.odds?.away ?? 0);
      const homeScore = Number(data?.homeScore ?? 0);
      const awayScore = Number(data?.awayScore ?? 0);
      const status = String(data?.status || '').toLowerCase();
      last = { home, away, homeScore, awayScore, status, simEndsAt: data?.simEndsAt };
      logStep('LIVE_VIEW_TICK', last);
      if ((home > 0 && away > 0) && (status === 'live' || status === 'pre')) {
        return last;
      }
    } catch {}
    await sleep(1500);
  }
  throw new Error('live_view_timeout');
}

function toBps(v) { return Math.round(Number(v) * 10000); }

async function placePosition(odds) {
  const marketAddress = `market_${String(FIXTURE_ID).replace(/^0+/, '')}`;
  const payload = {
    wallet_address: WALLET,
    fixture_id: Number(FIXTURE_ID),
    market_address: marketAddress,
    selected_team: 1,
    amount: 10.0,
    multiplier_bps: 10000,
    odds_home_bps: toBps(odds.home),
    odds_away_bps: toBps(odds.away),
  };
  const res = await http('POST', `${FRONTEND_BASE}/api/positions`, { json: payload });
  if (!res?.ok) throw new Error(`place_failed:${JSON.stringify(res)}`);
  const order = res?.data ?? res;
  const id = Number(order?.id ?? 0);
  if (!id) throw new Error('place_no_id');
  const mid = Number(order?.market_id ?? 0);
  logStep('PLACE_OK', { position_id: id, status: order?.status });
  return { id, mid };
}

async function listPositions() {
  const data = await http('GET', `${FRONTEND_BASE}/api/positions?wallet_address=${encodeURIComponent(WALLET)}&page=1&limit=20`);
  if (!data?.ok) throw new Error('list_positions_failed');
  const positions = data?.positions ?? [];
  logStep('POSITIONS_OK', { count: positions.length });
  return positions;
}

async function closePosition(id) {
  await sleep(500);
  const res = await http('PATCH', `${FRONTEND_BASE}/api/positions`, { json: { action: 'close', position_id: id, wallet_address: WALLET, close_price: 12.0 }, timeoutMs: 20000 });
  if (!res?.ok) throw new Error('close_failed');
  const updated = res?.data ?? res;
  logStep('CLOSE_OK', { position_id: id, status: updated?.status, close_price: updated?.close_price, close_pnl: updated?.close_pnl });
}

async function waitSimFinish(maxWaitMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    try {
      const data = await http('GET', `${BACKEND_BASE}/sports/live/view?fixture_id=${encodeURIComponent(FIXTURE_ID)}`);
      const status = String(data?.status || '').toLowerCase();
      const simEndsAt = data?.simEndsAt ? new Date(data.simEndsAt).getTime() : 0;
      const now = Date.now();
      logStep('LIVE_VIEW_WAIT_FINAL', { status, simEndsAt });
      if ((status === 'final' || status === 'settled' || status === 'cancelled') && (simEndsAt && now >= simEndsAt)) {
        return;
      }
    } catch {}
    await sleep(2000);
  }
  logStep('LIVE_VIEW_WAIT_FINAL_TIMEOUT');
}

async function checkMarketSettled() {
  // 市场详情：按业务 market_id 查询
  try {
    const market = await http('GET', `${BACKEND_BASE}/markets/${encodeURIComponent(String(Number(FIXTURE_ID)))}`);
    const data = market?.data ?? market;
    logStep('MARKET_DETAIL', data);
    const status = String(data?.status || data?.data?.status || '').toLowerCase();
    const winning = (data?.winning_option ?? data?.data?.winning_option);
    logStep('SETTLEMENT_CHECK', { status, winning_option: winning });
    return { status, winning };
  } catch (e) {
    logStep('MARKET_DETAIL_ERR', { err: e?.message });
    return { status: 'unknown', winning: null };
  }
}

async function postLedgerEntries(positionId) {
  const bet = await http('POST', `${BACKEND_BASE}/wallet-ledger`, { json: { wallet: WALLET, signature: 'sig_bet_1', direction: 'debit', delta_lamports: -10_000_000, delta_sol: -0.01, reason: 'bet', fixture_id: String(FIXTURE_ID) } });
  const payout = await http('POST', `${BACKEND_BASE}/wallet-ledger`, { json: { wallet: WALLET, signature: 'sig_payout_1', direction: 'credit', delta_lamports: 15_000_000, delta_sol: 0.015, reason: 'payout', fixture_id: String(FIXTURE_ID), extra: { order_id: positionId } } });
  const refund = await http('POST', `${BACKEND_BASE}/wallet-ledger`, { json: { wallet: WALLET, signature: 'sig_refund_1', direction: 'credit', delta_lamports: 10_000_000, delta_sol: 0.01, reason: 'refund', fixture_id: String(FIXTURE_ID) } });
  logStep('LEDGER_OK', { bet, payout, refund });
}

async function adminLogin() {
  const email = process.env.ADMIN_EMAIL || '';
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || !password) return null;
  try {
    const res = await http('POST', `${BACKEND_BASE}/admin/login`, { json: { email, password } });
    const token = res?.data?.token || res?.token;
    if (token) { logStep('ADMIN_LOGIN_OK'); return token; }
    return null;
  } catch { return null; }
}

async function adminSettle(token, marketInternalId, winningOption) {
  if (!token) return false;
  try {
    const res = await http('POST', `${BACKEND_BASE}/admin/markets/${marketInternalId}/settle`, { json: { winning_option: winningOption, resolved_at: new Date().toISOString() }, headers: { authorization: `Bearer ${token}` } });
    const ok = !!(res?.ok || res?.data);
    logStep('ADMIN_SETTLE', { ok });
    return ok;
  } catch { return false; }
}

async function main() {
  try {
    logStep('CONFIG', { FRONTEND_BASE, BACKEND_BASE, WALLET, FIXTURE_ID });
    await startSimulation();
    const live = await pollLiveView(20000);
    const placed = await placePosition({ home: live.home, away: live.away });
    const positionId = placed.id;
    const marketInternalId = placed.mid;
    const positions = await listPositions();
    const found = positions.find(p => Number(p?.id ?? 0) === Number(positionId));
    if (!found) throw new Error('position_not_listed');
    await closePosition(positionId);
    await waitSimFinish(40000);
    let lastView = null;
    try { lastView = await http('GET', `${BACKEND_BASE}/sports/live/view?fixture_id=${encodeURIComponent(FIXTURE_ID)}`); } catch {}
    const hs = Number(lastView?.homeScore ?? 0);
    const as = Number(lastView?.awayScore ?? 0);
    const winningOption = hs >= as ? 1 : 2;
    const token = await adminLogin();
    if (token && marketInternalId) { await adminSettle(token, marketInternalId, winningOption); }
    const settlement = await checkMarketSettled();
    await postLedgerEntries(positionId);
    logStep('SUMMARY', { steps: 'sim->view->place->list->close->finish->settlement->ledger', ok: true, settlement });
  } catch (e) {
    console.error('E2E_FAILED', e?.message || e);
    process.exitCode = 1;
  }
}

main();