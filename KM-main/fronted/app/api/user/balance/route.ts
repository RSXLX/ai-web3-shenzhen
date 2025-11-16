import type { NextRequest } from 'next/server';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080';
  const url = new URL(req.url);
  const addr = url.searchParams.get('wallet_address');
  if (!addr) return new Response(JSON.stringify({ error: 'wallet_address required' }), { status: 400, headers: { 'content-type': 'application/json' } });

  const isEvm = addr.startsWith('0x') && addr.length === 42;
  if (isEvm) {
    await fetch(`${backend}/api/v1/wallet/balances/pull-evm`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wallet: addr }) });
    const dbResp = await fetch(`${backend}/api/v1/wallet/balances/${addr}`);
    const dbData = dbResp.headers.get('content-type')?.includes('application/json') ? await dbResp.json() : { error: await dbResp.text() };
    const onchainData = dbData;
    return new Response(JSON.stringify({ ok: true, db: dbData, onchain: onchainData }), { status: 200, headers: { 'content-type': 'application/json' } });
  } else {
    await fetch(`${backend}/api/v1/wallet/balances/pull`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wallet: addr }) });
    const dbResp = await fetch(`${backend}/api/v1/wallet/balances/${addr}`);
    const dbData = dbResp.headers.get('content-type')?.includes('application/json') ? await dbResp.json() : { error: await dbResp.text() };
    const chainResp = await fetch(`${url.origin}/api/wallet/balance?address=${encodeURIComponent(addr)}`);
    const chainData = chainResp.headers.get('content-type')?.includes('application/json') ? await chainResp.json() : { error: await chainResp.text() };
    return new Response(JSON.stringify({ ok: true, db: dbData, onchain: chainData }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
}