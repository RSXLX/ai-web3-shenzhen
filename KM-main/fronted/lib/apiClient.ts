/* Lightweight fetch wrapper with:
 * - Base URL handling via NEXT_PUBLIC_API_BASE_URL
 * - Request/response debug logging (toggle by NEXT_PUBLIC_API_DEBUG)
 * - Timeout and cancellation via AbortController
 * - Deduplication of in-flight requests
 */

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

function buildUrl(path: string, query?: RequestOptions['query'], base?: string): string {
  const baseUrl = base ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? '';
  const isAbsolute = path.startsWith('http');
  // 仅将 /api/* 但不包含 /api/v1/* 视为前端本地路由
  const isFrontendApi = path.startsWith('/api/') && !path.startsWith('/api/v1/');
  const isBackendV1Path = path.startsWith('/api/v1/');
  let full = path;
  if (!isAbsolute) {
    if (isFrontendApi) {
      // 前端本地路由，保持同源
      full = path;
    } else if (isBackendV1Path) {
      // 浏览器环境下对 /api/v1/* 一律走同源，交由 Next.js rewrites 转发
      if (typeof window !== 'undefined') {
        full = path;
      } else {
        // SSR/脚本环境仍按后端基址直连
        const backendOrigin = baseUrl ? baseUrl.replace(/\/api\/v1\/?$/, '') : '';
        full = `${backendOrigin}${path}`;
      }
    } else {
      // 其他后端相对路径，直接拼接 BASE_URL
      full = `${baseUrl}${path}`;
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
  const auto = (process.env.NEXT_PUBLIC_API_AUTO_WALLET ?? 'true') === 'true'
  const wl = ['/api/positions', '/api/users/stats', '/api/user/profile', '/api/user/balance', '/api/leaderboard/user', '/api/positions/close', '/api/positions/claim']
  const shouldAuto = auto && wl.some(p => path.startsWith(p))
  if (shouldAuto) {
    const q = { ...(opts.query ?? {}) }
    if (!q['wallet_address']) {
      try {
        const sp = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : undefined
        const param = sp ? sp.get('wallet_address') : null
        const cached = typeof window !== 'undefined' ? (localStorage.getItem('unified_wallet_address') || null) : null
        q['wallet_address'] = param || cached || undefined
        opts.query = q
      } catch {}
    }
  }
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
  const timeoutMs = opts.timeoutMs ?? 10000;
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
            const wallet_address = typeof raw === 'object' ? (raw?.wallet_address as string) : (opts.body?.wallet_address as string);
            const trustHeaders = Object.fromEntries(Object.entries(headers).filter(([k]) => k.startsWith('x-trustline-')));
            emit('create-intent', { amount, currency, network, wallet_address });
            const intent = await request('POST', '/api/payments/x402/intents', { body: { amount, currency, network, wallet_address }, headers: trustHeaders, timeoutMs: 10000 });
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
