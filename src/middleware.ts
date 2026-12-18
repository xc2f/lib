import { type NextRequest, NextResponse } from 'next/server'

import {
  acceptsMarkdown,
  HOMEPAGE_LINK_HEADER,
  isMarkdownPage,
  markdownSourceHeader,
} from '@/lib/markdownNegotiation'

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl
  if (!isMarkdownPage(pathname)) {
    return NextResponse.next()
  }

  if (
    (req.method !== 'GET' && req.method !== 'HEAD') ||
    req.headers.has('RSC') ||
    !acceptsMarkdown(req.headers.get('Accept'))
  ) {
    const res = NextResponse.next()
    res.headers.append('Vary', 'Accept')
    if (pathname === '/') {
      res.headers.append('Link', HOMEPAGE_LINK_HEADER)
    }
    return res
  }

  const target = req.nextUrl.clone()
  target.pathname = '/api/markdown'
  target.search = ''

  const headers = new Headers(req.headers)
  headers.set(markdownSourceHeader, pathname + search)
  return NextResponse.rewrite(target, { request: { headers } })
}

export const config = {
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
}
