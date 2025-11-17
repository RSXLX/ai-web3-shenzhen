import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import React from 'react'
import AdminMarketsPage from '@/app/admin/markets/page'

;(globalThis as any).ResizeObserver = (globalThis as any).ResizeObserver || class { observe(){} unobserve(){} disconnect(){} }
;(globalThis as any).window = (globalThis as any).window || (globalThis as any)
;(globalThis as any).window.matchMedia = (globalThis as any).window.matchMedia || function () { return { matches:false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){}, dispatchEvent(){ return false } } }
;(globalThis as any).window.getComputedStyle = (globalThis as any).window.getComputedStyle || function () { return { getPropertyValue(){ return '' } } as any }

function mockFetchSequence(seq: Array<{ ok?: boolean; status?: number; body?: any; }>) {
  const calls: any[] = []
  ;(globalThis as any).fetch = vi.fn(async (url: string, init?: any) => {
    calls.push([url, init])
    const next = seq[calls.length - 1] || { ok: true, status: 200, body: { success: true, data: {} } }
    return {
      ok: next.ok ?? true,
      status: next.status ?? 200,
      json: async () => next.body ?? { success: true, data: {} }
    } as any
  })
  return calls
}

describe('AdminMarketsPage bind onchain', () => {
  beforeEach(() => {
    localStorage.setItem('admin_token', 'dummy')
  })

  it('renders and sends bind request with correct payload', async () => {
    const calls = mockFetchSequence([
      // initial list
      { body: { success: true, data: { items: [], pagination: { page:1, limit:20, total:0, totalPages:0 } } } },
      // bind onchain
      { body: { success: true } },
      // reload list
      { body: { success: true, data: { items: [], pagination: { page:1, limit:20, total:0, totalPages:0 } } } }
    ])
    render(React.createElement(AdminMarketsPage))

    // ensure section exists
    expect(await screen.findByText('手动绑定链上市场')).toBeTruthy()

    // fill inputs
    fireEvent.change(screen.getByPlaceholderText('本地市场ID'), { target: { value: '123' } })
    fireEvent.change(screen.getByPlaceholderText('链上 marketId'), { target: { value: '456' } })
    fireEvent.change(screen.getByPlaceholderText('合约地址(可留空使用默认)'), { target: { value: '0x1111111111111111111111111111111111111111' } })

    // click bind
    fireEvent.click(screen.getByText('绑定'))

    // second call should be bind endpoint
    const [, bindReq] = calls[1]
    expect(calls[1][0]).toMatch('/api/admin/markets/123/bind_onchain')
    const body = JSON.parse(bindReq.body)
    expect(body).toMatchObject({ onchain_market_id: 456, contract_address: '0x1111111111111111111111111111111111111111', state: 1 })
  })
})