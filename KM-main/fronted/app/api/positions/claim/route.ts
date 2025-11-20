import { NextRequest, NextResponse } from 'next/server';
import { apiClient } from '@/lib/apiClient';
import { createPublicClient, createWalletClient, http, isAddress, parseUnits } from 'viem';
import { bscTestnet } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';

export const dynamic = 'force-dynamic';

function getBackendBase() {
  return process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1';
}

function getBscConfig() {
  const rpc = process.env.BSC_RPC_URL || process.env.NEXT_PUBLIC_BSC_RPC_URL;
  const chainIdRaw = process.env.BSC_CHAIN_ID || process.env.CHAIN_ID || '97';
  const chainId = Number(chainIdRaw);
  const tokenAddress = process.env.BSC_TOKEN_ADDRESS;
  const pk = process.env.BSC_PAYOUT_PRIVATE_KEY;
  if (!rpc || rpc.length === 0) throw new Error('MISSING_BSC_RPC_URL');
  if (!chainId || Number.isNaN(chainId)) throw new Error('MISSING_BSC_CHAIN_ID');
  if (!tokenAddress || tokenAddress.length === 0) throw new Error('MISSING_BSC_TOKEN_ADDRESS');
  if (!pk || pk.length === 0) throw new Error('MISSING_PAYOUT_PRIVATE_KEY');
  return { rpc, chainId, tokenAddress, pk };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({} as any));
    const url = new URL(req.url);
    let orderId: number | undefined = body?.order_id;
    let walletAddress: string | undefined = body?.wallet_address;
    if (!orderId) {
      const q = url.searchParams.get('order_id');
      orderId = q ? Number(q) : undefined;
    }
    if (!walletAddress) {
      const q = url.searchParams.get('wallet_address');
      walletAddress = q ? String(q) : undefined;
    }
    console.log('positions_claim:start', { orderId, walletAddress });
    if (!orderId || !walletAddress) {
      return NextResponse.json({ ok: false, error: 'order_id and wallet_address required' }, { status: 400 });
    }

    if (!isAddress(walletAddress)) {
      return NextResponse.json({ ok: false, error: 'INVALID_EVM_ADDRESS' }, { status: 400 });
    }

    const base = getBackendBase();
    const { rpc, chainId, tokenAddress, pk } = getBscConfig();
    console.log('positions_claim:config', { base, chainId, tokenAddress });

    // Query position detail via compat list for the wallet
    const t1 = Date.now();
    const raw = await apiClient.get(`${base}/compat/users/${encodeURIComponent(walletAddress)}/positions`, { timeoutMs: 30000 });
    console.log('positions_claim:positions_fetched', { ms: Date.now() - t1, count: Array.isArray(raw?.data?.positions) ? raw.data.positions.length : Array.isArray(raw?.positions) ? raw.positions.length : 0 });
    const positions: any[] = raw?.data?.positions ?? raw?.positions ?? [];
    const pos = positions.find((p: any) => Number(p.id) === Number(orderId));
    console.log('positions_claim:position_selected', { found: !!pos, status: pos?.status, close_price: pos?.close_price });
    if (!pos) {
      return NextResponse.json({ ok: false, error: 'POSITION_NOT_FOUND' }, { status: 404 });
    }
    if (pos.status !== 2) { // 2 => settled in positions_v
      return NextResponse.json({ ok: false, error: 'POSITION_NOT_SETTLED' }, { status: 400 });
    }
    if (pos.is_claimed === true) {
      return NextResponse.json({ ok: false, error: 'ALREADY_CLAIMED' }, { status: 409 });
    }

    const payoutNum = typeof pos.close_price === 'number' ? pos.close_price : Number(pos.close_price || 0);
    const rate = Number(process.env.BSC_PAYOUT_RATE || process.env.NEXT_PUBLIC_PAYOUT_SOL_RATE || '0.01');
    const cap = Number(process.env.BSC_PAYOUT_CAP || process.env.NEXT_PUBLIC_PAYOUT_SOL_CAP || '0.5');
    let tokenAmount = payoutNum * rate;
    if (tokenAmount > cap) tokenAmount = cap;
    if (tokenAmount <= 0) {
      return NextResponse.json({ ok: false, error: 'NO_PAYOUT' }, { status: 400 });
    }
    console.log('positions_claim:payout_calc', { payoutNum, rate, cap, tokenAmount });

    const chain = chainId === 97 ? bscTestnet : { id: chainId, name: 'BSC', nativeCurrency: { name: 'BNB', symbol: 'BNB', decimals: 18 }, rpcUrls: { default: { http: [rpc] } } } as any;
    const publicClient = createPublicClient({ chain, transport: http(rpc) });
    const account = privateKeyToAccount(pk as `0x${string}`);
    const walletClient = createWalletClient({ chain, transport: http(rpc), account });
    console.log('positions_claim:clients_ready', { rpc, chainId });

    const erc20Abi = [
      { type: 'function', name: 'decimals', stateMutability: 'view', inputs: [], outputs: [{ name: '', type: 'uint8' }] },
      { type: 'function', name: 'transfer', stateMutability: 'nonpayable', inputs: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [{ name: '', type: 'bool' }] },
    ] as const;

    const t2 = Date.now();
    const decimals: number = await (publicClient.readContract as any)({ address: tokenAddress as `0x${string}`, abi: erc20Abi, functionName: 'decimals' }) as number;
    console.log('positions_claim:decimals', { ms: Date.now() - t2, decimals });
    const amountUnits = parseUnits(String(tokenAmount), decimals);
    const t3 = Date.now();
    const txHash = await (walletClient.writeContract as any)({ address: tokenAddress as `0x${string}`, abi: erc20Abi, functionName: 'transfer', args: [walletAddress as `0x${string}`, amountUnits] });
    console.log('positions_claim:tx_sent', { ms: Date.now() - t3, txHash });
    const t4 = Date.now();
    await publicClient.waitForTransactionReceipt({ hash: txHash });
    console.log('positions_claim:tx_confirmed', { ms: Date.now() - t4, txHash });

    try {
      const t5 = Date.now();
      await apiClient.post(`${base}/wallet-ledger`, {
        wallet: walletAddress,
        signature: txHash,
        direction: 'credit',
        delta_lamports: 0,
        delta_sol: tokenAmount,
        reason: 'payout_token',
        fixture_id: String(pos.market_id || ''),
        timestamp: new Date().toISOString(),
        extra: { order_id: orderId, chain_id: chainId, token_address: tokenAddress, decimals },
      }, { timeoutMs: 30000, dedup: false });
      console.log('positions_claim:ledger_written', { ms: Date.now() - t5 });
    } catch (e) {
      console.warn('positions_claim:ledger_write_failed', (e as any)?.message || e);
    }

    console.log('positions_claim:done', { txHash, amount: tokenAmount, token: tokenAddress });
    return NextResponse.json({ ok: true, txHash, amount: tokenAmount, token: tokenAddress });
  } catch (e: any) {
    console.error('positions_claim:error', { message: e?.message, stack: e?.stack });
    return NextResponse.json({ ok: false, error: e?.message || 'INTERNAL' }, { status: 500 });
  }
}

