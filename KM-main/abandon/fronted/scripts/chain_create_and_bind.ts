import { createPublicClient, createWalletClient, http } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import axios from 'axios'
import fs from 'fs'

const abi = [
  { type: 'function', name: 'createMarket', stateMutability: 'nonpayable', inputs: [
    { name: 'title', type: 'string' },
    { name: 'description', type: 'string' },
    { name: 'optionA', type: 'string' },
    { name: 'optionB', type: 'string' },
    { name: 'startTime', type: 'uint256' },
    { name: 'endTime', type: 'uint256' }
  ], outputs: [{ name: 'marketId', type: 'uint256' }] },
  { type: 'function', name: 'nextMarketId', stateMutability: 'view', inputs: [], outputs: [{ name: '', type: 'uint256' }] },
  { type: 'function', name: 'markets', stateMutability: 'view', inputs: [{ name: 'marketId', type: 'uint256' }], outputs: [
    { name: 'id', type: 'uint256' },
    { name: 'title', type: 'string' },
    { name: 'description', type: 'string' },
    { name: 'optionA', type: 'string' },
    { name: 'optionB', type: 'string' },
    { name: 'startTime', type: 'uint256' },
    { name: 'endTime', type: 'uint256' },
    { name: 'status', type: 'uint8' },
    { name: 'result', type: 'uint8' }
  ] }
]

async function main() {
  const rpc = process.env.EVM_RPC || 'http://127.0.0.1:8545'
  const chainId = Number(process.env.EVM_CHAIN_ID || 31337)
  const account = privateKeyToAccount((process.env.PRIVATE_KEY_ADMIN || '0x' + '0'.repeat(64)) as `0x${string}`)
  const chain = { id: chainId, name: 'evm', nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: [rpc] } } } as any
  const publicClient = createPublicClient({ chain, transport: http(rpc) })
  const walletClient = createWalletClient({ chain, transport: http(rpc), account })
  const addr = process.env.PREDICTION_MARKET_ADDR as `0x${string}`
  if (!addr) throw new Error('missing PREDICTION_MARKET_ADDR')
  const base = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://127.0.0.1:8080/api/v1').replace(/\/$/, '')
  const email = process.env.ADMIN_JWT_EMAIL || 'admin@kmarket.local'
  const secret = process.env.ADMIN_JWT_SECRET || 'dev_admin_secret'
  let token = process.env.ADMIN_JWT_TOKEN || ''
  if (!token) {
    try { const resp = await axios.post(`${base}/admin/auth/login`, { email, secret }); token = resp.data?.token || resp.data?.data?.token || '' } catch {}
  }
  const auth = token ? { authorization: `Bearer ${token}` } : {}
  const title = `Chain Bind ${Date.now()}`
  const nowSec = Math.floor(Date.now() / 1000)
  const startSec = BigInt(nowSec + 600)
  const endSec = BigInt(nowSec + 600 + 3700)
  const hash = await (walletClient.writeContract as any)({ address: addr, abi, functionName: 'createMarket', args: [title, '', 'Home', 'Away', startSec, endSec] })
  const nextId: bigint = await (publicClient.readContract as any)({ address: addr, abi, functionName: 'nextMarketId', args: [] })
  const marketId = Number(nextId - 1n)
  const suggestions = await axios.get(`${base}/admin/markets/binding-suggestions`, { headers: auth })
  const items = suggestions.data?.data?.items || suggestions.data?.items || []
  const pick = items.find((x: any) => String(x.title) === title) || items[0]
  if (!pick) throw new Error('no suggestions')
  const bind = await axios.post(`${base}/admin/markets/${pick.id}/bind_onchain`, { onchain_market_id: marketId, contract_address: addr, state: 1 }, { headers: { 'content-type': 'application/json', ...auth } })
  const onchain = await (publicClient.readContract as any)({ address: addr, abi, functionName: 'markets', args: [BigInt(marketId)] })
  const report = { tx: hash, marketId, boundLocalId: pick.id, onchain: { title: String(onchain[1]), optionA: String(onchain[3]), optionB: String(onchain[4]), startTime: Number(onchain[5]), endTime: Number(onchain[6]) }, bindOk: Boolean(bind.data?.success ?? true) }
  fs.mkdirSync('test-reports', { recursive: true })
  fs.writeFileSync(`test-reports/chain_bind_${Date.now()}.json`, JSON.stringify(report, null, 2))
}

main().catch(e => { console.error(e.message || e); process.exit(1) })