export const markdownSourceHeader = 'x-lib-markdown-source'

export const CONTENT_SIGNAL_HEADER = 'ai-train=no, search=yes, ai-input=yes'

export const HOMEPAGE_LINK_HEADER = [
  '</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"',
  '</api-openapi.json>; rel="service-desc"; type="application/json"',
  '</api-reference.txt>; rel="service-doc"; type="text/plain"',
  '</llms.txt>; rel="describedby"; type="text/plain"',
  '</sitemap.xml>; rel="describedby"; type="application/xml"',
].join(', ')

export function acceptsMarkdown(accept: string | null): boolean {
  return Boolean(
    accept?.split(',').some((range) => {
      const [type, ...parameters] = range
        .split(';')
        .map((part) => part.trim().toLowerCase())
      if (type !== 'text/markdown') return false

      const quality = parameters.find((parameter) => /^q\s*=/.test(parameter))
      if (!quality) return true

      const value = Number(quality.split('=')[1])
      return value > 0 && value <= 1
    }),
  )
}

export function isMarkdownPage(pathname: string): boolean {
  try {
    const path = decodeURIComponent(pathname)
    return (
      path.startsWith('/') &&
      !/[.\\%?#]/.test(path) &&
      !/%2f/i.test(pathname) &&
      !path.includes('//') &&
      !/^\/(?:api|_next|_vercel)(?:\/|$)/i.test(path)
    )
  } catch {
    return false
  }
}

export function estimateMarkdownTokens(markdown: string): number {
  let cjkChars = 0
  for (let i = 0; i < markdown.length; i++) {
    const code = markdown.charCodeAt(i)
    if (
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0x3400 && code <= 0x4dbf) ||
      (code >= 0x3000 && code <= 0x303f) ||
      (code >= 0xff00 && code <= 0xffef)
    ) {
      cjkChars++
    }
  }
  const otherChars = markdown.length - cjkChars
  return Math.max(1, Math.ceil(cjkChars * 1.2 + otherChars / 4))
}
