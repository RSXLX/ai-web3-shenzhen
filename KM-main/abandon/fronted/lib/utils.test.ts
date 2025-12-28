import { describe, it, expect } from 'vitest'
import { formatDateTime, parseToDate } from './utils'

describe('formatDateTime', () => {
  it('formats ISO string to Asia/Shanghai yyyy-MM-dd HH:mm:ss', () => {
    const out = formatDateTime('2025-01-02T03:04:05Z')
    expect(out).toBe('2025-01-02 11:04:05')
  })

  it('formats timestamp (ms) to expected string', () => {
    const ts = Date.parse('2025-01-02T03:04:05Z')
    const out = formatDateTime(ts)
    expect(out).toBe('2025-01-02 11:04:05')
  })

  it('parseToDate handles 10-digit seconds timestamp', () => {
    const sec = Math.floor(Date.parse('2025-01-02T03:04:05Z') / 1000)
    const d = parseToDate(String(sec))
    expect(d.toISOString()).toBe('2025-01-02T03:04:05.000Z')
  })
})