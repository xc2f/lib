import type { NextRequest } from 'next/server'

import {
  acceptsMarkdown,
  CONTENT_SIGNAL_HEADER,
  estimateMarkdownTokens,
  HOMEPAGE_LINK_HEADER,
  isMarkdownPage,
  markdownSourceHeader,
} from '@/lib/markdownNegotiation'
import { renderPageMarkdown } from '@/lib/renderMarkdown'

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://lib.xc2f.com'
).replace(/\/+$/, '')

async function serveMarkdown(request: NextRequest) {
  const baseHeaders = new Headers({
    Vary: 'Accept',
    'Content-Signal': CONTENT_SIGNAL_HEADER,
  })

  const page =
    request.headers.get(markdownSourceHeader) ??
    request.nextUrl.searchParams.get('page')

  if (!page || !acceptsMarkdown(request.headers.get('Accept'))) {
    baseHeaders.set('Cache-Control', 'private, no-store')
    return new Response(null, { status: 404, headers: baseHeaders })
  }

  let parsed: URL
  try {
    parsed = new URL(page, SITE_URL)
  } catch {
    baseHeaders.set('Cache-Control', 'private, no-store')
    return new Response(null, { status: 404, headers: baseHeaders })
  }

  if (parsed.origin !== new URL(SITE_URL).origin || !isMarkdownPage(parsed.pathname)) {
    baseHeaders.set('Cache-Control', 'private, no-store')
    return new Response(null, { status: 404, headers: baseHeaders })
  }

  const { status, markdown } = await renderPageMarkdown(
    parsed.pathname,
    parsed.searchParams,
    SITE_URL,
  )

  baseHeaders.set('Content-Type', 'text/markdown; charset=utf-8')
  baseHeaders.set('X-Markdown-Tokens', String(estimateMarkdownTokens(markdown)))
  if (parsed.pathname === '/') {
    baseHeaders.append('Link', HOMEPAGE_LINK_HEADER)
  }
  baseHeaders.set(
    'Cache-Control',
    status === 200 ? 'public, max-age=60, s-maxage=300' : 'private, no-store',
  )

  if (request.method === 'HEAD') {
    return new Response(null, { status, headers: baseHeaders })
  }

  return new Response(markdown, { status, headers: baseHeaders })
}

export { serveMarkdown as GET, serveMarkdown as HEAD }
