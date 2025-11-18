import { createPublicClient, createWalletClient, http } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import fs from 'fs'

const pmAbi = [
  { type: 'function', name: 'updateMarketStatus', stateMutability: 'nonpayable', inputs: [ { name: 'marketId', type: 'uint256' }, { name: 'newStatus', type: 'uint8' } ], outputs: [] },
  { type: 'function', name: 'placeBet', stateMutability: 'nonpayable', inputs: [
    { name: 'marketId', type: 'uint256' }, { name: 'amount', type: 'uint256' }, { name: 'option', type: 'uint8' }, { name: 'currentOdds', type: 'uint256' }, { name: 'maxSlippage', type: 'uint256' }
  ], outputs: [{ name: 'orderId', type: 'uint256' }] },
  { type: 'function', name: 'markets', stateMutability: 'view', inputs: [ { name: 'marketId', type: 'uint256' } ], outputs: [
    { name: 'id', type: 'uint256' }, { name: 'title', type: 'string' }, { name: 'description', type: 'string' }, { name: 'optionA', type: 'string' }, { name: 'optionB', type: 'string' }, { name: 'startTime', type: 'uint256' }, { name: 'endTime', type: 'uint256' }, { name: 'status', type: 'uint8' }, { name: 'result', type: 'uint8' }
  ] },
  { type: 'event', name: 'BetPlaced', inputs: [
    { name: 'orderId', type: 'uint256', indexed: true },
    { name: 'user', type: 'address', indexed: true },
    { name: 'marketId', type: 'uint256', indexed: true },
    { name: 'amount', type: 'uint256', indexed: false },
    { name: 'odds', type: 'uint256', indexed: false },
    { name: 'option', type: 'uint8', indexed: false },
    { name: 'potentialPayout', type: 'uint256', indexed: false }
  ] }
]

const erc20Abi = [
  { type: 'function', name: 'mint', stateMutability: 'nonpayable', inputs: [ { name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' } ], outputs: [] },
  { type: 'function', name: 'approve', stateMutability: 'nonpayable', inputs: [ { name: 'spender', type: 'address' }, { name: 'amount', type: 'uint256' } ], outputs: [{ name: '', type: 'bool' }] }
]

function req(name: string): string { const v = process.env[name]; if (!v || !v.length) throw new Error(`missing ${name}`); return v }
function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)) }

async function main() {
  const rpc = req('EVM_RPC')
  const chainId = Number(req('EVM_CHAIN_ID'))
  const pmAddr = req('PREDICTION_MARKET_ADDR') as `0x${string}`
  const tokenAddr = req('KMARK_ADDR') as `0x${string}`
  const pk = req('PRIVATE_KEY_ADMIN') as `0x${string}`
  const marketId = BigInt(req('MARKET_ID'))
  const amount = BigInt(process.env.AMOUNT || '100000000000000000') // 0.1 KMARK
  const odds = BigInt(process.env.ODDS_BPS || '250')
  const slip = BigInt(process.env.SLIPPAGE_BPS || '5')
  const option: 0 | 1 = 0

  const account = privateKeyToAccount(pk)
  const chain = { id: chainId, name: 'evm', nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: [rpc] } } } as any
  const publicClient = createPublicClient({ chain, transport: http(rpc) })
  const walletClient = createWalletClient({ chain, transport: http(rpc), account })

  const m: any = await (publicClient.readContract as any)({ address: pmAddr, abi: pmAbi, functionName: 'markets', args: [marketId] })
  const startTime = Number(m[5])
  const nowSec = Math.floor(Date.now() / 1000)
  if (nowSec < startTime) {
    await sleep((startTime - nowSec + 2) * 1000)
  }

  const txActivate = await (walletClient.writeContract as any)({ address: pmAddr, abi: pmAbi, functionName: 'updateMarketStatus', args: [marketId, 1] })

  // Mint & approve
  await (walletClient.writeContract as any)({ address: tokenAddr, abi: erc20Abi, functionName: 'mint', args: [account.address, amount] })
  await (walletClient.writeContract as any)({ address: tokenAddr, abi: erc20Abi, functionName: 'approve', args: [pmAddr, amount] })

  const txBet = await (walletClient.writeContract as any)({ address: pmAddr, abi: pmAbi, functionName: 'placeBet', args: [marketId, amount, option, odds, slip] })

  // Parse orderId from BetPlaced event
  const receipt = await publicClient.getTransactionReceipt({ hash: txBet as `0x${string}` })
  let orderId: bigint | null = null
  for (const log of receipt.logs) {
    try {
      // try decode with BetPlaced ABI
      const topics = log.topics as any
      const data = log.data as any
      const ev = (await import('viem')).decodeEventLog({ abi: pmAbi as any, data, topics }) as any
      if (ev.eventName === 'BetPlaced') { orderId = ev.args.orderId as bigint; break }
    } catch {}
  }
  const out = { activateTx: txActivate, betTx: txBet, orderId: orderId ? orderId.toString() : null }
  fs.mkdirSync('test-reports', { recursive: true })
  fs.writeFileSync(`test-reports/activate_bet_${Date.now()}.json`, JSON.stringify(out, null, 2))
  console.log(JSON.stringify(out))
}

main().catch(e => { console.error(e); process.exit(1) })