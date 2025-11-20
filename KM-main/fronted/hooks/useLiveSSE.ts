'use client'

import { useEffect, useRef, useState } from 'react'

type LiveEvent = { kind: string; fixture_id: string; ts?: number; type?: string; home?: number; away?: number }

function getBase() {
  const v = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080/api/v1').replace(/\/$/, '')
  return v
}

function parseClockToSecs(s: string | undefined): number {
  const v = String(s || '').trim()
  if (!v) return 0
  try {
    if (v.startsWith('PT')) {
      const m = /PT(\d+)M(\d+(?:\.\d+)?)S/.exec(v)
      if (m) {
        const mins = parseInt(m[1], 10)
        const secs = Math.floor(parseFloat(m[2]))
        return Math.max(0, mins * 60 + secs)
      }
      return 0
    }
    const parts = v.split(':')
    if (parts.length === 2) {
      const mins = parseInt(parts[0], 10)
      const secs = parseInt(parts[1], 10)
      return Math.max(0, mins * 60 + secs)
    }
    return Math.max(0, Math.floor(parseFloat(v)))
  } catch { return 0 }
}

function formatSecsToClock(secs: number): string {
  const s = Math.max(0, Math.floor(secs))
  const m = Math.floor(s / 60)
  const rs = s % 60
  const pad = (n: number) => (n < 10 ? `0${n}` : String(n))
  return `${pad(m)}:${pad(rs)}`
}

export function useLiveSSE(fixtureId: string) {
  const [period, setPeriod] = useState<number>(0)
  const [clockSecs, setClockSecs] = useState<number>(0)
  const [clockText, setClockText] = useState<string>('')
  const [status, setStatus] = useState<string>('pre')
  const [homeScore, setHomeScore] = useState<number>(0)
  const [awayScore, setAwayScore] = useState<number>(0)
  const esRef = useRef<EventSource | null>(null)
  const retryRef = useRef<number>(0)

  useEffect(() => {
    if (!fixtureId) return
    const base = getBase()
    let stop = false

    const connect = () => {
      if (stop) return
      try {
        const url = `${base}/sports/live/stream?market_id=${encodeURIComponent(fixtureId)}`
        const es = new EventSource(url)
        esRef.current = es
        es.onmessage = (ev) => {
          const payload = (ev?.data && typeof ev.data === 'string') ? ev.data : ''
          let j: LiveEvent | null = null
          try { j = JSON.parse(payload) } catch { j = null }
          if (!j || !j.kind) return
          if (j.kind === 'event') {
            const t = String(j.type || '')
            if (t.startsWith('period:')) {
              const n = parseInt(t.split(':')[1] || '0', 10)
              if (Number.isFinite(n) && n > 0) setPeriod(n)
              setStatus('live')
            } else if (t.startsWith('clock:')) {
              const raw = t.split(':')[1] || ''
              const secs = parseClockToSecs(raw)
              setClockSecs(secs)
              setClockText(raw || formatSecsToClock(secs))
              setStatus('live')
            }
          } else if (j.kind === 'scores') {
            if (typeof j.home === 'number') setHomeScore(j.home)
            if (typeof j.away === 'number') setAwayScore(j.away)
          } else if (j.kind === 'odds') {
            setStatus('live')
          }
        }
        es.onerror = () => {
          esRef.current?.close()
          esRef.current = null
          const backoff = Math.min(1000 * Math.pow(2, retryRef.current || 0), 15000)
          retryRef.current = (retryRef.current || 0) + 1
          setTimeout(connect, backoff)
        }
        es.onopen = () => { retryRef.current = 0 }
      } catch {
        const backoff = Math.min(1000 * Math.pow(2, retryRef.current || 0), 15000)
        retryRef.current = (retryRef.current || 0) + 1
        setTimeout(connect, backoff)
      }
    }

    connect()
    return () => {
      stop = true
      esRef.current?.close()
      esRef.current = null
    }
  }, [fixtureId])

  return { period, clockSecs, clockText, status, homeScore, awayScore }
}