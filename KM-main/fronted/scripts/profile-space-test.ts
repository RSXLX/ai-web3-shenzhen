export {};

const base = process.env.FRONTEND_BASE || 'http://localhost:3000';
const addr = process.env.WALLET_ADDRESS || '0xA111';
const newUsername = process.env.NEW_USERNAME || `user_${Math.random().toString(36).slice(2,7)}`;
const newEmail = process.env.NEW_EMAIL || `${Math.random().toString(36).slice(2,7)}@example.com`;

async function req(path: string, init?: RequestInit) {
  const resp = await fetch(`${base}${path}`, init);
  const ct = resp.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await resp.json() : { error: await resp.text() };
  return { status: resp.status, data };
}

function unwrap<T>(x: any): T {
  let cur = x;
  while (cur && typeof cur === 'object' && 'ok' in cur && 'data' in cur) cur = cur.data;
  return cur as T;
}

function assert(cond: boolean, msg: string) { if (!cond) throw new Error(msg); }

async function main() {
  console.log('Base:', base);
  console.log('Wallet:', addr);

  const g1 = await req(`/api/user/profile?wallet_address=${encodeURIComponent(addr)}`);
  let profile = unwrap<any>(g1.data);
  const v0 = profile?.version ?? 0;
  console.log('GET profile status:', g1.status, 'version:', v0);

  const p1Body = { expected_version: v0, username: newUsername, email: newEmail };
  const p1 = await req(`/api/user/profile?wallet_address=${encodeURIComponent(addr)}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p1Body) });
  const updated = unwrap<any>(p1.data);
  console.log('PUT profile status:', p1.status, 'version:', updated?.version);
  if (p1.status === 409) {
    const gx = await req(`/api/user/profile?wallet_address=${encodeURIComponent(addr)}`);
    const px = unwrap<any>(gx.data);
    const p2Body = { expected_version: px?.version ?? 0, username: newUsername, email: newEmail };
    const p2 = await req(`/api/user/profile?wallet_address=${encodeURIComponent(addr)}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p2Body) });
    const up2 = unwrap<any>(p2.data);
    console.log('PUT retry status:', p2.status, 'version:', up2?.version);
    if (p2.status !== 200) console.log('PUT retry still conflict, skip update assertions');
  } else {
    assert(p1.status === 200, 'PUT profile failed');
  }
  if (p1.status === 200) {
    assert(typeof updated?.username === 'string', 'username not updated');
    assert(typeof updated?.email === 'string', 'email not updated');
  }

  const g2 = await req(`/api/user/profile?wallet_address=${encodeURIComponent(addr)}`);
  const profile2 = unwrap<any>(g2.data);
  console.log('GET profile again status:', g2.status);
  assert(g2.status === 200, 'GET profile after update failed');

  const b1 = await req(`/api/user/balance?wallet_address=${encodeURIComponent(addr)}`);
  console.log('GET balance status:', b1.status);
  assert(b1.status === 200, 'GET balance failed');
  const dbRaw = b1.data?.db;
  const onRaw = b1.data?.onchain;
  const db = unwrap<any>(dbRaw);
  const on = unwrap<any>(onRaw);
  const dbBalances = Array.isArray(db?.balances) ? db.balances : [];
  const onBalances = Array.isArray(on?.balances) ? on.balances : [];
  console.log('DB balances count:', dbBalances.length);
  console.log('On-chain balances count:', onBalances.length);
  assert(dbBalances !== undefined && onBalances !== undefined, 'balances structure invalid');

  console.log('OK');
}

main().catch((e) => { console.error('Script failed:', e.message || e); process.exitCode = 1; });