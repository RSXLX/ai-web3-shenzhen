import { test, expect } from '@playwright/test'

test.describe('positions/claim e2e proxy', () => {
  test('front route proxies to backend and returns ok', async ({ page }) => {
    await page.goto('/')
    await page.route('**/api/v1/orders/1/claim', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: { id: 1, txHash: '0xmocked' } })
      })
    })

    const resp = await page.evaluate(async () => {
      const r = await fetch('/api/positions/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: 1, wallet_address: '0x1111111111111111111111111111111111111111' })
      })
      return await r.json()
    })

    expect(resp?.ok).toBe(true)
    const data = resp?.data ?? {}
    expect(String(data?.txHash || data?.tx_hash)).toBe('0xmocked')
  })
})