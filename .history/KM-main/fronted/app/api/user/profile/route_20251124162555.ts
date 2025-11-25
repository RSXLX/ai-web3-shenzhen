import type { NextRequest } from 'next/server';
import { getAuthHeaders } from '@/app/api/_utils/auth-headers';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080';
  const url = new URL(req.url);
  const addr = url.searchParams.get('wallet_address');
  if (!addr) return new Response(JSON.stringify({ error: 'wallet_address required' }), { status: 400, headers: { 'content-type': 'application/json' } });
  const auth = await getAuthHeaders();
  const resp = await fetch(`${backend}/api/v1/users/${addr}/profile`, { headers: { ...auth } });
  const ct = resp.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await resp.json() : { error: await resp.text() };
  if (resp.status === 404) {
    return new Response(JSON.stringify({ ok: true, data: null }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  return new Response(JSON.stringify(data), { status: resp.status, headers: { 'content-type': 'application/json' } });
}

export async function PUT(req: NextRequest) {
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080';
  const url = new URL(req.url);
  const addr = url.searchParams.get('wallet_address');
  if (!addr) return new Response(JSON.stringify({ error: 'wallet_address required' }), { status: 400, headers: { 'content-type': 'application/json' } });
  const body = await req.json();
  const auth = await getAuthHeaders();
  // if (!auth || Object.keys(auth).length === 0) {
  //   return new Response(JSON.stringify({ ok: false, error: 'unauthenticated' }), { status: 401, headers: { 'content-type': 'application/json' } });
  // }
  const resp = await fetch(`${backend}/api/v1/users/${addr}/profile`, { method: 'PUT', headers: { 'content-type': 'application/json', ...auth }, body: JSON.stringify(body) });
  const ct = resp.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await resp.json() : { error: await resp.text() };
  return new Response(JSON.stringify(data), { status: resp.status, headers: { 'content-type': 'application/json' } });
}