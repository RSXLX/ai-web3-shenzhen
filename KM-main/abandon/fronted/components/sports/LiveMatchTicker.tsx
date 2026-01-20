'use client'

import React from 'react'
import { useLiveSSE } from '@/hooks/useLiveSSE'

function formatPeriodLabel(n: number): string {
  if (!n || n <= 0) return ''
  if (n >= 1 && n <= 4) return `Q${n}`
  return `OT${n - 4}`
}

function DisplayClock({ text, secs }: { text: string; secs: number }) {
  const v = String(text || '').trim()
  if (!v && secs <= 0) return null
  return <span className="font-mono tabular-nums">{v || formatSecs(secs)}</span>
}

function formatSecs(secs: number) {
  const s = Math.max(0, Math.floor(secs))
  const m = Math.floor(s / 60)
  const rs = s % 60
  const pad = (n: number) => (n < 10 ? `0${n}` : String(n))
  return `${pad(m)}:${pad(rs)}`
}

export function LiveMatchTicker({ fixtureId }: { fixtureId: string }) {
  const { period, clockText, clockSecs, status, homeScore, awayScore } = useLiveSSE(fixtureId)
  const pLabel = formatPeriodLabel(period)
  const showClock = Boolean(clockText || (clockSecs > 0))
  return (
    <div className="flex items-center justify-center gap-3 text-sm text-muted-foreground">
      {pLabel ? <span className="inline-flex items-center px-2 py-1 rounded bg-secondary text-secondary-foreground">{pLabel}</span> : null}
      {showClock ? <DisplayClock text={clockText} secs={clockSecs} /> : null}
      <span className="inline-flex items-center gap-1">
        <span className="font-semibold text-foreground">{homeScore}</span>
        <span className="opacity-70">-</span>
        <span className="font-semibold text-foreground">{awayScore}</span>
      </span>
      <span className="uppercase tracking-wider text-xs px-2 py-0.5 rounded bg-muted">{status}</span>
    </div>
  )
}