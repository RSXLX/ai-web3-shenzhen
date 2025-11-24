import { NextRequest, NextResponse } from 'next/server';
import { getConnection, getMintBalances, getSolanaEndpoint } from '@/lib/solana';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const address = url.searchParams.get('address') || url.searchParams.get('wallet_address') || url.searchParams.get('wallet');
    if (!address) {
      return NextResponse.json({ error: 'Missing address' }, { status: 400 });
    }

    const backendRaw = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1';
    const backendBase = backendRaw.replace(/\/+$/, '').endsWith('/api/v1') ? backendRaw.replace(/\/+$/, '') : `${backendRaw.replace(/\/+$/, '')}/api/v1`;
    try {
      const resp = await fetch(`${backendBase}/wallet/balances/${encodeURIComponent(address)}`, { cache: 'no-store' });
      const ct = resp.headers.get('content-type') || '';
      const raw = ct.includes('application/json') ? await resp.json() : await resp.text();
      if (resp.ok && typeof raw === 'object' && raw?.success) {
        return NextResponse.json({
          address,
          source: 'backend',
          data: raw.data,
          timestamp: Date.now(),
        });
      }
    } catch {}

    // Fallback: direct chain read
    const mintsParam = url.searchParams.get('mints') || '';
    const mints = mintsParam.split(',').map((s) => s.trim()).filter((s) => s.length > 0);
    const endpoint = getSolanaEndpoint();
    const connection = getConnection('confirmed');
    const balances = await getMintBalances(address, mints);
    try {
      // Optional: upsert snapshot to backend
      const payload = { wallet: address, balances: balances.map((b: any) => ({ mint: b.mint, amount: String(b.amountBase ?? b.amount ?? '0'), decimals: Number(b.decimals ?? 0) })) };
      await fetch(`${backendBase}/wallet/balances`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    } catch {}
    return NextResponse.json({ address, source: 'chain', network: process.env.NEXT_PUBLIC_SOLANA_NETWORK || 'devnet', endpoint, balances, lastUpdatedAt: Date.now() });
  } catch (e: any) {
    console.error('[API/wallet/balance] error:', e);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}