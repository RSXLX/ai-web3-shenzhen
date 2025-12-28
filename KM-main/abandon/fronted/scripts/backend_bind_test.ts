import axios from 'axios'
import fs from 'fs'

async function main() {
  const base = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://127.0.0.1:8080/api/v1').replace(/\/$/, '')
  const email = process.env.ADMIN_JWT_EMAIL || 'admin@kmarket.local'
  const secret = process.env.ADMIN_JWT_SECRET || 'dev_admin_secret'
  let token = process.env.ADMIN_JWT_TOKEN || ''
  if (!token) {
    try {
      const resp = await axios.post(`${base}/admin/auth/login`, { email, secret })
      token = resp.data?.token || resp.data?.data?.token || ''
    } catch {}
  }
  const auth = token ? { authorization: `Bearer ${token}` } : {}
  const title = `Bind Test ${Date.now()}`
  const now = new Date()
  const start = new Date(now.getTime() + 5 * 60 * 1000).toISOString()
  const end = new Date(now.getTime() + 70 * 60 * 1000).toISOString()
  const create = await axios.post(`${base}/admin/markets`, { market_id: Math.floor(Date.now() / 1000), title, option_a: 'A', option_b: 'B', start_time: start, end_time: end, status: 'pending' }, { headers: { 'content-type': 'application/json', ...auth } })
  const localId = create.data?.data?.id || create.data?.id
  const suggestions = await axios.get(`${base}/admin/markets/binding-suggestions`, { headers: auth })
  const items = suggestions.data?.data?.items || suggestions.data?.items || []
  const pick = items.find((x: any) => String(x.title) === title) || items[0]
  if (!pick) throw new Error('no suggestions')
  const onchainMarketId = Number(process.env.ONCHAIN_MARKET_ID || 1)
  const contractAddress = String(process.env.PREDICTION_MARKET_ADDR || '')
  if (!contractAddress) throw new Error('missing PREDICTION_MARKET_ADDR')
  const bind = await axios.post(`${base}/admin/markets/${localId}/bind_onchain`, { onchain_market_id: onchainMarketId, contract_address: contractAddress, state: 1 }, { headers: { 'content-type': 'application/json', ...auth } })
  const list = await axios.get(`${base}/admin/markets`, { headers: auth })
  const found = (list.data?.data?.items || list.data?.items || []).find((x: any) => x.id === localId)
  const report = { localId, onchainMarketId, contractAddress, bindOk: Boolean(bind.data?.success ?? true), after: found }
  fs.mkdirSync('test-reports', { recursive: true })
  fs.writeFileSync(`test-reports/backend_bind_${Date.now()}.json`, JSON.stringify(report, null, 2))
}

main().catch(e => { console.error(e.message || e); process.exit(1) })