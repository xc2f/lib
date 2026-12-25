import { NextResponse, type NextRequest } from 'next/server'

import { getAllSeries, getArticles, searchLibCms } from '@/lib/cms'
import type {
  CmsSearchEntryResult,
  CmsSearchResultItem,
  EntryType,
  LibDomain,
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
  seriesTitle?: string
  matchedField?: CmsSearchEntryResult['matchedField']
}

const VALID_DOMAINS = new Set<LibDomain>(['cs', 'ai', 'graphics', 'math', 'physics'])
const SEARCH_CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
}
const VALID_ENTRY_TYPES = new Set<EntryType>(['article', 'tutorial'])

function deduplicateByHref(items: SearchResultItem[]): SearchResultItem[] {
  const seen = new Set<string>()
  const unique: SearchResultItem[] = []
  for (const item of items) {
    if (seen.has(item.href)) continue
    seen.add(item.href)
    unique.push(item)
  }
  return unique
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
      title: `${item.enTerm} · ${item.zhTerm}`,
      subtitle: item.shortDefinition || undefined,
      domain: item.domain,
      href: `/glossary?domain=${item.domain}&q=${encodeURIComponent(item.enTerm)}`,
      badge: item.keepOriginal ? '保留原文' : '术语',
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
    seriesTitle: item.series?.title || undefined,
    matchedField: item.matchedField,
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const q = searchParams.get('q')?.trim() ?? ''

  if (!q) {
    // Return curated, unambiguous quick suggestions (series + standalone articles)
    const [seriesList, articles] = await Promise.all([
      getAllSeries({ limit: 4 }),
      getArticles({ limit: 4 }),
    ])

    const results = deduplicateByHref([
      ...seriesList.slice(0, 4).map((s) => ({
        id: `series-${s.id}`,
        kind: 'series' as const,
        title: s.title,
        domain: s.domain,
        href: `/series/${s.slug}`,
        badge: s.seriesType === 'tutorial' ? '教程' : '合集',
      })),
      ...articles.slice(0, 4).map((e) => ({
        id: `entry-${e.id}`,
        kind: 'article' as const,
        title: e.title,
        subtitle: e.sourceMeta?.originalTitle || undefined,
        domain: e.domain,
        href: `/articles/${e.slug}`,
        badge: e.readingTime ? `${e.readingTime} min` : undefined,
      })),
    ])

    return NextResponse.json(
      { results },
      results.length > 0 ? { headers: SEARCH_CACHE_HEADERS } : undefined,
    )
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

  return NextResponse.json(
    {
      results: deduplicateByHref(cmsRes.items.map(mapCmsSearchItem)),
      total: cmsRes.total,
      counts: cmsRes.counts,
    },
    { headers: SEARCH_CACHE_HEADERS },
  )
}
