import type { Metadata } from 'next'

import {
  GlossaryBrowser,
  type GlossaryBacklinkEntry,
} from '@/components/glossary/GlossaryBrowser'
import { getGlossaryTerms, getPublishedEntries, getSeriesFacets } from '@/lib/cms'
import type { LibEntry, LibGlossary, LibSeries } from '@/types/cms'

export const revalidate = 300

export const metadata: Metadata = {
  title: '术语',
  description: '按学科区分的专业名词双语对照词典，支持按学科切换与实时检索。',
}

interface GlossaryPageProps {
  searchParams: Promise<{ domain?: string; q?: string }>
}

export default async function GlossaryPage({ searchParams }: GlossaryPageProps) {
  const { domain, q } = await searchParams
  const [rawTerms, seriesList, entries] = await Promise.all([
    getGlossaryTerms({ limit: 500, includeSource: true }),
    getSeriesFacets(500),
    getPublishedEntries(400, {
      depth: 0,
      select: ['title', 'slug', 'domain', 'entryType', 'series', 'tags', 'sourceMeta'],
    }),
  ])

  const seriesById = new Map<string, { slug: string; title: string }>()
  for (const series of seriesList) {
    seriesById.set(String(series.id), { slug: series.slug, title: series.title })
  }

  // Project sourceEntry to minimal fields so RSC payload stays compact
  const terms: LibGlossary[] = rawTerms.map((term) => {
    const src = term.sourceEntry
    if (!src || typeof src !== 'object') return term
    const resolvedSeries =
      src.series && typeof src.series === 'object'
        ? { slug: src.series.slug, title: src.series.title }
        : src.series !== null && src.series !== undefined
          ? seriesById.get(String(src.series)) ?? null
          : null
    return {
      ...term,
      sourceEntry: {
        id: src.id,
        slug: src.slug,
        title: src.title,
        entryType: src.entryType,
        _status: src._status,
        series: resolvedSeries as LibSeries | null,
      } as LibEntry,
    }
  })

  const backlinkEntries: GlossaryBacklinkEntry[] = []
  for (const entry of entries) {
    let href: string | null = null
    let label = entry.title

    if (entry.entryType === 'tutorial') {
      const resolvedSeries =
        entry.series && typeof entry.series === 'object'
          ? {
              slug: (entry.series as LibSeries).slug,
              title: (entry.series as LibSeries).title,
            }
          : entry.series !== null && entry.series !== undefined
            ? seriesById.get(String(entry.series)) ?? null
            : null
      if (!resolvedSeries) continue
      href = `/series/${resolvedSeries.slug}/${entry.slug}`
      label = `${resolvedSeries.title} · ${entry.title}`
    } else {
      href = `/articles/${entry.slug}`
    }

    const titleText = [entry.title, entry.sourceMeta?.originalTitle ?? '']
      .filter(Boolean)
      .join(' ')

    backlinkEntries.push({
      href,
      label,
      domain: entry.domain,
      titleText,
      tags: (entry.tags ?? []).map((t) => t.trim()).filter(Boolean),
    })
  }

  return (
    <div className="lib-container space-y-8 pb-4 pt-10 sm:pb-6 sm:pt-12">
      <div className="space-y-1.5">
        <div className="lib-eyebrow">GLOSSARY</div>
        <h1 className="lib-page-title">术语</h1>
        <p className="text-sm text-muted-foreground">
          同一英文词在不同学科常有不同译法（如 Normal 在图形学译作「法线」，在数学译作「正态」），这里按学科分开记录。
        </p>
      </div>

      <GlossaryBrowser
        terms={terms}
        entries={backlinkEntries}
        initialDomain={domain}
        initialQuery={q ?? ''}
      />
    </div>
  )
}
