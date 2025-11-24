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
export async function POST() {
  return NextResponse.json({ success: false, error: { code: 'frontend_api_removed' } }, { status: 501 });
}

// 查询用户的持仓记录
export async function GET() {
  return NextResponse.json({ success: false, error: { code: 'frontend_api_removed' } }, { status: 501 });
}

// 管理持仓：支持 PATCH action=close
export async function PATCH() {
  return NextResponse.json({ success: false, error: { code: 'frontend_api_removed' } }, { status: 501 });
}
