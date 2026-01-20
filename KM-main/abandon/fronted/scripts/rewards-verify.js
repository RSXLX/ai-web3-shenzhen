const BASE = (process.env.BACKEND_BASE || process.env.NEXT_PUBLIC_API_BASE_URL || 'http://127.0.0.1:8080/api/v1').replace(/\/+$/, '')
const ADDR = (process.env.TEST_WALLET_ADDRESS || '0x1111111111111111111111111111111111111111').trim()
const base = BASE.endsWith('/api/v1') ? BASE : `${BASE}/api/v1`
const REQ_CLAIM = String(process.env.VERIFY_CLAIM || 'false').toLowerCase() === 'true'

async function post(path, body, headers = {}) {
  const url = `${base}${path}`
  const resp = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), cache: 'no-store' })
  const ct = resp.headers.get('content-type') || ''
  const raw = ct.includes('application/json') ? await resp.json() : await resp.text()
  return typeof raw === 'string' ? { ok: resp.ok, raw } : raw
}

async function get(path, headers = {}) {
  const url = `${base}${path}`
  const resp = await fetch(url, { method: 'GET', headers, cache: 'no-store' })
  const ct = resp.headers.get('content-type') || ''
  const raw = ct.includes('application/json') ? await resp.json() : await resp.text()
  return typeof raw === 'string' ? { ok: resp.ok, raw } : raw
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function main() {
  let token = null
  for (let i = 0; i < 20; i++) {
    try {
      const ex = await post('/auth/session/exchange', { address: ADDR })
      token = ex?.data?.token || ex?.token || null
      if (token) break
    } catch {}
    await sleep(500)
  }
  if (!token) { console.error('exchange_failed'); process.exit(1) }
  const headers = { Authorization: `Bearer ${token}` }
  for (let i = 0; i < 10; i++) {
    try {
      const st = await get('/rewards/status', headers)
      if (st?.success || st?.ok) break
    } catch {}
    await sleep(500)
  }
  let ci = null
  for (let i = 0; i < 3; i++) {
    ci = await post('/rewards/checkin', {}, headers)
    if (ci?.success || ci?.ok) break
    await sleep(500)
  }
  if (!REQ_CLAIM) { console.log(JSON.stringify({ ok: true, checkin: ci })); return }
  let cl = null
  for (let i = 0; i < 5; i++) {
    cl = await post('/rewards/claim', {}, headers)
    if (cl?.success || cl?.ok) break
    await sleep(1000)
  }
  if (!cl?.success && !cl?.ok) { console.error(JSON.stringify({ checkin: ci, claim: cl })); process.exit(2) }
  const tx = cl?.data?.txHash || cl?.txHash || null
  console.log(JSON.stringify({ ok: true, txHash: tx }))
}

main().catch((e) => { console.error(String(e?.message || e)); process.exit(1) })