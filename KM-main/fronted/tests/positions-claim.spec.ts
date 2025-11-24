import { describe, it, expect, vi, beforeEach } from 'vitest'

// Import the route handler
import * as route from '../app/api/positions/claim/route'

// Mock apiClient
vi.mock('../lib/apiClient', () => {
  return {
    apiClient: {
      post: vi.fn(async (url: string, body: any) => {
        // Simulate backend response shape
        return { data: { id: Number(body?.order_id ?? 1), txHash: '0xmocked' } }
      })
    }
  }
})

describe('positions/claim route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('proxies to backend without direct chain writes', async () => {
    const fakeReq: any = {
      url: 'http://localhost/api/positions/claim?order_id=1',
      json: async () => ({ order_id: 1, wallet_address: '0x1111111111111111111111111111111111111111' })
    }
    const res: any = await route.POST(fakeReq as any)
    const text = await res.text()
    expect(res.status).toBe(200)
    expect(text).toContain('"ok":true')
    expect(text).toContain('0xmocked')

    const { apiClient } = await import('../lib/apiClient') as any
    expect(apiClient.post).toHaveBeenCalledTimes(1)
    const args = (apiClient.post as any).mock.calls[0]
    expect(String(args[0])).toMatch(/\/orders\/1\/claim$/)
  })
})