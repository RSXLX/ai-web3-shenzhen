import { createPublicClient, createWalletClient, http } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import fs from 'fs'
function req(name: string): string { const v = process.env[name]; if (!v || !v.length) throw new Error(`missing ${name}`); return v; }
async function main() {
  const rpc = req('EVM_RPC')
  const chainId = Number(req('EVM_CHAIN_ID'))
  const addr = req('PREDICTION_MARKET_ADDR') as `0x${string}`
  const pk = req('PRIVATE_KEY_ADMIN') as `0x${string}`
  const account = privateKeyToAccount(pk)
  const chain = { id: chainId, name: 'evm', nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: [rpc] } } } as any
  const publicClient = createPublicClient({ chain, transport: http(rpc) })
  const walletClient = createWalletClient({ chain, transport: http(rpc), account })
  const title = process.env.MARKET_TITLE || `PM ${Date.now()}`
  const optionA = process.env.OPTION_A || 'Home'
  const optionB = process.env.OPTION_B || 'Away'
  const startTs = Number(process.env.START_TS || Math.floor(Date.now() / 1000) + 1800)
  const endTs = Number(process.env.END_TS || startTs + 7200)
  const abi = [
    { type: 'function', name: 'createMarket', stateMutability: 'nonpayable', inputs: [
      { name: 'title', type: 'string' }, { name: 'description', type: 'string' }, { name: 'optionA', type: 'string' }, { name: 'optionB', type: 'string' }, { name: 'startTime', type: 'uint256' }, { name: 'endTime', type: 'uint256' }
    ], outputs: [{ name: 'marketId', type: 'uint256' }] },
    { type: 'function', name: 'nextMarketId', stateMutability: 'view', inputs: [], outputs: [{ name: '', type: 'uint256' }] }
  ]
  const hash = await (walletClient.writeContract as any)({ address: addr, abi, functionName: 'createMarket', args: [title, '', optionA, optionB, BigInt(startTs), BigInt(endTs)] })
  const nextId: bigint = await (publicClient.readContract as any)({ address: addr, abi, functionName: 'nextMarketId', args: [] })
  const marketId = Number(nextId - 1n)
  fs.mkdirSync('test-reports', { recursive: true })
  fs.writeFileSync(`test-reports/create_market_${Date.now()}.json`, JSON.stringify({ tx: hash, marketId, title, optionA, optionB, startTs, endTs }, null, 2))
  console.log('tx', hash)
  console.log('marketId', marketId)
}
main().catch(e => { console.error(e.message || e); process.exit(1) })