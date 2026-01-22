import { createPublicClient, createWalletClient, http } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import axios from 'axios'
import fs from 'fs'

const abi = [
  { type: 'function', name: 'updateMarketStatus', stateMutability: 'nonpayable', inputs: [ { name: 'marketId', type: 'uint256' }, { name: 'newStatus', type: 'uint8' } ], outputs: [] },
  { type: 'function', name: 'markets', stateMutability: 'view', inputs: [ { name: 'marketId', type: 'uint256' } ], outputs: [
    { name: 'id', type: 'uint256' }, { name: 'title', type: 'string' }, { name: 'description', type: 'string' }, { name: 'optionA', type: 'string' }, { name: 'optionB', type: 'string' }, { name: 'startTime', type: 'uint256' }, { name: 'endTime', type: 'uint256' }, { name: 'status', type: 'uint8' }, { name: 'result', type: 'uint8' }
  ] },
  { type: 'function', name: 'settleMarket', stateMutability: 'nonpayable', inputs: [ { name: 'marketId', type: 'uint256' }, { name: 'result', type: 'uint8' } ], outputs: [] }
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
  const onchainMarketId = Number(process.env.ONCHAIN_MARKET_ID)
  const localId = Number(process.env.LOCAL_MARKET_ID)
  if (!onchainMarketId || !localId) throw new Error('missing ONCHAIN_MARKET_ID or LOCAL_MARKET_ID')
  await (walletClient.writeContract as any)({ address: addr, abi, functionName: 'updateMarketStatus', args: [BigInt(onchainMarketId), 1] })
  await axios.put(`${base}/admin/markets/${localId}`, { status: 'active' }, { headers: { 'content-type': 'application/json', ...auth } })
  const m1 = await (publicClient.readContract as any)({ address: addr, abi, functionName: 'markets', args: [BigInt(onchainMarketId)] })
  await axios.post(`${base}/admin/markets/${localId}/deactivate`, {}, { headers: auth })
  const m2 = await (publicClient.readContract as any)({ address: addr, abi, functionName: 'markets', args: [BigInt(onchainMarketId)] })
  await (walletClient.writeContract as any)({ address: addr, abi, functionName: 'settleMarket', args: [BigInt(onchainMarketId), 1] })
  await axios.post(`${base}/admin/markets/${localId}/settle`, { winning_option: 0 }, { headers: { 'content-type': 'application/json', ...auth } })
  const m3 = await (publicClient.readContract as any)({ address: addr, abi, functionName: 'markets', args: [BigInt(onchainMarketId)] })
  const report = { afterActivate: Number(m1[7]), afterDeactivate: Number(m2[7]), afterSettle: Number(m3[7]) }
  fs.mkdirSync('test-reports', { recursive: true })
  fs.writeFileSync(`test-reports/status_sync_${Date.now()}.json`, JSON.stringify(report, null, 2))
}

main().catch(e => { console.error(e.message || e); process.exit(1) })