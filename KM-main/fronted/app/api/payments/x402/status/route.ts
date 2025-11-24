import { NextRequest, NextResponse } from 'next/server';
import { apiClient } from '@/lib/apiClient';

export const dynamic = 'force-dynamic';

function getBackendBase() {
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!raw || raw.length === 0) return 'http://localhost:8080/api/v1';
  const trimmed = raw.replace(/\/+$/, '');
  return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`;
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const intent_id = url.searchParams.get('intent_id');
    if (!intent_id) return NextResponse.json({ ok: false, error: 'MISSING_INTENT' }, { status: 400 });
    const base = getBackendBase();
    const raw = await apiClient.get(`${base}/payments/x402/status`, { query: { intent_id }, timeoutMs: 8000 });
    return NextResponse.json(raw?.data ?? raw);
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || 'INTERNAL' }, { status: 500 });
  }
}

