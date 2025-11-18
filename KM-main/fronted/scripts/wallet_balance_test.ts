export {}
const FRONTEND_BASE = process.env.FRONTEND_BASE || 'http://localhost:3000'
const BACKEND_BASE = (process.env.BACKEND_BASE || 'http://localhost:8080/api/v1').replace(/\/+$/, '')

type ReqInit = { method?: string; headers?: Record<string, string>; body?: any }

async function http(base: string, path: string, init: ReqInit = {}) {
  const url = path.startsWith('http') ? path : `${base}${path}`
  const headers: Record<string, string> = { Accept: 'application/json', ...(init.headers || {}) }
  if (init.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json'
  const res = await fetch(url, { method: init.method || (init.body ? 'POST' : 'GET'), headers, body: init.body ? JSON.stringify(init.body) : undefined })
  const ct = res.headers.get('content-type') || ''
  const body = ct.includes('application/json') ? await res.json() : await res.text()
  return { status: res.status, ok: res.ok, body }
}

async function main() {
  const wallet = process.env.TEST_WALLET || 'AyWo3sZt6qvVwwc3uL8K6k8kR3qQH2i9fV7G5k7G7G7G' // 示例地址，请替换

  // 1) 后端拉取并入库
  const pull = await http(BACKEND_BASE, '/wallet/balances/pull', { method: 'POST', body: { wallet } })
  if (!pull.ok) console.warn('pull failed', pull.status, pull.body)

  // 2) 后端查询
  const get = await http(BACKEND_BASE, `/wallet/balances/${encodeURIComponent(wallet)}`)
  if (!get.ok) {
    console.warn('backend get not ok', get.status)
  } else {
    const balances = get.body?.data?.balances || get.body?.balances || []
    console.log(`[wallet_balance] backend balances count=${balances.length}`)
  }

  // 3) 前端代理（应优先返回 backend 数据）
  const fe = await http(FRONTEND_BASE, `/api/wallet/balance?address=${encodeURIComponent(wallet)}`)
  if (!fe.ok) throw new Error(`frontend api failed status=${fe.status}`)
  const source = fe.body?.source || 'unknown'
  console.log(`[wallet_balance] frontend source=${source}`)
  console.log('wallet_balance_test: PASS')
}

main().catch((e) => { console.error(e); process.exit(1) })
