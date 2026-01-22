'use client'

export function getNetwork(): string {
  try {
    if (typeof window !== 'undefined') {
      const v = window.localStorage.getItem('unified_network')
      if (v && v.length > 0) return v
    }
  } catch {}
  return 'bsc-testnet'
}

export function getExplorerAddressUrl(network: string, address: string): string {
  const net = (network || '').toLowerCase()
  const base = net === 'bsc-testnet' ? 'https://testnet.bscscan.com' : 'https://bscscan.com'
  return `${base}/address/${address}`
}

export function getExplorerTxUrl(network: string, txHash: string): string {
  const net = (network || '').toLowerCase()
  const base = net === 'bsc-testnet' ? 'https://testnet.bscscan.com' : 'https://bscscan.com'
  return `${base}/tx/${txHash}`
}

export function shortenAddress(addr: string, head = 6, tail = 4): string {
  if (!addr) return ''
  if (addr.length <= head + tail + 2) return addr
  return `${addr.slice(0, head)}…${addr.slice(-tail)}`
}