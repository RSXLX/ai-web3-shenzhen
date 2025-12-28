import axios from 'axios';

async function main() {
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080';
  const email = process.env.ADMIN_EMAIL || 'admin@kmarket.local';
  const password = process.env.ADMIN_PASSWORD || 'admin123';

  const login = await axios.post(`${backend}/api/v1/admin/auth/login`, { email, password });
  const token = login.data?.data?.token as string;
  if (!token) throw new Error('login failed');
  const headers = { authorization: `Bearer ${token}` };

  const cases = [
    { name: 'markets list', url: `${backend}/api/v1/admin/markets?page=1&limit=20&status=active&q=NBA` },
    { name: 'orders list', url: `${backend}/api/v1/admin/orders?page=1&limit=20&status=open` },
    { name: 'users list', url: `${backend}/api/v1/admin/users?page=1&limit=20&status=active&blacklisted=false&whitelisted=false&q=admin` },
  ];

  for (const c of cases) {
    const t0 = Date.now();
    const resp = await axios.get(c.url, { headers });
    const ms = Date.now() - t0;
    console.log(`${c.name}: ${ms}ms, ok=${resp.status}`);
  }

  // 简单并发压力（每接口并发 5 次）
  for (const c of cases) {
    const t0 = Date.now();
    await Promise.all(Array.from({ length: 5 }).map(() => axios.get(c.url, { headers })));
    const ms = Date.now() - t0;
    console.log(`${c.name} concurrent x5: ${ms}ms`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });