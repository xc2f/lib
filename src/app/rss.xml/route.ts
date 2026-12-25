import { buildRssXml } from '@/lib/rss'

export const revalidate = 300

export async function GET() {
  const xml = await buildRssXml({ limit: 50 })

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  })
}
