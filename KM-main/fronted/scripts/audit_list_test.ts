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

  const r1 = await req('/api/admin/audit?page=1&limit=20', {}, token)
  if (!r1.ok) throw new Error(`audit list failed status=${r1.status}`)
  const items = r1.body?.data?.items || []
  console.log(`[audit_list] count=${items.length}`)
  if (items.length > 0) {
    const a = items[0]
    if (!a.action || !a.resource || !a.created_at) throw new Error('missing fields in first item')
  }

  const r2 = await req('/api/admin/audit?page=1&limit=10&resource=markets', {}, token)
  if (!r2.ok) throw new Error(`audit filter failed status=${r2.status}`)
  console.log('audit_list_test: PASS')
}

main().catch((e) => { console.error(e); process.exit(1) })
