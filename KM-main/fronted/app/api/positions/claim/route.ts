import { NextRequest, NextResponse } from 'next/server';
import { Connection, PublicKey, LAMPORTS_PER_SOL } from '@solana/web3.js';
import { apiClient } from '@/lib/apiClient';

export const dynamic = 'force-dynamic';

function getBackendBase() {
  return process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1';
}

function getSolanaEndpoint(): string {
  const network = process.env.NEXT_PUBLIC_SOLANA_NETWORK || 'devnet';
  const custom = process.env.NEXT_PUBLIC_SOLANA_RPC_URL;
  return custom && custom.length > 0 ? custom : `https://api.${network}.solana.com`;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const orderId: number | undefined = body?.order_id;
    const walletAddress: string | undefined = body?.wallet_address;
    if (!orderId || !walletAddress) {
      return NextResponse.json({ ok: false, error: 'order_id and wallet_address required' }, { status: 400 });
    }

    const base = getBackendBase();
    const addr = new PublicKey(walletAddress);

    // Query position detail via compat list for the wallet
    const raw = await apiClient.get(`${base}/compat/users/${encodeURIComponent(walletAddress)}/positions`, { timeoutMs: 10000 });
    const positions: any[] = raw?.data?.positions ?? raw?.positions ?? [];
    const pos = positions.find((p: any) => Number(p.id) === Number(orderId));
    if (!pos) {
      return NextResponse.json({ ok: false, error: 'POSITION_NOT_FOUND' }, { status: 404 });
    }
    if (pos.status !== 2) { // 2 => settled in positions_v
      return NextResponse.json({ ok: false, error: 'POSITION_NOT_SETTLED' }, { status: 400 });
    }
    // payout in SOL (devnet): map close_price or payout_expected
    const payoutNum = typeof pos.close_price === 'number' ? pos.close_price : Number(pos.close_price || 0);
    const rate = Number(process.env.NEXT_PUBLIC_PAYOUT_SOL_RATE || '0.01');
    const cap = Number(process.env.NEXT_PUBLIC_PAYOUT_SOL_CAP || '0.5');
    let solAmount = payoutNum * rate;
    if (solAmount > cap) solAmount = cap;
    if (solAmount <= 0) {
      return NextResponse.json({ ok: false, error: 'NO_PAYOUT' }, { status: 400 });
    }

    const endpoint = getSolanaEndpoint();
    const conn = new Connection(endpoint, 'confirmed');
    const lamports = Math.ceil(solAmount * LAMPORTS_PER_SOL);
    const signature = await conn.requestAirdrop(addr, lamports);
    await conn.confirmTransaction(signature, 'confirmed');

    // Persist ledger and bind payout to order
    await apiClient.post(`${base}/wallet-ledger`, {
      wallet: walletAddress,
      signature,
      direction: 'credit',
      delta_lamports: lamports,
      delta_sol: solAmount,
      reason: 'payout',
      fixture_id: String(pos.market_id || ''),
      timestamp: new Date().toISOString(),
      extra: { order_id: orderId },
    }, { timeoutMs: 10000, dedup: false });

    return NextResponse.json({ ok: true, signature, sol: solAmount });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'INTERNAL' }, { status: 500 });
  }
}

