export {}
const FRONTEND_BASE = process.env.FRONTEND_BASE || 'http://localhost:3000'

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

async function main() {
  const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@kmarket.local'
  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123'
  const login = await req('/api/admin/auth/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })
  if (!login.ok) throw new Error(`login failed status=${login.status}`)
  const token = login.body?.data?.token || login.body?.token
  if (!token) throw new Error('no token')

  const statuses = ['placed','settled','cancelled']
  for (const st of statuses) {
    const r = await req(`/api/admin/orders?status=${encodeURIComponent(st)}&page=1&limit=5`, {}, token)
    if (!r.ok) throw new Error(`orders list failed status=${r.status} st=${st}`)
    const items = r.body?.data?.items || []
    console.log(`[orders_filter] status=${st} count=${items.length}`)
  }
  console.log('orders_filter_test: PASS')
}

main().catch((e) => { console.error(e); process.exit(1) })
