import { NextRequest, NextResponse } from 'next/server';
import { getAuthHeaders } from '@/app/api/_utils/auth-headers';
// MySQL removed. Proxy to backend PostgreSQL service.

export const dynamic = 'force-dynamic';

function getBackendBase() {
  return process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1';
}

// 获取用户统计数据
export async function GET(_req: NextRequest) {
  try {
    return NextResponse.json({ success: false, error: { code: 'frontend_api_removed' } }, { status: 501 });

  } catch (error) {
    console.error('[users/stats] API error:', error);
    return NextResponse.json({ 
      ok: false, 
      error: 'Internal server error' 
    }, { status: 500 });
  }
}

// 更新用户统计数据（通常由后台任务调用）
export async function POST(_req: NextRequest) {
  return NextResponse.json({ ok: false, error: 'Not implemented. Use backend.' }, { status: 501 });
}