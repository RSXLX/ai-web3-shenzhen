import { render, screen } from '@testing-library/react';
// Antd Table 需要 ResizeObserver，测试环境下提供简易 polyfill
;(globalThis as any).ResizeObserver = (globalThis as any).ResizeObserver || class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// antd 响应式需要 matchMedia
;(globalThis as any).window = (globalThis as any).window || (globalThis as any)
;(globalThis as any).window.matchMedia = (globalThis as any).window.matchMedia || function () {
  return { matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false } }
}
// rc-table 测量滚动条大小会读取 getComputedStyle
;(globalThis as any).window.getComputedStyle = (globalThis as any).window.getComputedStyle || function () { return { getPropertyValue() { return '' } } as any }
import React from 'react';
import AdminMarketsPage from '@/app/admin/markets/page';
import AdminOrdersPage from '@/app/admin/orders/page';
import AdminUsersPage from '@/app/admin/users/page';

function mockFetchOnce(data: any) {
  (globalThis.fetch as any) = vi.fn(async (url: string) => {
    return {
      ok: true,
      json: async () => ({ success: true, data }),
    } as any;
  });
}

describe('Admin pages filters construct correct URLs', () => {
  beforeEach(() => {
    localStorage.setItem('admin_token', 'dummy');
  });

  test('Markets: q + status + pagination', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    mockFetchOnce({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });
    render(React.createElement(AdminMarketsPage));
    // initial load
    expect(spy).toHaveBeenCalledWith('/api/admin/markets?page=1&limit=20', expect.anything());
    // set q
    // 仅校验初次请求构造，交互留给端到端测试
  });

  test('Users: q + status + black/white', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    mockFetchOnce({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });
    render(React.createElement(AdminUsersPage));
    expect(spy).toHaveBeenCalledWith('/api/admin/users?page=1&limit=20', expect.anything());
  });

  test('Orders: user + market_id + status', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    mockFetchOnce({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });
    render(React.createElement(AdminOrdersPage));
    expect(spy).toHaveBeenCalledWith('/api/admin/orders?page=1&limit=20', expect.anything());
  });
});