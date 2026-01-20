import type { NextRequest } from 'next/server';

export const runtime = 'nodejs';

async function fetchWithTimeout(url: string, init: RequestInit & { timeoutMs?: number } = {}) {
  const { timeoutMs = 8000, ...rest } = init;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { ...rest, signal: controller.signal });
    return resp;
  } catch (e) {
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(req: NextRequest) {
  const base = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1').replace(/\/$/, '');
  const url = new URL(req.url);
  const addr = url.searchParams.get('wallet_address');
  if (!addr) return new Response(JSON.stringify({ error: 'wallet_address required' }), { status: 400, headers: { 'content-type': 'application/json' } });

  const isEvm = addr.startsWith('0x') && addr.length === 42;
  if (isEvm) {
    try { await fetchWithTimeout(`${base}/wallet/balances/pull-evm`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wallet: addr }), timeoutMs: 8000 }); } catch {}
    let dbData: any = { error: 'timeout' };
    try {
      const dbResp = await fetchWithTimeout(`${base}/wallet/balances/${addr}`, { timeoutMs: 8000 });
      dbData = dbResp.headers.get('content-type')?.includes('application/json') ? await dbResp.json() : { error: await dbResp.text() };
    } catch {}
    const onchainData = dbData;
    return new Response(JSON.stringify({ ok: true, db: dbData, onchain: onchainData }), { status: 200, headers: { 'content-type': 'application/json' } });
  } else {
    try { await fetchWithTimeout(`${base}/wallet/balances/pull`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wallet: addr }), timeoutMs: 8000 }); } catch {}
    let dbData: any = { error: 'timeout' };
    try {
      const dbResp = await fetchWithTimeout(`${base}/wallet/balances/${addr}`, { timeoutMs: 8000 });
      dbData = dbResp.headers.get('content-type')?.includes('application/json') ? await dbResp.json() : { error: await dbResp.text() };
    } catch {}
    let chainData: any = { error: 'timeout' };
    try {
      const chainResp = await fetchWithTimeout(`${url.origin}/api/wallet/balance?address=${encodeURIComponent(addr)}`, { timeoutMs: 8000 });
      chainData = chainResp.headers.get('content-type')?.includes('application/json') ? await chainResp.json() : { error: await chainResp.text() };
    } catch {}
    return new Response(JSON.stringify({ ok: true, db: dbData, onchain: chainData }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
}