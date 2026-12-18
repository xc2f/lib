const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://lib.xc2f.com'
).replace(/\/+$/, '')

const PROFILE = 'https://www.rfc-editor.org/info/rfc9727'

const SERVICES = [
  { path: '/api/search', title: 'Lib Search API' },
  { path: '/api/annotations', title: 'Lib Public Annotations API' },
  { path: '/api/markdown', title: 'Lib Markdown Representation API' },
] as const

export const dynamic = 'force-static'

export function GET() {
  const url = (path: string) => new URL(path, SITE_URL).href

  const body = JSON.stringify(
    {
      linkset: SERVICES.map(({ path, title }) => ({
        anchor: url(path),
        'service-desc': [
          {
            href: url('/api-openapi.json'),
            type: 'application/json',
            title,
          },
        ],
        'service-doc': [
          {
            href: url('/api-reference.txt'),
            type: 'text/plain',
            title,
          },
        ],
        status: [
          {
            href: url('/api/health'),
            type: 'application/json',
          },
        ],
      })),
    },
    null,
    2,
  )

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': `application/linkset+json; profile="${PROFILE}"`,
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    },
  })
}
