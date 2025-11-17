import type { NextRequest } from 'next/server'
import { createPublicClient, createWalletClient, http } from 'viem'
import { bscTestnet } from 'viem/chains'
import { privateKeyToAccount } from 'viem/accounts'
import { predictionMarketAbi } from '@/lib/web3'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const title: string = body?.title || ''
    const optionA: string = body?.optionA || ''
    const optionB: string = body?.optionB || ''
    const startTime: number = Number(body?.startTime || 0)
    const endTime: number = Number(body?.endTime || 0)

    if (!title || !optionA || !optionB || !startTime) {
      return Response.json({ success: false, error: { message: '参数不完整' } }, { status: 400 })
    }

    const pk = process.env.MARKET_OWNER_PRIVATE_KEY || process.env.OWNER_PRIVATE_KEY || ''
    const rpc = process.env.BSC_TESTNET_RPC || process.env.EVM_RPC_URL || ''
    const marketAddr = process.env.NEXT_PUBLIC_BSC_MARKET_ADDR as `0x${string}` | undefined
    if (!pk) return Response.json({ success: false, error: { message: '缺少 MARKET_OWNER_PRIVATE_KEY' } }, { status: 500 })
    if (!marketAddr) return Response.json({ success: false, error: { message: '缺少 NEXT_PUBLIC_BSC_MARKET_ADDR' } }, { status: 500 })

    const account = privateKeyToAccount(('0x' + pk.replace(/^0x/, '')) as `0x${string}`)
    const transport = rpc ? http(rpc) : http()
    const publicClient = createPublicClient({ chain: bscTestnet, transport })
    const walletClient = createWalletClient({ chain: bscTestnet, transport, account })

    const sim = await publicClient.simulateContract({
      address: marketAddr,
      abi: predictionMarketAbi as any,
      functionName: 'createMarket',
      args: [title, '', optionA, optionB, BigInt(startTime), BigInt(endTime)],
      account: account.address
    })
    const predictedId: bigint = sim.result as bigint
    const hash = await walletClient.writeContract(sim.request)
    const receipt = await publicClient.waitForTransactionReceipt({ hash })

    let confirmed = false
    try {
      const data: any = await publicClient.readContract({ address: marketAddr, abi: predictionMarketAbi as any, functionName: 'markets', args: [predictedId] })
      const idFromChain = BigInt((data as any)[0] || 0n)
      confirmed = idFromChain === predictedId
    } catch {}

    return Response.json({ success: true, data: { txHash: hash, predictedId: predictedId.toString(), confirmed, blockNumber: receipt.blockNumber.toString() } })
  } catch (e: any) {
    const message = e?.message || '创建失败'
    return Response.json({ success: false, error: { message } }, { status: 500 })
  }
}