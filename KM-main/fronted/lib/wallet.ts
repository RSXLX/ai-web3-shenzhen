export type AddressSource = 'param' | 'active' | 'unified' | 'solana' | 'none'

export function getPreferredWalletAddress(params?: URLSearchParams, active?: string | null, unified?: string | null, solana?: string | null): { address: string | null; source: AddressSource } {
  try {
    const sp = params ?? (typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : undefined)
    const p = sp ? sp.get('wallet_address') : null
    if (p) return { address: p, source: 'param' }
  } catch {}
  if (active) return { address: active, source: 'active' }
  if (unified) return { address: unified, source: 'unified' }
  if (solana) return { address: solana, source: 'solana' }
  return { address: null, source: 'none' }
}

export function shouldPromptConnect(kind: 'EVM' | 'Solana' | null, paymentNetwork?: string, active?: string | null): { needed: boolean; suggested?: 'EVM' | 'Solana' } {
  const net = String(paymentNetwork || '').toLowerCase()
  const isSol = net === 'solana-devnet' || net.startsWith('solana-')
  const isEvm = net === 'ethereum-sepolia' || net === 'bsc-testnet' || net.startsWith('ethereum-') || net.startsWith('bsc-')
  if (isSol && !active) return { needed: true, suggested: 'Solana' }
  if (isEvm && (!active || !(active || '').startsWith('0x'))) return { needed: true, suggested: 'EVM' }
  return { needed: false }
}