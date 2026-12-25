import type { MetadataRoute } from 'next'

import { getPublishedEntries, getSeriesFacets } from '@/lib/cms'
import { DOMAIN_LIST } from '@/lib/domains'
import type { LibSeries } from '@/types/cms'

export const revalidate = 300

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://lib.xc2f.com'
).replace(/\/+$/, '')

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date()

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: `${SITE_URL}/series`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE_URL}/articles`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE_URL}/topics`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE_URL}/glossary`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    ...DOMAIN_LIST.map((domain) => ({
      url: `${SITE_URL}/topics/${domain.value}`,
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
  ]

  const [seriesList, entries] = await Promise.all([
    getSeriesFacets(500),
    getPublishedEntries(1000, {
      depth: 0,
      select: ['slug', 'entryType', 'series', 'publishedAt', 'updatedAt'],
    }),
  ])

  const seriesSlugById = new Map<string, string>()
  const seriesRoutes: MetadataRoute.Sitemap = seriesList.map((series) => {
    seriesSlugById.set(String(series.id), series.slug)
    return {
      url: `${SITE_URL}/series/${series.slug}`,
      lastModified: series.updatedAt ? new Date(series.updatedAt) : now,
      changeFrequency: 'weekly',
      priority: 0.85,
    }
  })

  const entryRoutes: MetadataRoute.Sitemap = []
  for (const entry of entries) {
    const lastModified = entry.updatedAt
      ? new Date(entry.updatedAt)
      : entry.publishedAt
        ? new Date(entry.publishedAt)
        : now

    if (entry.entryType === 'tutorial') {
      const seriesSlug =
        entry.series && typeof entry.series === 'object'
          ? (entry.series as LibSeries).slug
          : entry.series !== null && entry.series !== undefined
            ? seriesSlugById.get(String(entry.series))
            : undefined

      if (seriesSlug) {
        entryRoutes.push({
          url: `${SITE_URL}/series/${seriesSlug}/${entry.slug}`,
          lastModified,
          changeFrequency: 'monthly',
          priority: 0.75,
        })
      }
    } else {
      entryRoutes.push({
        url: `${SITE_URL}/articles/${entry.slug}`,
        lastModified,
        changeFrequency: 'monthly',
        priority: 0.8,
      })
    }
  }

  return [...staticRoutes, ...seriesRoutes, ...entryRoutes]
}
