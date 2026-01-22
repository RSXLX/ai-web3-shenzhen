export type AddressSource = 'param' | 'active' | 'unified' | 'none'

export function getPreferredWalletAddress(params?: URLSearchParams, active?: string | null, unified?: string | null): { address: string | null; source: AddressSource } {
  try {
    const sp = params ?? (typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : undefined)
    const p = sp ? sp.get('wallet_address') : null
    if (p) return { address: p, source: 'param' }
  } catch {}
  if (active) return { address: active, source: 'active' }
  if (unified) return { address: unified, source: 'unified' }
  return { address: null, source: 'none' }
}

export function shouldPromptConnect(kind: 'EVM' | null, paymentNetwork?: string, active?: string | null): { needed: boolean; suggested?: 'EVM' } {
  const net = String(paymentNetwork || '').toLowerCase()
  const isEvm = net === 'ethereum-sepolia' || net === 'bsc-testnet' || net.startsWith('ethereum-') || net.startsWith('bsc-')
  if (isEvm && (!active || !(active || '').startsWith('0x'))) return { needed: true, suggested: 'EVM' }
  return { needed: false }
}