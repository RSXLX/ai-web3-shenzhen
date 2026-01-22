import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  // if (pathname === '/admin/login') return NextResponse.next()
  // const hasToken = !!request.cookies.get('admin_token')
  // if (!hasToken) {
  //   const url = request.nextUrl.clone()
  //   url.pathname = '/admin/login'
  //   url.search = ''
  //   return NextResponse.redirect(url)
  // }
  return NextResponse.next()
}

export const config = {
  matcher: ['/admin/:path*']
}