import { apiClient } from '@/lib/apiClient';

export async function getSolPriceUsd(): Promise<number> {
  const fixedStr = process.env.NEXT_PUBLIC_SOL_FIXED_USD || '';
  const fixed = Number(fixedStr);
  if (Number.isFinite(fixed) && fixed > 0) return fixed;
  const res = await apiClient.get('/api/rates/solusd', { timeoutMs: 3500 });
  if (!res || res.ok === false) throw new Error(res?.error || 'PRICE_UNAVAILABLE');
  return Number(res.usd);
}

export function usdcToLamportsBySolPrice(usdc: number, solUsd: number): number {
  const LAMPORTS_PER_SOL = 1_000_000_000;
  const solNeeded = usdc / solUsd;
  return Math.ceil(solNeeded * LAMPORTS_PER_SOL);
}

export function stableToTokenAmount(stable: number, tokenUsdPrice: number, tokenDecimals: number): bigint {
  const tokens = stable / tokenUsdPrice;
  const base = Math.pow(10, tokenDecimals);
  return BigInt(Math.ceil(tokens * base));
}
