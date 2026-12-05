import { NextResponse, type NextRequest } from 'next/server'

import { getAllSeries, getGlossaryTerms, getPublishedEntries } from '@/lib/cms'
import type { LibDomain, LibEntry, LibSeries } from '@/types/cms'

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

function resolveSeriesSlug(series: LibEntry['series']): string | null {
  if (!series || typeof series !== 'object') return null
  return (series as LibSeries).slug ?? null
}

function extractEntrySnippet(entry: LibEntry, q: string): string | undefined {
  const lower = q.toLowerCase()
  if (entry.aiSummary?.tldr?.toLowerCase().includes(lower)) {
    return entry.aiSummary.tldr
  }

  for (const block of entry.contentBlocks ?? []) {
    if (block.blockType === 'biParagraph' || block.blockType === 'callout') {
      if (block.zh?.toLowerCase().includes(lower)) {
        return block.zh.slice(0, 140)
      }
      if (block.en?.toLowerCase().includes(lower)) {
        return block.en.slice(0, 140)
      }
    }
    if (block.blockType === 'biHeading') {
      if (block.zh?.toLowerCase().includes(lower) || block.en?.toLowerCase().includes(lower)) {
        return `${block.zh}${block.en ? ` · ${block.en}` : ''}`
      }
    }
  }

  return entry.aiSummary?.tldr?.slice(0, 140) || undefined
}

function matchesEntry(entry: LibEntry, lower: string): boolean {
  if (entry.title.toLowerCase().includes(lower)) return true
  if (entry.sourceMeta?.originalTitle?.toLowerCase().includes(lower)) return true
  if (entry.sourceMeta?.author?.toLowerCase().includes(lower)) return true
  if (entry.tags?.some((t) => t.toLowerCase().includes(lower))) return true
  if (entry.aiSummary?.tldr?.toLowerCase().includes(lower)) return true

  for (const block of entry.contentBlocks ?? []) {
    if (
      (block.blockType === 'biParagraph' ||
        block.blockType === 'biHeading' ||
        block.blockType === 'callout') &&
      (block.zh?.toLowerCase().includes(lower) || block.en?.toLowerCase().includes(lower))
    ) {
      return true
    }
  }
  return false
}

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get('q')?.trim() ?? ''

  const [entries, seriesList, glossary] = await Promise.all([
    getPublishedEntries(200),
    getAllSeries({ limit: 100 }),
    getGlossaryTerms({ limit: 500 }),
  ])

  const lower = q.toLowerCase()

  if (!lower) {
    // Return quick suggestions when search input is empty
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

  const matchedSeries: SearchResultItem[] = seriesList
    .filter(
      (s) =>
        s.title.toLowerCase().includes(lower) ||
        s.description?.toLowerCase().includes(lower) ||
        s.slug.toLowerCase().includes(lower),
    )
    .slice(0, 6)
    .map((s) => ({
      id: `series-${s.id}`,
      kind: 'series',
      title: s.title,
      subtitle: s.description?.slice(0, 100) || undefined,
      domain: s.domain,
      href: `/series/${s.slug}`,
      badge: s.seriesType === 'tutorial' ? '教程' : '合集',
    }))

  const matchedEntries: SearchResultItem[] = entries
    .filter((e) => matchesEntry(e, lower))
    .slice(0, 12)
    .map((e) => {
      const sSlug = resolveSeriesSlug(e.series)
      const href =
        e.entryType === 'tutorial' && sSlug
          ? `/series/${sSlug}/${e.slug}`
          : `/articles/${e.slug}`
      return {
        id: `entry-${e.id}`,
        kind: e.entryType === 'tutorial' ? 'chapter' : 'article',
        title: e.title,
        subtitle: e.sourceMeta?.originalTitle || undefined,
        domain: e.domain,
        href,
        snippet: extractEntrySnippet(e, lower),
        badge: e.readingTime ? `${e.readingTime} min` : undefined,
      }
    })

  const matchedGlossary: SearchResultItem[] = glossary
    .filter(
      (g) =>
        g.enTerm.toLowerCase().includes(lower) ||
        g.zhTerm.toLowerCase().includes(lower) ||
        g.shortDefinition?.toLowerCase().includes(lower),
    )
    .slice(0, 8)
    .map((g) => ({
      id: `glossary-${g.id}`,
      kind: 'glossary',
      title: `${g.enTerm} → ${g.zhTerm}`,
      subtitle: g.shortDefinition || undefined,
      domain: g.domain,
      href: `/glossary?domain=${g.domain}&q=${encodeURIComponent(g.enTerm)}`,
      badge: g.keepOriginal ? '保留英文' : '术语',
    }))

  return NextResponse.json({
    results: [...matchedEntries, ...matchedSeries, ...matchedGlossary],
  })
}
