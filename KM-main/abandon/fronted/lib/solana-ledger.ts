import { Connection, PublicKey } from '@solana/web3.js';
import { getSolanaEndpoint } from '@/lib/solana';
import { TOKEN_PROGRAM_ID } from '@/lib/solana';

export const LAMPORTS_PER_SOL = 1_000_000_000;

export type SendWithLedgerMeta = {
  reason?: 'bet' | 'payout' | 'transfer';
  fixtureId?: string;
  extra?: any;
};

export async function sendWithLedger(
  wallet: { publicKey: PublicKey; sendTransaction: (tx: any, conn: Connection) => Promise<string> },
  buildTx: () => Promise<any>,
  meta?: SendWithLedgerMeta
) {
  const endpoint = getSolanaEndpoint();
  const conn = new Connection(endpoint, 'confirmed');
  const addr = wallet.publicKey;

  const pre = await conn.getBalance(addr, 'confirmed');
  const tx = await buildTx();
  const signature = await wallet.sendTransaction(tx, conn);
  await conn.confirmTransaction(signature, 'confirmed');
  const post = await conn.getBalance(addr, 'confirmed');

  const deltaLamports = post - pre;
  const direction = deltaLamports < 0 ? 'debit' : 'credit';

  const { apiClient } = await import('@/lib/apiClient');
  try {
    await apiClient.post('/api/wallet-ledger', {
      wallet: addr.toBase58(),
      signature,
      network: process.env.NEXT_PUBLIC_SOLANA_NETWORK || 'devnet',
      rpcUrl: endpoint,
      direction,
      deltaLamports,
      deltaSol: Math.abs(deltaLamports) / LAMPORTS_PER_SOL,
      reason: meta?.reason || 'transfer',
      fixtureId: meta?.fixtureId,
      extra: meta?.extra,
      timestamp: new Date().toISOString(),
    }, { timeoutMs: 30000, dedup: false });
    // 持久化到后端，并更新订单确认状态
    await apiClient.post('/api/v1/wallet-ledger', {
      wallet: addr.toBase58(),
      signature,
      direction,
      delta_lamports: deltaLamports,
      delta_sol: Math.abs(deltaLamports) / LAMPORTS_PER_SOL,
      reason: meta?.reason || 'transfer',
      fixture_id: meta?.fixtureId,
      timestamp: new Date().toISOString(),
    }, { timeoutMs: 10000, dedup: false });
  } catch (e) {
    // 不阻断下注流程：后端/本地存储失败或网络超时仅记录警告
    //todo:  后期需修改为同步
    console.warn('[wallet-ledger] store failed (non-blocking):', (e as any)?.message || e);
  }

  return { signature, deltaLamports, direction };
}

export async function sendSolTransferWithLedger(
  wallet: { publicKey: PublicKey; sendTransaction: (tx: any, conn: Connection) => Promise<string> },
  to: PublicKey,
  lamports: number,
  memoPayload?: any,
  meta?: SendWithLedgerMeta
) {
  const endpoint = getSolanaEndpoint();
  const conn = new Connection(endpoint, 'confirmed');
  const pre = await conn.getBalance(wallet.publicKey, 'confirmed');
  const { Transaction, SystemProgram, TransactionInstruction } = await import('@solana/web3.js');
  const tx = new Transaction();
  tx.add(SystemProgram.transfer({ fromPubkey: wallet.publicKey, toPubkey: to, lamports }));
  if (memoPayload) {
    const memoProgramId = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
    const data = Buffer.from(typeof memoPayload === 'string' ? memoPayload : JSON.stringify(memoPayload));
    tx.add(new TransactionInstruction({ keys: [], programId: memoProgramId, data }));
  }
  const signature = await wallet.sendTransaction(tx, conn);
  await conn.confirmTransaction(signature, 'confirmed');
  const post = await conn.getBalance(wallet.publicKey, 'confirmed');
  const deltaLamports = post - pre;
  const direction = deltaLamports < 0 ? 'debit' : 'credit';
  const { apiClient } = await import('@/lib/apiClient');
  try {
    await apiClient.post('/api/wallet-ledger', {
      wallet: wallet.publicKey.toBase58(),
      signature,
      network: process.env.NEXT_PUBLIC_SOLANA_NETWORK || 'devnet',
      rpcUrl: endpoint,
      direction,
      deltaLamports,
      deltaSol: Math.abs(deltaLamports) / LAMPORTS_PER_SOL,
      reason: meta?.reason || 'transfer',
      fixtureId: meta?.fixtureId,
      extra: meta?.extra,
      timestamp: new Date().toISOString(),
    }, { timeoutMs: 30000, dedup: false });
    await apiClient.post('/api/v1/wallet-ledger', {
      wallet: wallet.publicKey.toBase58(),
      signature,
      direction,
      delta_lamports: deltaLamports,
      delta_sol: Math.abs(deltaLamports) / LAMPORTS_PER_SOL,
      reason: meta?.reason || 'transfer',
      fixture_id: meta?.fixtureId,
      timestamp: new Date().toISOString(),
    }, { timeoutMs: 10000, dedup: false });
  } catch {}
  return { signature, deltaLamports, direction };
}

export async function sendSplTokenTransferWithLedger(
  wallet: { publicKey: PublicKey; sendTransaction: (tx: any, conn: Connection) => Promise<string> },
  mint: PublicKey,
  to: PublicKey,
  amountTokens: number,
  decimals?: number,
  memoPayload?: any,
  meta?: SendWithLedgerMeta
) {
  const endpoint = getSolanaEndpoint();
  const conn = new Connection(endpoint, 'confirmed');
  const { Transaction } = await import('@solana/web3.js');
  const { getAssociatedTokenAddress, createTransferInstruction, createAssociatedTokenAccountInstruction, ASSOCIATED_TOKEN_PROGRAM_ID, getMint } = await import('@solana/spl-token');
  if (decimals == null) {
    try {
      const mintInfo = await getMint(conn, mint, 'confirmed');
      decimals = Number(mintInfo.decimals || 6);
    } catch {
      decimals = Number(process.env.NEXT_PUBLIC_USDC_DECIMALS || '6');
    }
  }
  const fromAta = await getAssociatedTokenAddress(mint, wallet.publicKey, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
  const toAta = await getAssociatedTokenAddress(mint, to, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
  const amountBase = BigInt(Math.round(amountTokens * Math.pow(10, decimals)));
  const tx = new Transaction();
  const fromInfo = await conn.getAccountInfo(fromAta);
  if (!fromInfo) {
    tx.add(createAssociatedTokenAccountInstruction(wallet.publicKey, fromAta, wallet.publicKey, mint, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID));
  }
  const toInfo = await conn.getAccountInfo(toAta);
  if (!toInfo) {
    tx.add(createAssociatedTokenAccountInstruction(wallet.publicKey, toAta, to, mint, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID));
  }
  tx.add(createTransferInstruction(fromAta, toAta, wallet.publicKey, amountBase, [], TOKEN_PROGRAM_ID));
  if (memoPayload) {
    const { TransactionInstruction } = await import('@solana/web3.js');
    const memoProgramId = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
    const data = Buffer.from(typeof memoPayload === 'string' ? memoPayload : JSON.stringify(memoPayload));
    tx.add(new TransactionInstruction({ keys: [], programId: memoProgramId, data }));
  }
  const signature = await wallet.sendTransaction(tx, conn);
  await conn.confirmTransaction(signature, 'confirmed');

  const { apiClient } = await import('@/lib/apiClient');
  try {
    await apiClient.post('/api/wallet-ledger', {
      wallet: wallet.publicKey.toBase58(),
      signature,
      network: process.env.NEXT_PUBLIC_SOLANA_NETWORK || 'devnet',
      rpcUrl: endpoint,
      direction: 'debit',
      deltaLamports: 0,
      deltaSol: 0,
      reason: meta?.reason || 'transfer',
      fixtureId: meta?.fixtureId,
      extra: { mint: mint.toBase58(), amount_tokens: amountTokens, decimals },
      timestamp: new Date().toISOString(),
    }, { timeoutMs: 30000, dedup: false });
    await apiClient.post('/api/v1/wallet-ledger', {
      wallet: wallet.publicKey.toBase58(),
      signature,
      direction: 'debit',
      delta_lamports: 0,
      delta_sol: 0,
      reason: meta?.reason || 'transfer',
      fixture_id: meta?.fixtureId,
      timestamp: new Date().toISOString(),
      extra: { mint: mint.toBase58(), amount_tokens: amountTokens, decimals },
    }, { timeoutMs: 10000, dedup: false });
  } catch {}
  return { signature, deltaLamports: 0, direction: 'debit' };
}
