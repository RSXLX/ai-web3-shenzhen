import type { Market } from '@/types'

function toNumber(v: any, d = 0): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : d
}

function toDate(v: any, d = new Date()): Date {
  try { return v ? new Date(v) : d } catch { return d }
}

export function mapBackendToUiMarket(m: any): Market {
  const home = toNumber(m?.odds_home_bps)
  const away = toNumber(m?.odds_away_bps)
  const denom = home + away
  const prob = denom > 0 ? (home / denom) : 0.5
  const title = (m?.home_name && m?.away_name)
    ? `${String(m.home_name)} vs ${String(m.away_name)}`
    : (m?.title ? String(m.title) : `Market #${String(m?.id ?? '')}`)
  const description = `${String(m?.home_name ?? 'Home')} vs ${String(m?.away_name ?? 'Away')}`
  const endDate = m?.close_time ? toDate(m.close_time) : (m?.end_time ? toDate(m.end_time) : toDate(m?.start_time))
  const resolved = String(m?.status ?? '').toLowerCase() === 'settled' || toNumber(m?.result) !== 0
  const totalVolume = toNumber(m?.total_volume)
  const participants = toNumber(m?.total_bets)
  return {
    id: String(m?.id ?? m?.market_id ?? ''),
    title,
    description,
    imageUrl: String(m?.image_url ?? 'https://images.unsplash.com/photo-1546519638-68e109498ffc?w=800'),
    category: String(m?.category ?? 'sports'),
    endDate,
    resolved,
    winningOutcome: (m?.winning_option != null ? Number(m.winning_option) : undefined),
    totalVolume,
    participants,
    probability: prob,
    upPercentage: Math.round(prob * 100),
    downPercentage: Math.round((1 - prob) * 100),
    creator: String(m?.market_address ?? 'on-chain'),
    source: m?.source ?? 'compat',
    sourceUrl: m?.source_url ?? undefined,
    createdAt: toDate(m?.created_at),
    updatedAt: toDate(m?.updated_at),
  }
}