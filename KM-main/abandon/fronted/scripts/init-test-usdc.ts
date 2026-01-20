/*
  Devnet USDC initializer
  - Creates a new SPL Token mint (USDC-style) on devnet
  - Ensures platform and user ATAs exist
  - Mints initial balance to the user

  Required envs:
  - DEVNET_PAYER_SECRET: JSON array string of a Solana keypair (devnet)
  - PLATFORM_SOL_ADDRESS: platform recipient wallet address (base58)
  - USER_ADDRESS: test user wallet address (base58)
  Optional envs:
  - NEXT_PUBLIC_SOLANA_RPC_URL: custom RPC, default devnet
  - USDC_DECIMALS: default 6
  - USDC_MINT_AMOUNT: default 1000 (tokens)
  - AIRDROP_SOL: default 2 (SOL)
*/

import { Connection, Keypair, PublicKey, clusterApiUrl, LAMPORTS_PER_SOL } from '@solana/web3.js';
import { createMint, getOrCreateAssociatedTokenAccount, mintTo } from '@solana/spl-token';

function requireEnv(name: string): string {
  const v = process.env[name];
  if (v && v.length > 0) return v;
  if (/^\s*\[.*\]\s*$/.test(name)) return name;
  throw new Error(`Missing env: ${name}`);
}

async function main() {
  const payerSecret = JSON.parse(requireEnv('DEVNET_PAYER_SECRET')) as number[];
  const payer = Keypair.fromSecretKey(Uint8Array.from(payerSecret));
  console.log('Payer Address:', payer.publicKey.toBase58());

  const platformAddr = new PublicKey(requireEnv('PLATFORM_SOL_ADDRESS'));
  const userAddr = new PublicKey(requireEnv('USER_ADDRESS'));

  async function getConnection(): Promise<Connection> {
    const candidates: string[] = [];
    if (process.env.NEXT_PUBLIC_SOLANA_RPC_URL && process.env.NEXT_PUBLIC_SOLANA_RPC_URL.length > 0) {
      candidates.push(process.env.NEXT_PUBLIC_SOLANA_RPC_URL);
    }
    candidates.push(clusterApiUrl('devnet'));
    candidates.push('https://pit129.nodes.rpcpool.com');
    for (const url of candidates) {
      try {
        const c = new Connection(url, 'confirmed');
        await c.getLatestBlockhash();
        console.log('Using RPC endpoint:', url);
        return c;
      } catch (e) {
        console.warn('RPC endpoint failed, trying next:', url, (e as any)?.message || e);
      }
    }
    throw new Error('No available RPC endpoint');
  }

  const conn = await getConnection();

  // Ensure payer has SOL
  const airdropSol = Number(process.env.AIRDROP_SOL || '2');
  let bal = 0;
  try { bal = await conn.getBalance(payer.publicKey); } catch (e) { console.warn('getBalance failed, will still proceed:', (e as any)?.message || e); }
  if (bal < 0.2 * LAMPORTS_PER_SOL && airdropSol > 0) {
    const sig = await conn.requestAirdrop(payer.publicKey, Math.ceil(airdropSol * LAMPORTS_PER_SOL));
    await conn.confirmTransaction(sig, 'confirmed');
  }

  const decimals = Number(process.env.USDC_DECIMALS || '6');
  const amountTokens = Number(process.env.USDC_MINT_AMOUNT || '1000');
  const amountBase = BigInt(Math.round(amountTokens * Math.pow(10, decimals)));

  // Create mint with payer as mint & freeze authority
  const mint = await createMint(conn, payer, payer.publicKey, payer.publicKey, decimals);

  // Ensure ATAs exist
  const userAta = await getOrCreateAssociatedTokenAccount(conn, payer, mint, userAddr);
  const platformAta = await getOrCreateAssociatedTokenAccount(conn, payer, mint, platformAddr);

  // Mint initial balance to user
  await mintTo(conn, payer, mint, userAta.address, payer, amountBase);

  console.log('USDC (test) mint created on devnet');
  console.log('Mint Address:', mint.toBase58());
  console.log('User ATA:', userAta.address.toBase58());
  console.log('Platform ATA:', platformAta.address.toBase58());
  console.log('Decimals:', decimals);
  console.log('Minted to user:', amountTokens);
  console.log('\nSet the following in your .env.local:');
  console.log('NEXT_PUBLIC_USDC_MINT=' + mint.toBase58());
  console.log('NEXT_PUBLIC_USDC_DECIMALS=' + decimals);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
