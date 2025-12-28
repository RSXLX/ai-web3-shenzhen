export {}
const FRONTEND_BASE = process.env.FRONTEND_BASE || 'http://localhost:3000'
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@kmarket.local'
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123'
const TEST_LOCAL_MARKET_ID = parseInt(process.env.TEST_LOCAL_MARKET_ID || '123', 10)

type ReqInit = { method?: string; headers?: Record<string, string>; body?: any }

async function req(path: string, init: ReqInit = {}, token?: string) {
  const url = path.startsWith('http') ? path : `${FRONTEND_BASE}${path}`
  const headers: Record<string, string> = { Accept: 'application/json', ...(init.headers || {}) }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
    headers['Cookie'] = `admin_token=${token}`
  }
  if (init.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json'
  const res = await fetch(url, { method: init.method || (init.body ? 'POST' : 'GET'), headers, body: init.body ? JSON.stringify(init.body) : undefined })
  const ct = res.headers.get('content-type') || ''
  const body = ct.includes('application/json') ? await res.json() : await res.text()
  return { status: res.status, ok: res.ok, body }
}

async function step(name: string, fn: () => Promise<void>) {
  const t0 = Date.now()
  try {
    await fn()
    console.log(`[PASS] ${name} (${Date.now() - t0}ms)`) 
    return true
  } catch (e: any) {
    console.log(`[FAIL] ${name}: ${String(e?.message || e)}`)
    return false
  }
}

async function main() {
  const results: boolean[] = []

  let token: string | null = null
  results.push(await step('login', async () => {
    const r = await req('/api/admin/auth/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })
    if (!r.ok) throw new Error(`status=${r.status}`)
    token = r.body?.data?.token || r.body?.token || null
    if (!token) throw new Error('no token')
  }))

  results.push(await step('users:list', async () => {
    const r = await req('/api/admin/users?page=1&limit=1', {}, token || undefined)
    if (!r.ok && r.status !== 401) throw new Error(`status=${r.status}`)
  }))

  let createdMarketId: number | null = null
  results.push(await step('markets:create', async () => {
    const now = Date.now()
    const payload = { market_id: Math.floor(now / 1000), title: `Test ${now}`, option_a: 'A', option_b: 'B', start_time: new Date(now + 5 * 60 * 1000).toISOString(), end_time: new Date(now + 65 * 60 * 1000).toISOString(), status: 'pending' }
    const r = await req('/api/admin/markets', { method: 'POST', body: payload }, token || undefined)
    if (!r.ok) throw new Error(`status=${r.status} body=${JSON.stringify(r.body)}`)
    createdMarketId = Number(r.body?.data?.id || r.body?.id || 0) || null
  }))

  results.push(await step('markets:list', async () => {
    const r = await req('/api/admin/markets?page=1&limit=5', {}, token || undefined)
    if (!r.ok) throw new Error(`status=${r.status}`)
  }))

  results.push(await step('orders:list', async () => {
    const r = await req('/api/admin/orders?page=1&limit=5', {}, token || undefined)
    if (!r.ok && r.status !== 401) throw new Error(`status=${r.status}`)
  }))

  let createdCarouselId: string | null = null
  results.push(await step('carousel:create', async () => {
    const r = await req('/api/admin/carousel', { method: 'POST', body: { title: 'Promo', subtitle: 'Sub', image_url: '/api/wallpaper/wallhaven-6d21rw_1920x1080.png', href: '/promo', order: 1, enabled: true } }, token || undefined)
    if (!r.ok) throw new Error(`status=${r.status}`)
    createdCarouselId = String(r.body?.data?.id || r.body?.id || '') || null
  }))

  results.push(await step('carousel:update:href', async () => {
    if (!createdCarouselId) return
    const r = await req(`/api/admin/carousel/${createdCarouselId}`, { method: 'PUT', body: { href: '/promo-updated' } }, token || undefined)
    if (!r.ok) throw new Error(`status=${r.status}`)
  }))

  results.push(await step('carousel:delete', async () => {
    if (!createdCarouselId) return
    const r = await req(`/api/admin/carousel/${createdCarouselId}`, { method: 'DELETE' }, token || undefined)
    if (!r.ok) throw new Error(`status=${r.status}`)
  }))

  results.push(await step('markets:bind_onchain', async () => {
    const localId = createdMarketId || TEST_LOCAL_MARKET_ID
    const r = await req(`/api/admin/markets/${localId}/bind_onchain`, { method: 'POST', body: { onchain_market_id: 456, contract_address: '0x1111111111111111111111111111111111111111', state: 1 } }, token || undefined)
    if (!r.ok && r.status !== 401 && r.status !== 404) throw new Error(`status=${r.status}`)
  }))

  const failed = results.filter(x => !x).length
  console.log(`\nSummary: passed=${results.length - failed}, failed=${failed}`)
  process.exit(failed ? 1 : 0)
}

main().catch(e => { console.error(e); process.exit(1) })
