export {}
const FRONTEND_BASE = process.env.FRONTEND_BASE || 'http://localhost:3000'

type ReqInit = { method?: string; headers?: Record<string, string>; body?: any }

async function req(path: string, init: ReqInit = {}, token?: string) {
  const url = path.startsWith('http') ? path : `${FRONTEND_BASE}${path}`
  const headers: Record<string, string> = { Accept: 'application/json', ...(init.headers || {}) }
  if (token) { headers['Authorization'] = `Bearer ${token}`; headers['Cookie'] = `admin_token=${token}` }
  if (init.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json'
  const res = await fetch(url, { method: init.method || (init.body ? 'POST' : 'GET'), headers, body: init.body ? JSON.stringify(init.body) : undefined })
  const ct = res.headers.get('content-type') || ''
  const body = ct.includes('application/json') ? await res.json() : await res.text()
  return { status: res.status, ok: res.ok, body }
}

async function main() {
  const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@kmarket.local'
  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123'
  const login = await req('/api/admin/auth/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })
  if (!login.ok) throw new Error(`login failed status=${login.status}`)
  const token = login.body?.data?.token || login.body?.token
  if (!token) throw new Error('no token')

  // 创建一个测试市场
  const now = Date.now()
  const payload = { market_id: Math.floor(now / 1000), title: `SettleTest ${now}`, option_a: 'A', option_b: 'B', start_time: new Date(now + 5 * 60 * 1000).toISOString(), end_time: new Date(now + 65 * 60 * 1000).toISOString(), status: 'active' }
  const mk = await req('/api/admin/markets', { method: 'POST', body: payload }, token)
  if (!mk.ok) throw new Error(`market create failed status=${mk.status}`)
  const localId = Number(mk.body?.data?.id || mk.body?.id || 0)

  // 直接结算市场为 A 胜
  const settleM = await req(`/api/admin/markets/${localId}/settle`, { method: 'POST', body: { winning_option: 0 } }, token)
  if (!settleM.ok) throw new Error(`market settle failed status=${settleM.status}`)

  // 列表拉取订单，若有则结算第一个；无订单则跳过
  const orders = await req('/api/admin/orders?page=1&limit=5', {}, token)
  if (!orders.ok) throw new Error(`orders list failed status=${orders.status}`)
  const items = orders.body?.data?.items || []
  if (items.length > 0) {
    const firstId = Number(items[0]?.id)
    const settleO = await req(`/api/admin/orders/${firstId}/settle`, { method: 'POST', body: { closed_at: new Date().toISOString() } }, token)
    if (!settleO.ok) throw new Error(`order settle failed status=${settleO.status}`)
    console.log(`[settle_contract] order ${firstId} settled`)
  } else {
    console.log('[settle_contract] no orders to settle')
  }
  console.log('settle_contract_test: PASS')
}

main().catch((e) => { console.error(e); process.exit(1) })
