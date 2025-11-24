import { NextRequest, NextResponse } from 'next/server';
import { apiClient } from '@/lib/apiClient';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getAuthHeaders } from '@/app/api/_utils/auth-headers';

export const dynamic = 'force-dynamic';

const DISABLE_AUTH = (process.env.NEXT_PUBLIC_DISABLE_CLAIM_AUTH ?? 'true') === 'true';

function getBackendBase() {
  return process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1';
}

// 统一到后端执行：不在前端路由持有私钥或直接写链上

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({} as any));
    const url = new URL(req.url);
    let orderId: number | undefined = body?.order_id;
    let walletAddress: string | undefined = body?.wallet_address;
    if (!orderId) {
      const q = url.searchParams.get('order_id');
      orderId = q ? Number(q) : undefined;
    }
    if (!walletAddress) {
      const q = url.searchParams.get('wallet_address');
      walletAddress = q ? String(q) : undefined;
    }
    console.log('positions_claim:start', { orderId, walletAddress });
    if (!orderId || !walletAddress) {
      return NextResponse.json({ ok: false, error: 'order_id and wallet_address required' }, { status: 400 });
    }
    if (!DISABLE_AUTH) {
      const session = await getServerSession(authOptions as any);
      const sessAddr = String((session as any)?.user?.address || '').toLowerCase();
      const reqAddr = String(walletAddress || '').toLowerCase();
      if (!sessAddr || sessAddr !== reqAddr) {
        return NextResponse.json({ ok: false, error: 'NOT_ORDER_OWNER' }, { status: 401 });
      }
    }
    const base = getBackendBase();
    console.log('positions_claim:proxy', { base, orderId, walletAddress });
    const authHdrs = DISABLE_AUTH ? {} : await getAuthHeaders();
    const resp = await apiClient.post(`${base}/orders/${orderId}/claim`, { wallet_address: walletAddress }, { timeoutMs: 30000, dedup: false, headers: authHdrs });
    const data = resp?.data ?? resp;
    return NextResponse.json({ ok: true, data });
  } catch (e: any) {
    console.error('positions_claim:error', { message: e?.message, stack: e?.stack });
    return NextResponse.json({ ok: false, error: e?.message || 'INTERNAL' }, { status: 500 });
  }
}

