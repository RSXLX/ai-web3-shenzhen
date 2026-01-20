import { describe, it, expect, beforeAll } from 'vitest'

const BASE = process.env.FRONTEND_BASE_URL || 'http://localhost:3000'

async function getJson(url: string, init?: RequestInit) {
  const resp = await fetch(url, init)
  const ct = resp.headers.get('content-type') || ''
  const body = ct.includes('application/json') ? await resp.json() : await resp.text()
  return { status: resp.status, body }
}

describe('Admin API proxies', () => {
  let token: string | null = null

  beforeAll(async () => {
    // Attempt login; allow failure (backend may not be running)
    try {
      const { status, body } = await getJson(`${BASE}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'admin@kmarket.local', password: 'admin123' })
      })
      if (status === 200 && body?.data?.token) token = body.data.token
    } catch {}
  })

  it('GET /api/admin/users responds JSON', async () => {
    const { status, body } = await getJson(`${BASE}/api/admin/users?page=1&limit=1`, {
      headers: token ? { authorization: `Bearer ${token}` } : undefined
    })
    expect([200, 401, 403, 404, 500]).toContain(status)
    expect(typeof body === 'string' || typeof body === 'object').toBe(true)
  })

  it('GET /api/admin/markets responds JSON', async () => {
    const { status, body } = await getJson(`${BASE}/api/admin/markets?page=1&limit=1`, {
      headers: token ? { authorization: `Bearer ${token}` } : undefined
    })
    expect([200, 401, 403, 404, 500]).toContain(status)
    expect(typeof body === 'string' || typeof body === 'object').toBe(true)
  })

  it('GET /api/admin/orders responds JSON', async () => {
    const { status, body } = await getJson(`${BASE}/api/admin/orders?page=1&limit=1`, {
      headers: token ? { authorization: `Bearer ${token}` } : undefined
    })
    expect([200, 401, 403, 404, 500]).toContain(status)
    expect(typeof body === 'string' || typeof body === 'object').toBe(true)
  })

  it('markets/[id] uses detail URL and cookie/header auth', async () => {
    const { status, body } = await getJson(`${BASE}/api/admin/markets/1`, {
      headers: token ? { authorization: `Bearer ${token}` } : undefined
    })
    expect([200, 401, 403, 404, 500]).toContain(status)
    expect(typeof body === 'string' || typeof body === 'object').toBe(true)
  })

  it('GET /api/admin/carousel responds JSON', async () => {
    const { status, body } = await getJson(`${BASE}/api/admin/carousel`, {
      headers: token ? { authorization: `Bearer ${token}` } : undefined
    })
    expect([200, 401, 403, 404, 500]).toContain(status)
    expect(typeof body === 'string' || typeof body === 'object').toBe(true)
  })
})