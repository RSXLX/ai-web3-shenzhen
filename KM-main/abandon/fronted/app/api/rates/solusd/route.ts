import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

async function fetchJson(url: string, timeoutMs: number): Promise<any | null> {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(new DOMException('Timeout', 'AbortError')), timeoutMs);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    clearTimeout(t);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    clearTimeout(t);
    return null;
  }
}

let cacheUsd = 0
let cacheAt = 0

export async function GET() {
  try {
    const fixedStr = process.env.NEXT_PUBLIC_SOL_FIXED_USD || ''
    const fixed = Number(fixedStr)
    if (Number.isFinite(fixed) && fixed > 0) {
      return NextResponse.json({ ok: true, usd: fixed })
    }
    const now = Date.now()
    if (cacheUsd > 0 && now - cacheAt < 60000) {
      return NextResponse.json({ ok: true, usd: cacheUsd })
    }
    const timeoutMs = 3500
    const cg = await fetchJson('https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd', timeoutMs)
    let usd = Number(cg?.solana?.usd ?? 0)
    if (!Number.isFinite(usd) || usd <= 0) {
      const cb = await fetchJson('https://api.coinbase.com/v2/prices/SOL-USD/spot', timeoutMs)
      usd = Number(cb?.data?.amount ?? 0)
    }
    if (!Number.isFinite(usd) || usd <= 0) {
      const kr = await fetchJson('https://api.kraken.com/0/public/Ticker?pair=SOLUSD', timeoutMs)
      const pairKey = kr && kr.result ? Object.keys(kr.result)[0] : null
      usd = pairKey ? Number(kr.result[pairKey]?.c?.[0] ?? 0) : 0
    }
    if (!Number.isFinite(usd) || usd <= 0) {
      const bn = await fetchJson('https://api.binance.com/api/v3/ticker/price?symbol=SOLUSDT', timeoutMs)
      usd = Number(bn?.price ?? 0)
    }
    if (!Number.isFinite(usd) || usd <= 0) {
      if (cacheUsd > 0) {
        return NextResponse.json({ ok: true, usd: cacheUsd })
      }
      return NextResponse.json({ ok: false, error: 'PRICE_UNAVAILABLE' }, { status: 502 })
    }
    cacheUsd = usd
    cacheAt = now
    return NextResponse.json({ ok: true, usd })
  } catch (e: any) {
    if (cacheUsd > 0) {
      return NextResponse.json({ ok: true, usd: cacheUsd })
    }
    return NextResponse.json({ ok: false, error: e?.message || 'INTERNAL' }, { status: 500 })
  }
}
