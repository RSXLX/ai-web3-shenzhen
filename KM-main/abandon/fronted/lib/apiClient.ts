/* Lightweight fetch wrapper with:
 * - Base URL handling via NEXT_PUBLIC_API_BASE_URL
 * - Request/response debug logging (toggle by NEXT_PUBLIC_API_DEBUG)
 * - Timeout and cancellation via AbortController
 * - Deduplication of in-flight requests
 * - 401 auto re-login with SIWE
 */

import { siweLogin, clearAuth } from './siwe'

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';

export interface RequestOptions {
  baseUrl?: string; // default from env
  headers?: Record<string, string>;
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: any;
  timeoutMs?: number; // default 10000
  signal?: AbortSignal;
  dedupKey?: string; // if provided, dedup on this key
  dedup?: boolean; // default true for GET
}

const inFlight = new Map<string, Promise<any>>();

// 401 auto re-login state
let isReLoginInProgress = false
let reLoginPromise: Promise<boolean> | null = null

/**
 * Get current wallet address and chainId from window.ethereum
 */
async function getWalletInfo(): Promise<{ address: string; chainId: number } | null> {
  if (typeof window === 'undefined') return null
  const w = (globalThis as any).ethereum
  if (!w) return null
  try {
    const accounts = await w.request({ method: 'eth_accounts' })
    const chainIdHex = await w.request({ method: 'eth_chainId' })
    if (accounts?.[0]) {
      return { address: accounts[0], chainId: parseInt(chainIdHex, 16) }
    }
  } catch {}
  return null
}

/**
 * Attempt to re-login with SIWE when 401 is encountered
 * Uses singleton pattern to prevent multiple concurrent re-login attempts
 */
async function attemptReLogin(): Promise<boolean> {
  if (isReLoginInProgress && reLoginPromise) {
    return reLoginPromise
  }

  isReLoginInProgress = true
  reLoginPromise = (async () => {
    try {
      const walletInfo = await getWalletInfo()
      if (!walletInfo) {
        console.warn('[api] 401: No wallet connected, cannot re-login')
        clearAuth()
        return false
      }

      console.log('[api] 401: Attempting SIWE re-login...')
      const success = await siweLogin(walletInfo.address, walletInfo.chainId)
      if (success) {
        console.log('[api] 401: Re-login successful')
        return true
      } else {
        console.warn('[api] 401: Re-login failed')
        clearAuth()
        return false
      }
    } catch (err) {
      console.error('[api] 401: Re-login error', err)
      clearAuth()
      return false
    } finally {
      isReLoginInProgress = false
      reLoginPromise = null
    }
  })()

  return reLoginPromise
}

function buildUrl(path: string, query?: RequestOptions['query'], base?: string): string {
  const baseUrl = (base ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080/api/v1').replace(/\/+$/, '');
  const isAbsolute = /^https?:\/\//.test(path);
  const backendOrigin = baseUrl ? baseUrl.replace(/\/api\/v1\/?$/, '') : '';
  const preferRelative = (process.env.NEXT_PUBLIC_API_PREFER_RELATIVE ?? 'true') === 'true';
  let full = path;
  if (!isAbsolute) {
    if (path.startsWith('/api/wallpaper')) {
      full = `${backendOrigin}${path}`;
    } else if (path.startsWith('/api/v1/')) {
      full = preferRelative ? path : `${backendOrigin}${path}`;
    } else if (path.startsWith('/api/')) {
      const rest = path.slice(5);
      const v1 = `/api/v1/${rest}`;
      full = preferRelative ? v1 : `${backendOrigin}${v1}`;
    } else if (/\/api\/v1\/?$/.test(baseUrl)) {
      const p = `${'/api/v1'}${path.startsWith('/') ? path : `/${path}`}`;
      full = preferRelative ? p : `${backendOrigin}${p}`;
    } else {
      full = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
    }
  }
  const url = new URL(full, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
  if (query) {
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    });
  }
  return url.toString();
}

function logDebug(title: string, obj: any) {
  const debug = (process.env.NEXT_PUBLIC_API_DEBUG ?? 'false') === 'true';
  if (!debug) return;
  try {
    console.groupCollapsed(`[api] ${title}`);
    console.log(obj);
    console.groupEnd();
  } catch {}
}

async function request(method: HttpMethod, path: string, opts: RequestOptions = {}) {
  const debug = (process.env.NEXT_PUBLIC_API_DEBUG ?? 'false') === 'true';
  const emit = (phase: string, detail: any) => {
    try {
      logDebug(`x402:${phase}`, detail);
      if (typeof window !== 'undefined' && debug) {
        const evt = new CustomEvent('x402-log', { detail: { ts: Date.now(), phase, ...detail } });
        window.dispatchEvent(evt);
      }
    } catch {}
  };
  // 地址来源统一为后端 SIWE 解析：移除钱包地址的自动拼接与 localStorage 引用
  const url = buildUrl(path, opts.query, opts.baseUrl);
  const headersSrc: Record<string, string> = { ...(opts.headers ?? {}) };
  const headers: Record<string, string> = {};
  // Normalize header keys to avoid duplicates (case-insensitive)
  Object.entries(headersSrc).forEach(([k, v]) => { headers[k.toLowerCase()] = v; });
  // Default Accept
  if (!headers['accept']) headers['accept'] = 'application/json';
  // Default JSON headers for write methods
  const isWrite = method !== 'GET';
  if (isWrite && !headers['content-type']) headers['content-type'] = 'application/json';
  // Authorization passthrough via env if present
  const token = process.env.NEXT_PUBLIC_API_TOKEN;
  if (token && !headers['authorization']) headers['authorization'] = `Bearer ${token}`;
  

  const controller = new AbortController();
  const timeoutMs = opts.timeoutMs ?? Number(process.env.NEXT_PUBLIC_API_TIMEOUT_MS ?? 10000);
  const timeout = setTimeout(() => controller.abort(new DOMException('Timeout', 'AbortError')), timeoutMs);
  const signal = opts.signal ?? controller.signal;

  const dedupDefault = method === 'GET';
  const dedupKey = opts.dedupKey ?? (opts.dedup ?? dedupDefault ? `${method}:${url}:${isWrite ? JSON.stringify(opts.body ?? {}) : ''}` : undefined);
  if (dedupKey && inFlight.has(dedupKey)) {
    return inFlight.get(dedupKey)!;
  }

  // Rebuild headers with canonical casing for fetch
  const hdrsCanonical: Record<string, string> = {};
  Object.entries(headers).forEach(([k, v]) => {
    const canon = k === 'content-type' ? 'Content-Type' : k === 'accept' ? 'Accept' : k === 'authorization' ? 'Authorization' : k;
    hdrsCanonical[canon] = v;
  });
  logDebug('request', { method, url, headers: hdrsCanonical, body: opts.body });
  const attempt = async (): Promise<any> => fetch(url, {
    method,
    headers: hdrsCanonical,
    body: isWrite && opts.body != null ? JSON.stringify(opts.body) : undefined,
    signal,
    cache: 'no-store',
    credentials: 'include',
  })
    .then(async (res) => {
      clearTimeout(timeout);
      const contentType = res.headers.get('Content-Type') || '';
      let raw: any = null;
      try {
        raw = contentType.includes('application/json') ? await res.json() : await res.text();
      } catch (e) {
        // noop
      }
      logDebug('response', { url, status: res.status, headers: Object.fromEntries(res.headers.entries()), raw });
      if (!res.ok) {
        if (res.status === 402 && !headers['x-no-402-auto']) {
          try {
            const amount = typeof raw === 'object' ? (Number(raw?.amount) || Number(opts.body?.amount)) : Number(opts.body?.amount);
            const currency = (typeof raw === 'object' && raw?.currency) ? String(raw?.currency) : (opts.body?.currency ?? 'KMARK');
            const network = typeof raw === 'object' ? (raw?.network as string) : (opts.body?.network as string);
            const trustHeaders = Object.fromEntries(Object.entries(headers).filter(([k]) => k.startsWith('x-trustline-')));
            emit('create-intent', { amount, currency, network });
            const intent = await request('POST', '/api/payments/x402/intents', { body: { amount, currency, network }, headers: trustHeaders, timeoutMs: 10000 });
            const intentId = intent?.intent_id || intent?.data?.intent_id;
            const started = Date.now();
            let succeeded = false;
            let attempt = 0;
            const pollTotal = Number(process.env.NEXT_PUBLIC_X402_POLL_MS || 120000);
            const pollInterval = Number(process.env.NEXT_PUBLIC_X402_POLL_INTERVAL_MS || 5000);
            while (Date.now() - started < pollTotal) {
              await new Promise((r) => setTimeout(r, pollInterval));
              attempt += 1;
              const st = await request('GET', '/api/payments/x402/status', { query: { intent_id: intentId }, headers: trustHeaders, timeoutMs: 8000 });
              const status = st?.status || st?.data?.status || 'pending';
              emit('poll-status', { attempt, intent_id: intentId, status });
              if (status === 'succeeded') { succeeded = true; break; }
              if (status === 'failed' || status === 'canceled' || status === 'cancelled') {
                emit('error', { where: 'poll-status', intent_id: intentId, status });
                throw new Error('支付失败或已取消');
              }
              // 允许以下状态继续轮询
              if (status === 'pending' || status === 'processing' || status === 'requires_action') {
                continue;
              }
            }
            if (!succeeded) {
              emit('error', { where: 'timeout', intent_id: intentId });
              throw new Error('支付未完成超时');
            }
            emit('succeeded', { intent_id: intentId });
            headers['x-payment'] = intentId;
            const hdrsRetryCanonical: Record<string, string> = {};
            Object.entries(headers).forEach(([k, v]) => {
              const canon = k === 'content-type' ? 'Content-Type' : k === 'accept' ? 'Accept' : k === 'authorization' ? 'Authorization' : k === 'x-payment' ? 'X-PAYMENT' : k;
              hdrsRetryCanonical[canon] = v;
            });
            emit('retry', { url, intent_id: intentId });
            const retry = await fetch(url, {
              method,
              headers: hdrsRetryCanonical,
              body: isWrite && opts.body != null ? JSON.stringify(opts.body) : undefined,
              signal,
              cache: 'no-store',
            });
            const ct2 = retry.headers.get('Content-Type') || '';
            const raw2 = ct2.includes('application/json') ? await retry.json() : await retry.text();
            if (!retry.ok) {
              emit('error', { where: 'retry', intent_id: intentId, status: retry.status });
              const err2 = new Error(`HTTP ${retry.status}: ${typeof raw2 === 'string' ? raw2 : raw2?.error || retry.statusText}`);
              (err2 as any).raw = raw2;
              (err2 as any).status = retry.status;
              throw err2;
            }
            return raw2;
          } catch (payErr) {
            emit('error', { where: '402-flow', message: (payErr as any)?.message || String(payErr) });
            const err = new Error(`402 flow failed: ${(payErr as any)?.message || payErr}`);
            (err as any).raw = raw;
            (err as any).status = 402;
            throw err;
          }
        }
        // 401 Unauthorized: attempt SIWE re-login and retry once
        if (res.status === 401 && !headers['x-no-401-auto'] && typeof window !== 'undefined') {
          try {
            logDebug('401-detected', { url, attempting: 'auto-relogin' });
            console.log('[api] 401 detected, document.cookie BEFORE re-login:', document.cookie);
            const reLoginSuccess = await attemptReLogin();
            console.log('[api] Re-login result:', reLoginSuccess, 'document.cookie AFTER:', document.cookie);
            if (reLoginSuccess) {
              logDebug('401-relogin-success', { url, retrying: true });
              // 小延迟确保 Cookie 已被浏览器处理
              await new Promise(resolve => setTimeout(resolve, 100));
              console.log('[api] After 100ms delay, document.cookie:', document.cookie);
              // Retry the original request after successful re-login
              // The new JWT cookie will be automatically included by browser
              const retryRes = await fetch(url, {
                method,
                headers: hdrsCanonical,
                body: isWrite && opts.body != null ? JSON.stringify(opts.body) : undefined,
                signal,
                cache: 'no-store',
                credentials: 'include',
              });
              const retryCt = retryRes.headers.get('Content-Type') || '';
              const retryRaw = retryCt.includes('application/json') ? await retryRes.json() : await retryRes.text();
              logDebug('401-retry-response', { url, status: retryRes.status });
              if (!retryRes.ok) {
                const retryErr = new Error(`HTTP ${retryRes.status}: ${typeof retryRaw === 'string' ? retryRaw : retryRaw?.error || retryRes.statusText}`);
                (retryErr as any).raw = retryRaw;
                (retryErr as any).status = retryRes.status;
                throw retryErr;
              }
              return retryRaw;
            }
          } catch (reLoginErr) {
            logDebug('401-relogin-failed', { url, error: (reLoginErr as any)?.message });
            // Fall through to throw original 401 error
          }
        }
        const err = new Error(`HTTP ${res.status}: ${typeof raw === 'string' ? raw : raw?.error || res.statusText}`);
        (err as any).raw = raw;
        (err as any).status = res.status;
        throw err;
      }
      return raw;
    })
    .catch((err) => {
      clearTimeout(timeout);
      console.error('[api] error', { method, url, err });
      throw err;
    })
    .finally(() => {
      if (dedupKey) inFlight.delete(dedupKey);
    });
  const p = attempt();
  if (dedupKey) inFlight.set(dedupKey, p);
  return p;
}

export const apiClient = {
  get: (path: string, opts?: RequestOptions) => request('GET', path, opts),
  post: (path: string, body?: any, opts?: RequestOptions) => request('POST', path, { ...(opts ?? {}), body }),
  put: (path: string, body?: any, opts?: RequestOptions) => request('PUT', path, { ...(opts ?? {}), body }),
  delete: (path: string, opts?: RequestOptions) => request('DELETE', path, opts),
  request,
};

export default apiClient;
