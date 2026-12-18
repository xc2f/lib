const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://lib.xc2f.com'
).replace(/\/+$/, '')

export const dynamic = 'force-static'

export function GET() {
  const body = [
    'User-agent: *',
    'Content-Signal: ai-train=no, search=yes, ai-input=yes',
    'Allow: /',
    'Disallow: /api/',
    '',
    `Host: ${SITE_URL}`,
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    '',
  ].join('\n')

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    },
  })
}
