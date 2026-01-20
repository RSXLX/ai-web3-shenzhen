import type { NextRequest } from 'next/server';
import { getAuthHeaders } from '@/app/api/_utils/auth-headers';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080';
  const url = new URL(req.url);
  const addr = url.searchParams.get('wallet_address');
  const action = url.searchParams.get('action'); // 'connect' or 'disconnect'
  
  if (!addr) return new Response(JSON.stringify({ error: 'wallet_address required' }), { status: 400, headers: { 'content-type': 'application/json' } });
  if (!action) return new Response(JSON.stringify({ error: 'action required (connect/disconnect)' }), { status: 400, headers: { 'content-type': 'application/json' } });
  
  // For connection, we would redirect to Twitter OAuth
  if (action === 'connect') {
    // In a real implementation, this would redirect to Twitter OAuth
    // For now, we'll return a mock response
    return new Response(JSON.stringify({ 
      ok: true, 
      message: 'X连接流程已启动',
      redirectUrl: `https://twitter.com/oauth/authorize?redirect_uri=${encodeURIComponent(backend + '/api/v1/users/' + addr + '/social/twitter/callback')}` 
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  } else if (action === 'disconnect') {
    const auth = await getAuthHeaders();
    // if (!auth || Object.keys(auth).length === 0) {
    //   return new Response(JSON.stringify({ ok: false, error: 'unauthenticated' }), { status: 401, headers: { 'content-type': 'application/json' } });
    // }
    const resp = await fetch(`${backend}/api/v1/users/${addr}/social/twitter`, { method: 'DELETE', headers: { ...auth } });
    const ct = resp.headers.get('content-type') || '';
    const data = ct.includes('application/json') ? await resp.json() : { error: await resp.text() };
    return new Response(JSON.stringify(data), { status: resp.status, headers: { 'content-type': 'application/json' } });
  } else {
    return new Response(JSON.stringify({ error: 'Invalid action' }), { status: 400, headers: { 'content-type': 'application/json' } });
  }
}

export async function DELETE(req: NextRequest) {
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8080';
  const url = new URL(req.url);
  const addr = url.searchParams.get('wallet_address');
  
  if (!addr) return new Response(JSON.stringify({ error: 'wallet_address required' }), { status: 400, headers: { 'content-type': 'application/json' } });
  
  const auth = await getAuthHeaders();
  // if (!auth || Object.keys(auth).length === 0) {
  //   return new Response(JSON.stringify({ ok: false, error: 'unauthenticated' }), { status: 401, headers: { 'content-type': 'application/json' } });
  // }
  const resp = await fetch(`${backend}/api/v1/users/${addr}/social/twitter`, { method: 'DELETE', headers: { ...auth } });
  const ct = resp.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await resp.json() : { error: await resp.text() };
  return new Response(JSON.stringify(data), { status: resp.status, headers: { 'content-type': 'application/json' } });
}
