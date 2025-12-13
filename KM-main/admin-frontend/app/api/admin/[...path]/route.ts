import type { NextRequest } from 'next/server'
export const runtime = 'nodejs'
function backendOrigin(): string { const base = process.env.NEXT_PUBLIC_API_BASE_URL || ''; const originFromApi = base ? base.replace(/\/?api\/v1\/?$/, '') : ''; return process.env.NEXT_PUBLIC_BACKEND_URL || originFromApi || 'http://localhost:8080' }
async function proxy(req: NextRequest, params: { path: string[] }, method: string) {
  const backend = backendOrigin()
  const sub = params.path.join('/')
  const url = `${backend}/api/v1/admin/${sub}${req.nextUrl.search}`
  const hdrs: HeadersInit = {}
  const auth = req.headers.get('authorization')
  const cookieToken = req.cookies.get('admin_token')?.value
  if (auth) (hdrs as any).authorization = auth
  else if (cookieToken) (hdrs as any).authorization = `Bearer ${cookieToken}`
  const ct = req.headers.get('content-type')
  if (ct) (hdrs as any)['content-type'] = ct
  let body: any = undefined
  if (method !== 'GET' && method !== 'DELETE') { try { body = await req.text() } catch {} }
  const resp = await fetch(url, { method, headers: hdrs, body })
  const contentType = (resp.headers.get('content-type') || '').toLowerCase()
  if (contentType.includes('application/json')) {
    const json = await resp.text()
    return new Response(json, { status: resp.status, headers: { 'content-type': 'application/json' } })
  } else {
    const txt = await resp.text()
    const payload = (() => {
      if (txt && txt.trim() === 'missing_bearer') return { success: false, error: { code: 'missing_bearer', message: '未登录或缺少凭证' } }
      return { success: false, error: { code: 'backend_text', message: txt || '服务返回非JSON' } }
    })()
    return new Response(JSON.stringify(payload), { status: resp.status || 500, headers: { 'content-type': 'application/json' } })
  }
}
export async function GET(req: NextRequest, { params }: { params: { path: string[] } }) { return proxy(req, params, 'GET') }
export async function POST(req: NextRequest, { params }: { params: { path: string[] } }) { return proxy(req, params, 'POST') }
export async function PUT(req: NextRequest, { params }: { params: { path: string[] } }) { return proxy(req, params, 'PUT') }
export async function DELETE(req: NextRequest, { params }: { params: { path: string[] } }) { return proxy(req, params, 'DELETE') }
export async function PATCH(req: NextRequest, { params }: { params: { path: string[] } }) { return proxy(req, params, 'PATCH') }
