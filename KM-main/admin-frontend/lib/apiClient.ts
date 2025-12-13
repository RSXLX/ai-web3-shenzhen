/* Lightweight fetch wrapper with base URL handling, timeout, dedup, and cookie include */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'
export interface RequestOptions { baseUrl?: string; headers?: Record<string, string>; query?: Record<string, string | number | boolean | undefined | null>; body?: any; timeoutMs?: number; signal?: AbortSignal; dedupKey?: string; dedup?: boolean }
const inFlight = new Map<string, Promise<any>>()
function buildUrl(path: string, query?: RequestOptions['query'], base?: string): string {
  const baseUrl = (base ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080/api/v1').replace(/\/+$/, '')
  const isAbsolute = /^https?:\/\//.test(path)
  const backendOrigin = baseUrl ? baseUrl.replace(/\/api\/v1\/?$/, '') : ''
  let full = path
  if (!isAbsolute) {
    if (path.startsWith('/api/v1/')) full = `${backendOrigin}${path}`
    else if (path.startsWith('/api/')) full = `${backendOrigin}/api/v1/${path.slice(5)}`
    else full = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`
  }
  const url = new URL(full, typeof window !== 'undefined' ? window.location.origin : 'http://localhost')
  if (query) Object.entries(query).forEach(([k, v]) => { if (v !== undefined && v !== null) url.searchParams.set(k, String(v)) })
  return url.toString()
}
async function request(method: HttpMethod, path: string, opts: RequestOptions = {}) {
  const url = buildUrl(path, opts.query, opts.baseUrl)
  const headersSrc: Record<string,string> = { ...(opts.headers ?? {}) }
  const headers: Record<string,string> = {}
  Object.entries(headersSrc).forEach(([k, v]) => { headers[k.toLowerCase()] = v })
  if (!headers['accept']) headers['accept'] = 'application/json'
  const isWrite = method !== 'GET'
  if (isWrite && !headers['content-type']) headers['content-type'] = 'application/json'
  const controller = new AbortController()
  const timeoutMs = opts.timeoutMs ?? 10000
  const timeout = setTimeout(() => controller.abort(new DOMException('Timeout','AbortError')), timeoutMs)
  const signal = opts.signal ?? controller.signal
  const dedupDefault = method === 'GET'
  const dedupKey = opts.dedupKey ?? (opts.dedup ?? dedupDefault ? `${method}:${url}:${isWrite ? JSON.stringify(opts.body ?? {}) : ''}` : undefined)
  if (dedupKey && inFlight.has(dedupKey)) return inFlight.get(dedupKey)!
  const hdrsCanonical: Record<string,string> = {}
  Object.entries(headers).forEach(([k, v]) => { const canon = k==='content-type'?'Content-Type':k==='accept'?'Accept':k==='authorization'?'Authorization':k; hdrsCanonical[canon]=v })
  const p = fetch(url, { method, headers: hdrsCanonical, body: isWrite && opts.body!=null ? JSON.stringify(opts.body) : undefined, signal, cache: 'no-store', credentials: 'include' })
    .then(async (res) => { clearTimeout(timeout); const contentType = res.headers.get('Content-Type') || ''; const raw = contentType.includes('application/json') ? await res.json() : await res.text(); if (!res.ok) { const err = new Error(`HTTP ${res.status}: ${typeof raw==='string'?raw:raw?.error || res.statusText}`); (err as any).raw = raw; (err as any).status = res.status; throw err } return raw })
    .catch((err) => { clearTimeout(timeout); throw err })
    .finally(() => { if (dedupKey) inFlight.delete(dedupKey) })
  if (dedupKey) inFlight.set(dedupKey, p)
  return p
}
export const apiClient = { get: (path: string, opts?: RequestOptions) => request('GET', path, opts), post: (path: string, body?: any, opts?: RequestOptions) => request('POST', path, { ...(opts ?? {}), body }), put: (path: string, body?: any, opts?: RequestOptions) => request('PUT', path, { ...(opts ?? {}), body }), delete: (path: string, opts?: RequestOptions) => request('DELETE', path, opts), request }
export default apiClient
