import type { NextRequest } from 'next/server'
import { getAuthHeaders } from '@/app/api/_utils/auth-headers'

export const runtime = 'nodejs'

export async function POST() {
  return new Response(JSON.stringify({ success: false, error: { code: 'frontend_api_removed' } }), { status: 501, headers: { 'content-type': 'application/json' } })
}