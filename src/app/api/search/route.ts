import { NextResponse, type NextRequest } from 'next/server'

import { getAllSeries, getPublishedEntries, searchLibCms } from '@/lib/cms'
import type {
  CmsSearchResultItem,
  EntryType,
  LibDomain,
  LibEntry,
  LibSeries,
} from '@/types/cms'

export interface SearchResultItem {
  id: string
  kind: 'article' | 'chapter' | 'series' | 'glossary'
  title: string
  subtitle?: string
  domain: LibDomain
  href: string
  snippet?: string
  badge?: string
}

const VALID_DOMAINS = new Set<LibDomain>(['cs', 'ai', 'graphics', 'math', 'physics'])
const VALID_ENTRY_TYPES = new Set<EntryType>(['article', 'tutorial'])

function resolveSeriesSlug(series: LibEntry['series']): string | null {
  if (!series || typeof series !== 'object') return null
  return (series as LibSeries).slug ?? null
}

function mapCmsSearchItem(item: CmsSearchResultItem): SearchResultItem {
  if (item.type === 'series') {
    return {
      id: `series-${item.id}`,
      kind: 'series',
      title: item.title,
      subtitle: item.snippet || undefined,
      domain: item.domain,
      href: `/series/${item.slug}`,
      badge: item.seriesType === 'tutorial' ? '教程' : '合集',
    }
  }

  if (item.type === 'glossary') {
    return {
      id: `glossary-${item.id}`,
      kind: 'glossary',
      title: `${item.enTerm} → ${item.zhTerm}`,
      subtitle: item.shortDefinition || undefined,
      domain: item.domain,
      href: `/glossary?domain=${item.domain}&q=${encodeURIComponent(item.enTerm)}`,
      badge: item.keepOriginal ? '保留英文' : '术语',
    }
  }

  const baseHref =
    item.entryType === 'tutorial' && item.series?.slug
      ? `/series/${item.series.slug}/${item.slug}`
      : `/articles/${item.slug}`
  const anchorSuffix =
    item.matchedAnchor &&
    (item.matchedField === 'heading' ||
      item.matchedField === 'content' ||
      item.matchedField === 'code')
      ? `#${item.matchedAnchor}`
      : ''

  return {
    id: `entry-${item.id}`,
    kind: item.entryType === 'tutorial' ? 'chapter' : 'article',
    title: item.title,
    subtitle: item.originalTitle || undefined,
    domain: item.domain,
    href: `${baseHref}${anchorSuffix}`,
    snippet: item.snippet || undefined,
    badge: item.readingTime ? `${item.readingTime} min` : undefined,
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const q = searchParams.get('q')?.trim() ?? ''

  if (!q) {
    // Return lightweight quick suggestions when search input is empty
    const [seriesList, entries] = await Promise.all([
      getAllSeries({ limit: 3 }),
      getPublishedEntries(5, { includeContent: false }),
    ])

    const results: SearchResultItem[] = [
      ...seriesList.slice(0, 3).map((s) => ({
        id: `series-${s.id}`,
        kind: 'series' as const,
        title: s.title,
        subtitle: s.description?.slice(0, 80) || undefined,
        domain: s.domain,
        href: `/series/${s.slug}`,
        badge: s.seriesType === 'tutorial' ? '教程' : '合集',
      })),
      ...entries.slice(0, 5).map((e) => {
        const sSlug = resolveSeriesSlug(e.series)
        const href =
          e.entryType === 'tutorial' && sSlug
            ? `/series/${sSlug}/${e.slug}`
            : `/articles/${e.slug}`
        return {
          id: `entry-${e.id}`,
          kind: e.entryType === 'tutorial' ? ('chapter' as const) : ('article' as const),
          title: e.title,
          subtitle: e.sourceMeta?.originalTitle || undefined,
          domain: e.domain,
          href,
          badge: e.readingTime ? `${e.readingTime} min` : undefined,
        }
      }),
    ]

    return NextResponse.json({ results })
  }

  const rawDomain = searchParams.get('domain')?.trim()
  const domain =
    rawDomain && VALID_DOMAINS.has(rawDomain as LibDomain)
      ? (rawDomain as LibDomain)
      : undefined

  const rawEntryType = searchParams.get('entryType')?.trim()
  const entryType =
    rawEntryType && VALID_ENTRY_TYPES.has(rawEntryType as EntryType)
      ? (rawEntryType as EntryType)
      : undefined

  const type = searchParams.get('type')?.trim() || undefined
  const series = searchParams.get('series')?.trim() || undefined
  const rawLimit = Number.parseInt(searchParams.get('limit') ?? '', 10)
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 50) : 18
  const rawPage = Number.parseInt(searchParams.get('page') ?? '', 10)
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1

  const cmsRes = await searchLibCms({
    q,
    type,
    domain,
    entryType,
    series,
    limit,
    page,
  })

  if (!cmsRes) {
    return NextResponse.json({
      results: [],
      total: 0,
      counts: { entries: 0, series: 0, glossary: 0 },
    })
  }

  return NextResponse.json({
    results: cmsRes.items.map(mapCmsSearchItem),
    total: cmsRes.total,
    counts: cmsRes.counts,
  })
}
