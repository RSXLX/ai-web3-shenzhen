import { NextRequest, NextResponse } from 'next/server';
import { apiClient } from '@/lib/apiClient';
import { getAuthHeaders } from '@/app/api/_utils/auth-headers';

export const dynamic = 'force-dynamic';

function getBackendBase() {
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!raw || raw.length === 0) return 'http://localhost:8080/api/v1';
  const trimmed = raw.replace(/\/+$/, '');
  return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`;
}

// 创建新的开仓记录
export async function POST(req: NextRequest) {
  try {
    let payload: any = null;
    try {
      payload = await req.json();
    } catch (e: any) {
      // 兼容空体或非JSON：返回明确错误而非抛出
      return NextResponse.json({ ok: false, error: 'BAD_JSON' }, { status: 400 });
    }
    if (!payload || !payload.wallet_address || !payload.market_address || !payload.selected_team || payload.amount == null || payload.multiplier_bps == null) {
      return NextResponse.json({ ok: false, error: 'Missing required fields' }, { status: 400 });
    }
    // 规范化类型：字符串数字转换为 number
    const normalized = {
      wallet_address: String(payload.wallet_address),
      fixture_id: payload.fixture_id != null ? Number(payload.fixture_id) : undefined,
      market_address: String(payload.market_address),
      selected_team: Number(payload.selected_team),
      amount: Number(payload.amount),
      multiplier_bps: Number(payload.multiplier_bps),
      odds_home_bps: payload.odds_home_bps != null ? Number(payload.odds_home_bps) : undefined,
      odds_away_bps: payload.odds_away_bps != null ? Number(payload.odds_away_bps) : undefined,
      transaction_signature: payload.transaction_signature ? String(payload.transaction_signature) : undefined,
      idempotency_key: payload.idempotency_key ? String(payload.idempotency_key) : undefined,
      gateway: payload.gateway ? String(payload.gateway) : undefined,
      payment_intent_id: payload.payment_intent_id ? String(payload.payment_intent_id) : undefined,
      network: payload.network ? String(payload.network) : undefined,
    };
    if (!Number.isFinite(normalized.amount) || !Number.isFinite(normalized.multiplier_bps)) {
      return NextResponse.json({ ok: false, error: 'INVALID_NUMERIC' }, { status: 400 });
    }
    const base = getBackendBase();
    console.info('[positions] POST normalized payload', normalized);
    const headers = await getAuthHeaders();
    // if (!headers || Object.keys(headers).length === 0) {
    //   return NextResponse.json({ ok: false, error: 'unauthenticated' }, { status: 401 });
    // }
    try {
      const raw = await apiClient.post(`${base}/compat/positions`, normalized, { timeoutMs: 10000, dedup: false, headers });
      return NextResponse.json({ ok: true, data: raw?.data ?? raw });
    } catch (e: any) {
      const status = e?.status || 500;
      const raw = e?.raw;
      const code = (typeof raw !== 'string') ? (raw?.error?.code || undefined) : undefined;
      const errMsg = typeof raw === 'string' ? raw : raw?.error?.message || raw?.error || e?.message || 'Backend error';
      return NextResponse.json({ ok: false, error: errMsg, code }, { status });
    }
  } catch (e: any) {
    console.error('[positions] proxy POST error:', e);
    return NextResponse.json({ ok: false, error: e?.message || 'Internal error' }, { status: 500 });
  }
}

// 查询用户的持仓记录
export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const walletAddress = url.searchParams.get('wallet_address');
    const status = url.searchParams.get('status') || undefined; // 'current' | 'history' | 'all' | 'open' | 'closed'
    const fixtureId = url.searchParams.get('fixture_id') || undefined;
    const page = parseInt(url.searchParams.get('page') || '1');
    const limit = Math.min(parseInt(url.searchParams.get('limit') || '50'), 100);
    if (!walletAddress) {
      return NextResponse.json({ ok: false, error: 'wallet_address is required' }, { status: 400 });
    }
    const base = getBackendBase();
    const qs = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (status) qs.append('status', status);
    if (fixtureId) qs.append('fixture_id', fixtureId);
    try {
      const headers = await getAuthHeaders();
      // if (!headers || Object.keys(headers).length === 0) {
      //   return NextResponse.json({ ok: false, error: 'unauthenticated' }, { status: 401 });
      // }
      const raw: any = await apiClient.get(`${base}/compat/users/${encodeURIComponent(walletAddress)}/positions`, { query: Object.fromEntries(qs.entries()), timeoutMs: 10000, headers });
      const data = raw?.data ?? raw ?? {};
      const positions = data?.positions ?? [];
      const total = Number(data?.pagination?.total ?? positions.length);
      return NextResponse.json({ ok: true, positions, pagination: { page, limit, total, total_pages: Math.ceil(total / limit) } });
    } catch (e: any) {
      const status = e?.status || 500;
      const raw = e?.raw;
      const msg = typeof raw === 'string' ? raw : raw?.error || e?.message || 'Backend error';
      if (status === 404) {
        return NextResponse.json({ ok: true, positions: [], pagination: { page, limit, total: 0, total_pages: 0 } }, { status: 200 });
      }
      return NextResponse.json({ ok: false, error: msg }, { status });
    }
    
  } catch (e: any) {
    console.error('[positions] proxy GET error:', e);
    return NextResponse.json({ ok: false, error: e?.message || 'Internal error' }, { status: 500 });
  }
}

// 管理持仓：支持 PATCH action=close
export async function PATCH(req: NextRequest) {
  try {
    const payload = await req.json();
    const action = payload?.action;
    if (action !== 'close') {
      return NextResponse.json({ ok: false, error: 'Unsupported action' }, { status: 400 });
    }
    if (!payload?.position_id) {
      return NextResponse.json({ ok: false, error: 'position_id required' }, { status: 400 });
    }
    const base = getBackendBase();
    const headers = await getAuthHeaders();
    // if (!headers || Object.keys(headers).length === 0) {
    //   return NextResponse.json({ ok: false, error: 'unauthenticated' }, { status: 401 });
    // }
    try {
      const raw = await apiClient.post(`${base}/compat/positions/close`, { position_id: payload.position_id, wallet_address: payload.wallet_address, close_price: payload.close_price }, { timeoutMs: 10000, headers });
      return NextResponse.json({ ok: true, data: raw?.data ?? raw });
    } catch (e: any) {
      const status = e?.status || 500;
      const raw = e?.raw;
      const msg = typeof raw === 'string' ? raw : raw?.error || e?.message || 'Backend error';
      return NextResponse.json({ ok: false, error: msg }, { status });
    }
  } catch (e: any) {
    console.error('[positions] proxy PATCH error:', e);
    return NextResponse.json({ ok: false, error: e?.message || 'Internal error' }, { status: 500 });
  }
}
