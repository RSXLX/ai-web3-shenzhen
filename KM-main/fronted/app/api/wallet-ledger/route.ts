// @ts-nocheck
import { NextResponse } from 'next/server';
import { apiClient } from '@/lib/apiClient';
import { createPublicClient, http } from 'viem';
import { bscTestnet } from 'viem/chains';

export const dynamic = 'force-dynamic';

// MySQL implementation removed. On-chain verify only; storage delegated to backend service.

export async function POST(req: Request) {
  try {
    const data = await req.json();

    if (!data.wallet || !data.signature || !data.direction) {
      return NextResponse.json({ ok: false, error: 'BAD_REQUEST' }, { status: 400 });
    }

    const rpcUrl = data.rpcUrl || process.env.BSC_RPC_URL || process.env.NEXT_PUBLIC_BSC_RPC_URL;
    const chainIdRaw = process.env.BSC_CHAIN_ID || process.env.CHAIN_ID || '97';
    const chainId = Number(chainIdRaw);
    let verified = false;
    try {
      if (rpcUrl && rpcUrl.length > 0) {
        const chain = chainId === 97 ? bscTestnet : { id: chainId, name: 'BSC', nativeCurrency: { name: 'BNB', symbol: 'BNB', decimals: 18 }, rpcUrls: { default: { http: [rpcUrl] } } } as any;
        const client = createPublicClient({ chain, transport: http(rpcUrl) });
        // 快速存在性校验（2.5s 超时）
        const receipt: any = await Promise.race([
          client.getTransactionReceipt({ hash: data.signature as `0x${string}` }).catch(() => null),
          new Promise((resolve) => setTimeout(() => resolve(null), 2500)),
        ]);
        verified = !!receipt;
        if (!verified) console.warn('[wallet-ledger] tx not found or verify timeout:', data.signature);
      }
    } catch (e) {
      console.warn('[wallet-ledger] evm verify failed:', (e as any)?.message || e);
    }

    // Call backend to persist and update confirmation state
    try {
      const raw = process.env.NEXT_PUBLIC_API_BASE_URL;
      const base = !raw || raw.length === 0 ? 'http://localhost:8080/api/v1' : (raw.replace(/\/+$/, '').endsWith('/api/v1') ? raw.replace(/\/+$/, '') : `${raw.replace(/\/+$/, '')}/api/v1`);
      await apiClient.post(`${base}/wallet-ledger`, {
        wallet: data.wallet,
        signature: data.signature,
        direction: data.direction,
        delta_lamports: data.deltaLamports,
        delta_sol: data.deltaSol,
        reason: data.reason,
        fixture_id: data.fixtureId,
        timestamp: data.timestamp,
        extra: { chain_id: chainId, verified },
      }, { timeoutMs: 10000, dedup: false });
    } catch (e) {
      // ignore backend persist failure in this fast path
    }
    return NextResponse.json({ ok: true, verified });
  } catch (e) {
    console.error('[wallet-ledger] error:', e);
    return NextResponse.json({ ok: false, error: 'INTERNAL' }, { status: 500 });
  }
}

export async function GET(req: Request) {
  return NextResponse.json({ ok: false, error: 'NOT_SUPPORTED_ON_EVM' }, { status: 400 });
}
