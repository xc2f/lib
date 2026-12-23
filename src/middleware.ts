import { type NextRequest, NextResponse } from 'next/server'

import {
  acceptsMarkdown,
  HOMEPAGE_LINK_HEADER,
  isMarkdownPage,
  markdownSourceHeader,
} from '@/lib/markdownNegotiation'

const PAGE_VARY_HEADER =
  'Accept, RSC, Next-Router-State-Tree, Next-Router-Prefetch, Next-Router-Segment-Prefetch'

// Prevent browsers (notably iOS Safari / standalone Home Screen PWAs) from
// serving stale HTML via Next.js's default `stale-while-revalidate` ISR header
// after a new deployment replaces hashed `/_next/static/css/*` assets.
const PAGE_CACHE_CONTROL = 'no-cache, max-age=0, must-revalidate'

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
    res.headers.set('Vary', PAGE_VARY_HEADER)
    if (req.method === 'GET' || req.method === 'HEAD') {
      res.headers.set('Cache-Control', PAGE_CACHE_CONTROL)
    }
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
