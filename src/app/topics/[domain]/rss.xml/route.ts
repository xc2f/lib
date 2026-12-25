import { isValidDomain } from '@/lib/domains'
import { buildRssXml } from '@/lib/rss'

export const revalidate = 300

export async function GET(
  _req: Request,
  context: { params: Promise<{ domain: string }> },
) {
  const { domain } = await context.params
  if (!isValidDomain(domain)) {
    return new Response('Not Found', { status: 404 })
  }

  const xml = await buildRssXml({ domain, limit: 50 })

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  })
}
