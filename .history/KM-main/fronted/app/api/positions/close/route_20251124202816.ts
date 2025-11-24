import { NextRequest, NextResponse } from 'next/server'
import { apiClient } from '@/lib/apiClient'

export const dynamic = 'force-dynamic'

function getBackendBase() {
  return process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1'
}

export async function POST() {
  return NextResponse.json({ success: false, error: { code: 'frontend_api_removed' } }, { status: 501 })
}