import { getAllSeries, getPublishedEntries } from '@/lib/cms'
import { getDomainMeta } from '@/lib/domains'
import type { LibDomain, LibEntry, LibSeries } from '@/types/cms'

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://lib.xc2f.com'
).replace(/\/+$/, '')

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function toRfc822(dateStr?: string | null): string {
  const date = dateStr ? new Date(dateStr) : new Date()
  if (Number.isNaN(date.getTime())) {
    return new Date().toUTCString()
  }
  return date.toUTCString()
}

function resolveEntryUrl(
  entry: LibEntry,
  seriesSlugById: Map<string, string>,
): string | null {
  if (entry.entryType === 'tutorial') {
    const seriesSlug =
      entry.series && typeof entry.series === 'object'
        ? (entry.series as LibSeries).slug
        : entry.series !== null && entry.series !== undefined
          ? seriesSlugById.get(String(entry.series))
          : undefined

    if (!seriesSlug) return null
    return `${SITE_URL}/series/${seriesSlug}/${entry.slug}`
  }

  return `${SITE_URL}/articles/${entry.slug}`
}

export interface BuildRssOptions {
  domain?: LibDomain
  limit?: number
}

export async function buildRssXml(options: BuildRssOptions = {}): Promise<string> {
  const { domain, limit = 50 } = options
  const [seriesList, allEntries] = await Promise.all([
    getAllSeries({ domain, limit: 500 }),
    getPublishedEntries(200, { includeContent: false }),
  ])

  const seriesSlugById = new Map<string, string>()
  const seriesTitleById = new Map<string, string>()
  for (const s of seriesList) {
    seriesSlugById.set(String(s.id), s.slug)
    seriesTitleById.set(String(s.id), s.title)
  }

  const filtered = allEntries
    .filter((entry) => (!domain ? true : entry.domain === domain))
    .sort((a, b) => {
      const timeA = new Date(a.publishedAt || a.updatedAt || 0).getTime()
      const timeB = new Date(b.publishedAt || b.updatedAt || 0).getTime()
      return timeB - timeA
    })
    .slice(0, limit)

  const domainMeta = domain ? getDomainMeta(domain) : null
  const channelTitle = domainMeta
    ? `Lib 文库 · ${domainMeta.label}`
    : 'Lib 文库'
  const channelDescription = domainMeta
    ? `${domainMeta.label}（${domainMeta.enLabel}）：${domainMeta.description}`
    : '计算机、人工智能、图形学、数学与物理的中英双语技术文库。'
  const channelLink = domain ? `${SITE_URL}/topics/${domain}` : SITE_URL
  const selfUrl = domain
    ? `${SITE_URL}/topics/${domain}/rss.xml`
    : `${SITE_URL}/rss.xml`

  const lastBuildDate = toRfc822(
    filtered[0]?.publishedAt || filtered[0]?.updatedAt || new Date().toISOString(),
  )

  const itemsXml: string[] = []
  for (const entry of filtered) {
    const url = resolveEntryUrl(entry, seriesSlugById)
    if (!url) continue

    const entryDomain = getDomainMeta(entry.domain)
    const seriesTitle =
      entry.entryType === 'tutorial'
        ? entry.series && typeof entry.series === 'object'
          ? (entry.series as LibSeries).title
          : entry.series !== null && entry.series !== undefined
            ? seriesTitleById.get(String(entry.series))
            : undefined
        : undefined

    const title = seriesTitle ? `${seriesTitle} · ${entry.title}` : entry.title
    const descriptionParts: string[] = []
    if (entry.aiSummary?.tldr) {
      descriptionParts.push(entry.aiSummary.tldr)
    }
    if (
      entry.sourceMeta?.originalTitle &&
      entry.sourceMeta.originalTitle !== entry.title
    ) {
      descriptionParts.push(`原文标题：${entry.sourceMeta.originalTitle}`)
    }
    if (entry.sourceMeta?.author) {
      descriptionParts.push(`原作者：${entry.sourceMeta.author}`)
    }

    const description = descriptionParts.join(' — ')
    const pubDate = toRfc822(entry.publishedAt || entry.updatedAt)

    const categories = [entryDomain.label]
    if (entry.tags) {
      for (const tag of entry.tags.slice(0, 5)) {
        if (tag && !categories.includes(tag)) {
          categories.push(tag)
        }
      }
    }

    itemsXml.push(
      [
        '    <item>',
        `      <title>${escapeXml(title)}</title>`,
        `      <link>${escapeXml(url)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(url)}</guid>`,
        `      <pubDate>${pubDate}</pubDate>`,
        description
          ? `      <description>${escapeXml(description)}</description>`
          : '',
        ...categories.map((cat) => `      <category>${escapeXml(cat)}</category>`),
        '    </item>',
      ]
        .filter(Boolean)
        .join('\n'),
    )
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(channelTitle)}</title>`,
    `    <link>${escapeXml(channelLink)}</link>`,
    `    <description>${escapeXml(channelDescription)}</description>`,
    '    <language>zh-CN</language>',
    `    <lastBuildDate>${lastBuildDate}</lastBuildDate>`,
    `    <atom:link href="${escapeXml(selfUrl)}" rel="self" type="application/rss+xml" />`,
    ...itemsXml,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n')
}
