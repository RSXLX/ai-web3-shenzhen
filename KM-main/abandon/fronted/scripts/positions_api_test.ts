import axios from 'axios'
import fs from 'fs'

async function main() {
  const frontend = (process.env.FRONTEND_BASE || 'http://127.0.0.1:3000').replace(/\/$/, '')
  const wallet = process.env.TEST_WALLET || '0x70997970C51812dc3A010C7d01b50e0d17dc79C8'
  const market = process.env.PREDICTION_MARKET_ADDR || ''
  if (!market) throw new Error('missing PREDICTION_MARKET_ADDR')
  const body = { wallet_address: wallet, fixture_id: 1, market_address: market, selected_team: 1, amount: 1, multiplier_bps: 250 }
  const post = await axios.post(`${frontend}/api/positions`, body, { headers: { 'content-type': 'application/json' } })
  const get = await axios.get(`${frontend}/api/positions`, { params: { wallet_address: wallet, limit: 50 } })
  const positions = get.data?.positions || []
  const report = { posted: post.data, count: positions.length, last: positions[positions.length - 1] }
  fs.mkdirSync('test-reports', { recursive: true })
  fs.writeFileSync(`test-reports/positions_${Date.now()}.json`, JSON.stringify(report, null, 2))
}

main().catch(e => { console.error(e.message || e); process.exit(1) })