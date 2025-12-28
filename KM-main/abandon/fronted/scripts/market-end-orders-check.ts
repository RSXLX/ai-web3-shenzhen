export {};

/*
 End-to-end script: create two positions (win/lose), resolve market, verify orders settled
 Usage: npx tsx scripts/market-end-orders-check.ts
 Env:
 - BACKEND_BASE (default http://localhost:8080)
 - WALLET_ADDRESS (default user_test_end)
 - MARKET_ID (default 900001)
 - WIN_RESULT (default 1)
 - AMOUNT (default 10)
 - ODDS_BPS (default 20000)
*/

const BACKEND_BASE = process.env.BACKEND_BASE || 'http://localhost:8080';
const API = (p: string) => `${BACKEND_BASE}/api/v1${p}`;
const WALLET_ADDRESS = process.env.WALLET_ADDRESS || 'user_test_end';
const MARKET_ID = Number(process.env.MARKET_ID || '900001');
const WIN_RESULT = Number(process.env.WIN_RESULT || '1');
const AMOUNT = Number(process.env.AMOUNT || '10');
const ODDS_BPS = Number(process.env.ODDS_BPS || '20000');

type Json = any;

async function post(url: string, body: any): Promise<Response> {
  return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
}
async function get(url: string): Promise<Response> { return fetch(url, { method: 'GET' }); }
function logStep(title: string) { console.log(`\n=== ${title} ===`); }

async function main() {
  try {
    logStep('Prepare market and accounts');
    console.log(`Backend: ${BACKEND_BASE}`);
    console.log(`Wallet: ${WALLET_ADDRESS}`);
    console.log(`Fixture/Market ID: ${MARKET_ID}, WinResult: ${WIN_RESULT}`);

    // Create winning position
    logStep('Create winning position');
    {
      const body = { wallet_address: WALLET_ADDRESS, fixture_id: MARKET_ID, selected_team: WIN_RESULT, amount: AMOUNT, multiplier_bps: ODDS_BPS, odds_home_bps: WIN_RESULT === 1 ? ODDS_BPS : undefined, odds_away_bps: WIN_RESULT === 2 ? ODDS_BPS : undefined };
      const resp = await post(API('/compat/positions'), body);
      const json: Json = await resp.json();
      if (!resp.ok) throw new Error(`create win position failed: ${json?.error || resp.status}`);
      console.log('Win position created:', json?.data || json);
    }

    // Create losing position
    logStep('Create losing position');
    {
      const loseTeam = WIN_RESULT === 1 ? 2 : 1;
      const body = { wallet_address: WALLET_ADDRESS, fixture_id: MARKET_ID, selected_team: loseTeam, amount: AMOUNT, multiplier_bps: ODDS_BPS, odds_home_bps: loseTeam === 1 ? ODDS_BPS : undefined, odds_away_bps: loseTeam === 2 ? ODDS_BPS : undefined };
      const resp = await post(API('/compat/positions'), body);
      const json: Json = await resp.json();
      if (!resp.ok) throw new Error(`create lose position failed: ${json?.error || resp.status}`);
      console.log('Lose position created:', json?.data || json);
    }

    // Query positions then filter open locally
    logStep('Query positions (filter open locally)');
    let positions: any[] = [];
    {
      const resp = await get(API(`/compat/users/${encodeURIComponent(WALLET_ADDRESS)}/positions?fixture_id=${MARKET_ID}`));
      const txt = await resp.text(); let json: Json; try { json = JSON.parse(txt); } catch { throw new Error(`query positions failed: ${txt}`); }
      if (!resp.ok) throw new Error(`query positions failed: ${json?.error || resp.status}`);
      const all = json?.data?.positions || json?.positions || []; positions = all.filter((p: any) => p.status === 1);
      console.log('Open positions count:', positions.length);
      if (positions.length < 2) console.warn('Warning: expected 2 open positions');
    }

    // Resolve market via compat endpoint
    logStep('Resolve market');
    {
      const resultOption = WIN_RESULT === 1 ? 0 : 1; // backend compares winning_option to order.option (0/1)
      const resp = await post(API('/compat/markets/resolve'), { fixture_id: MARKET_ID, result: resultOption });
      const txt = await resp.text(); let json: Json; try { json = JSON.parse(txt); } catch { throw new Error(`resolve market failed: ${txt}`); }
      if (!resp.ok) throw new Error(`resolve market failed: ${txt}`);
      console.log('Market resolved:', json?.data || json);
    }

    // Wait and re-query positions (closed/settled)
    logStep('Wait for batch settlement'); await new Promise(r => setTimeout(r, 800));

    logStep('Query positions after settle'); let allPositions: any[] = [];
    {
      const resp = await get(API(`/compat/users/${encodeURIComponent(WALLET_ADDRESS)}/positions?fixture_id=${MARKET_ID}`));
      const txt = await resp.text(); let json: Json; try { json = JSON.parse(txt); } catch { throw new Error(`query positions failed: ${txt}`); }
      if (!resp.ok) throw new Error(`query positions failed: ${json?.error || resp.status}`);
      allPositions = json?.data?.positions || json?.positions || [];
      console.log('Total positions:', allPositions.length);
    }

    // Verify all are closed/settled with correct arithmetic
    logStep('Verify settlement results');
    const settled = allPositions.filter((p: any) => p.status !== 1);
    console.log('Settled positions:', settled.length);
    let ok = true; let totalPnl = 0;
    for (const p of settled) {
      const amount = Number(p.amount || 0);
      const cp = Number(p.close_price ?? p.closePrice ?? 0);
      const pnl = Number(p.close_pnl ?? p.closePnl ?? p.pnl ?? 0);
      const closed = !!(p.closed_at || p.closedAt);
      totalPnl += pnl; const pnlOk = Math.abs(pnl - (cp - amount)) < 1e-6;
      console.log(`Position ${p.id}: amount=${amount} closePrice=${cp} closePnl=${pnl} closed=${closed}`);
      if (!pnlOk || !closed) { ok = false; console.error('Mismatch:', { expectedPnl: cp - amount }); }
    }

    logStep('Summary'); console.log(`Fixture ${MARKET_ID} resolved; settled=${settled.length}, totalPnl=${totalPnl.toFixed(6)}`);
    if (!ok) { throw new Error('Settlement verification failed'); }
    console.log('OK: All positions settled with correct close_* values');
  } catch (e: any) { console.error('Script error:', e?.message || e); process.exit(1); }
}

main();