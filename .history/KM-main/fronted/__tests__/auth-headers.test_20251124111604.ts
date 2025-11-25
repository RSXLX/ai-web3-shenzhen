import { describe, it, expect, vi, beforeEach } from 'vitest'
import { getAuthHeaders } from '@/app/api/_utils/auth-headers'

vi.mock('next-auth', () => ({
  getServerSession: vi.fn().mockResolvedValue({ user: { address: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' } }),
}))

function jsonResponse(body: any, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

describe('getAuthHeaders race after login', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(global, 'fetch').mockImplementation(async (input: any, init?: any) => {
      const url = typeof input === 'string' ? input : String(input?.url || '')
      if (url.includes('/api/v1/auth/session/exchange') && init?.method === 'POST') {
        return jsonResponse({ success: true, data: { token: 'test.jwt.token' } })
      }
      return jsonResponse({ ok: true })
    })
  })

  it('returns Authorization header when session has address, even without cookie', async () => {
    const headers = await getAuthHeaders()
    expect(headers.Authorization?.startsWith('Bearer ')).toBe(true)
  })
})