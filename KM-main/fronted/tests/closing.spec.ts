import { describe, it, expect, vi } from 'vitest'

describe('positions close route proxy', () => {
  it('proxies payload to backend and returns ok', async () => {
    const mod = await import('../app/api/positions/close/route')
    const req: any = { json: async () => ({ position_id: 1, wallet_address: 'addr', close_price: 12.3 }) }
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ data: { id: 1 } }) } as any)))
    const resp = await mod.POST(req)
    const json = await resp.json()
    expect(json.ok).toBe(true)
  })
})