import { test, expect } from '@playwright/test';

const base = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';

function ok<T>(data: T) { return { ok: true, data }; }

test.describe('个人空间覆盖测试', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('unified_wallet_address', '0xA111');
      localStorage.setItem('unified_wallet_kind', 'Solana');
      localStorage.setItem('unified_wallet_client', 'Phantom');
      localStorage.setItem('unified_network', 'devnet');
    });

    await page.route('**/api/user/profile**', async (route) => {
      const url = new URL(route.request().url());
      const addr = url.searchParams.get('wallet_address') || '';
      if (addr.toLowerCase() === 'err') {
        await route.fulfill({ status: 500, body: JSON.stringify({ error: 'Internal error' }), headers: { 'content-type': 'application/json' } });
        return;
      }
      const now = new Date().toISOString();
      const user = addr === '0xB222'
        ? { id: 2, address: '0xB222', username: 'Bob', email: 'bob@example.com', version: 1, created_at: now, updated_at: now }
        : { id: 1, address: '0xA111', username: 'Alice', email: 'alice@example.com', version: 1, created_at: now, updated_at: now };
      await route.fulfill({ status: 200, body: JSON.stringify(ok(user)), headers: { 'content-type': 'application/json' } });
    });

    await page.route('**/api/user/balance**', async (route) => {
      const url = new URL(route.request().url());
      const addr = url.searchParams.get('wallet_address') || '';
      const onchain = { address: addr, balances: [ { mint: 'KMARK', amount: '1000000', decimals: 18 } ] };
      const db = { wallet: addr, balances: [ { mint: 'KMARK', amount_base: '999500000000000000', decimals: 18 } ] };
      await route.fulfill({ status: 200, body: JSON.stringify({ ok: true, db, onchain }), headers: { 'content-type': 'application/json' } });
    });

    await page.route('**/api/wallet/balance**', async (route) => {
      const url = new URL(route.request().url());
      const addr = url.searchParams.get('address') || '';
      const balances = [ { mint: 'KMARK', amount: '1000000000000000000', decimals: 18 } ];
      await route.fulfill({ status: 200, body: JSON.stringify({ address: addr, balances }), headers: { 'content-type': 'application/json' } });
    });

    await page.route('**/api/user/profile**', async (route) => {
      if (route.request().method() !== 'PUT') return route.continue();
      const url = new URL(route.request().url());
      const addr = url.searchParams.get('wallet_address') || '';
      const body = route.request().postDataJSON() as any;
      const version = typeof body?.expected_version === 'number' ? body.expected_version + 1 : 1;
      const now = new Date().toISOString();
      const user = { id: addr === '0xB222' ? 2 : 1, address: addr, username: body?.username || null, email: body?.email || null, version, created_at: now, updated_at: now };
      await route.fulfill({ status: 200, body: JSON.stringify(ok(user)), headers: { 'content-type': 'application/json' } });
    });
  });

  test('Topbar入口跳转与初始加载', async ({ page }) => {
    await page.goto(`${base}/`);
    await page.getByRole('button', { name: '个人空间' }).click();
    await expect(page).toHaveURL(/\/account\/profile/);
    await expect(page.getByRole('heading', { name: '个人空间' })).toBeVisible();
    await expect(page.getByText('alice@example.com')).toBeVisible();
    await expect(page.getByText('Alice')).toBeVisible();
    await expect(page.getByText('KMARK')).toBeVisible();
  });

  test('编辑保存与资料更新', async ({ page }) => {
    await page.goto(`${base}/account/profile`);
    await page.getByLabel('用户名').fill('Alice2');
    await page.getByLabel('邮箱').fill('alice2@example.com');
    await page.getByRole('button', { name: '保存' }).click();
    await expect(page.getByText('alice2@example.com')).toBeVisible();
    await expect(page.getByText('Alice2')).toBeVisible();
  });

  test('加载不同地址与刷新', async ({ page }) => {
    await page.goto(`${base}/account/profile?wallet_address=0xB222`);
    await expect(page.getByRole('heading', { name: '个人空间' })).toBeVisible();
    await expect(page.getByText('Bob')).toBeVisible();
    await expect(page.getByText('bob@example.com')).toBeVisible();
    await page.getByRole('button', { name: /刷新/ }).click();
    await expect(page.getByText('KMARK')).toBeVisible();
  });

  test('错误提示', async ({ page }) => {
    await page.goto(`${base}/account/profile?wallet_address=err`);
    await expect(page.getByRole('heading', { name: '个人空间' })).toBeVisible();
    await expect(page.getByRole('alert')).toBeVisible();
  });
});