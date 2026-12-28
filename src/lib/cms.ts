import { cache } from 'react'

import { buildSourceLinkMap } from '@/lib/internalLinks'
import type {
  CmsSearchResponse,
  DifficultyLevel,
  EntryType,
  LibAnnotation,
  LibDomain,
  LibEntry,
  LibGlossary,
  LibSeries,
  MediaDoc,
  PayloadListResponse,
  SeriesType,
} from '@/types/cms'

const DEFAULT_REVALIDATE = Number(process.env.CMS_REVALIDATE_SECONDS || 300)

export function getCmsBaseUrl(): string {
  return (process.env.CMS_API_URL || 'http://localhost:3000').replace(/\/+$/, '')
}

export function getCmsApiSecret(): string | null {
  const secret = process.env.CMS_API_SECRET?.trim()
  return secret && secret.length > 0 ? secret : null
}

export function resolveMediaUrl(
  media: MediaDoc | number | string | null | undefined,
  preferredSize?: 'thumbnail' | 'medium' | 'large' | 'og',
): string | null {
  if (!media || typeof media === 'number' || typeof media === 'string') {
    return null
  }

  const rawUrl =
    (preferredSize && media.sizes?.[preferredSize]?.url) ||
    media.url ||
    media.thumbnailURL

  if (!rawUrl) return null
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl

  const base = getCmsBaseUrl()
  return `${base}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`
}

export function resolveMediaObjectPosition(
  media: MediaDoc | number | string | null | undefined,
): string | undefined {
  if (!media || typeof media === 'number' || typeof media === 'string') {
    return undefined
  }

  if (typeof media.focalX === 'number' && typeof media.focalY === 'number') {
    return `${media.focalX}% ${media.focalY}%`
  }

  return undefined
}

interface FetchCmsOptions {
  tags?: string[]
  revalidate?: number | false
  noStore?: boolean
}

async function fetchCms<T>(
  path: string,
  params: Record<string, string | number | boolean | undefined> = {},
  options: FetchCmsOptions = {},
): Promise<T | null> {
  const baseUrl = getCmsBaseUrl()
  const url = new URL(`${baseUrl}/api${path.startsWith('/') ? path : `/${path}`}`)

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      url.searchParams.set(key, String(value))
    }
  }

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    }
    const apiSecret = getCmsApiSecret()
    if (apiSecret) {
      headers['X-Lib-Api-Secret'] = apiSecret
    }

    const fetchInit: RequestInit & {
      next?: { revalidate?: number | false; tags?: string[] }
    } = {
      headers,
    }

    if (options.noStore) {
      fetchInit.cache = 'no-store'
    } else {
      fetchInit.next = {
        revalidate: options.revalidate ?? DEFAULT_REVALIDATE,
        tags: options.tags,
      }
    }

    const res = await fetch(url.toString(), fetchInit)
    if (!res.ok) {
      return null
    }

    return (await res.json()) as T
  } catch {
    return null
  }
}

function emptyPage<T>(limit: number, page = 1): PayloadListResponse<T> {
  return {
    docs: [],
    totalDocs: 0,
    limit,
    totalPages: 1,
    page,
    pagingCounter: 1,
    hasPrevPage: false,
    hasNextPage: false,
    prevPage: null,
    nextPage: null,
  }
}

export async function getPaginatedSeries(params?: {
  domain?: LibDomain
  seriesType?: SeriesType
  page?: number
  limit?: number
}): Promise<PayloadListResponse<LibSeries>> {
  const limit = params?.limit ?? 12
  const page = Math.max(1, params?.page ?? 1)
  const query: Record<string, string | number | undefined> = {
    limit,
    page,
    depth: 1,
    sort: '-updatedAt',
  }
  if (params?.domain) {
    query['where[domain][equals]'] = params.domain
  }
  if (params?.seriesType) {
    query['where[seriesType][equals]'] = params.seriesType
  }

  const tags = ['lib-series']
  if (params?.domain) tags.push(`lib-domain:${params.domain}`)

  const res = await fetchCms<PayloadListResponse<LibSeries>>('/lib-series', query, {
    tags,
  })
  return res ?? emptyPage<LibSeries>(limit, page)
}

export async function getAllSeries(params?: {
  domain?: LibDomain
  limit?: number
}): Promise<LibSeries[]> {
  const query: Record<string, string | number | undefined> = {
    limit: params?.limit ?? 100,
    depth: 1,
    sort: '-updatedAt',
  }
  if (params?.domain) {
    query['where[domain][equals]'] = params.domain
  }

  const tags = ['lib-series']
  if (params?.domain) tags.push(`lib-domain:${params.domain}`)

  const res = await fetchCms<PayloadListResponse<LibSeries>>('/lib-series', query, {
    tags,
  })
  return res?.docs ?? []
}

export const getSeriesBySlug = cache(async function getSeriesBySlug(
  slug: string,
): Promise<LibSeries | null> {
  const res = await fetchCms<PayloadListResponse<LibSeries>>(
    '/lib-series',
    {
      'where[slug][equals]': slug,
      limit: 1,
      depth: 2,
    },
    {
      tags: ['lib-series', `lib-series:${slug}`],
    },
  )
  return res?.docs?.[0] ?? null
})

export const getSeriesChapters = cache(async function getSeriesChapters(
  seriesId: number | string,
  seriesSlug?: string,
): Promise<LibEntry[]> {
  const tags = ['lib-entries']
  if (seriesSlug) tags.push(`lib-series:${seriesSlug}`)

  const res = await fetchCms<PayloadListResponse<LibEntry>>(
    '/lib-entries',
    {
      'where[entryType][equals]': 'tutorial',
      'where[series][equals]': String(seriesId),
      'where[_status][equals]': 'published',
      'select[contentBlocks]': false,
      limit: 200,
      depth: 0,
      sort: 'chapterOrder',
    },
    { tags },
  )
  return res?.docs ?? []
})

export const getEntryBySlug = cache(async function getEntryBySlug(
  slug: string,
): Promise<LibEntry | null> {
  const res = await fetchCms<PayloadListResponse<LibEntry>>(
    '/lib-entries',
    {
      'where[slug][equals]': slug,
      'where[_status][equals]': 'published',
      limit: 1,
      depth: 2,
    },
    {
      tags: ['lib-entries', `lib-entry:${slug}`],
    },
  )
  return res?.docs?.[0] ?? null
})

export async function getPaginatedArticles(params?: {
  domain?: LibDomain
  difficulty?: DifficultyLevel
  tag?: string
  ids?: Array<number | string>
  page?: number
  limit?: number
  excludeSlug?: string
}): Promise<PayloadListResponse<LibEntry>> {
  const limit = params?.limit ?? 15
  const page = Math.max(1, params?.page ?? 1)

  if (params?.ids && params.ids.length === 0) {
    return emptyPage<LibEntry>(limit, page)
  }

  const query: Record<string, string | number | boolean | undefined> = {
    'where[entryType][equals]': 'article',
    'where[_status][equals]': 'published',
    'select[contentBlocks]': false,
    limit,
    page,
    depth: 0,
    sort: '-publishedAt',
  }

  if (params?.domain) {
    query['where[domain][equals]'] = params.domain
  }
  if (params?.difficulty) {
    query['where[difficulty][equals]'] = params.difficulty
  }
  if (params?.tag) {
    query['where[tags][contains]'] = params.tag
  }
  if (params?.ids && params.ids.length > 0) {
    query['where[id][in]'] = params.ids.join(',')
  }
  if (params?.excludeSlug) {
    query['where[slug][not_equals]'] = params.excludeSlug
  }

  const tags = ['lib-entries']
  if (params?.domain) tags.push(`lib-domain:${params.domain}`)

  const res = await fetchCms<PayloadListResponse<LibEntry>>('/lib-entries', query, {
    tags,
  })
  return res ?? emptyPage<LibEntry>(limit, page)
}

export async function getArticles(params?: {
  domain?: LibDomain
  difficulty?: DifficultyLevel
  tag?: string
  limit?: number
  excludeSlug?: string
}): Promise<LibEntry[]> {
  const query: Record<string, string | number | boolean | undefined> = {
    'where[entryType][equals]': 'article',
    'where[_status][equals]': 'published',
    'select[contentBlocks]': false,
    'select[aiSummary][keyTakeaways]': false,
    limit: params?.limit ?? 100,
    depth: 0,
    sort: '-publishedAt',
  }

  if (params?.domain) {
    query['where[domain][equals]'] = params.domain
  }
  if (params?.difficulty) {
    query['where[difficulty][equals]'] = params.difficulty
  }
  if (params?.tag) {
    query['where[tags][contains]'] = params.tag
  }
  if (params?.excludeSlug) {
    query['where[slug][not_equals]'] = params.excludeSlug
  }

  const tags = ['lib-entries']
  if (params?.domain) tags.push(`lib-domain:${params.domain}`)

  const res = await fetchCms<PayloadListResponse<LibEntry>>('/lib-entries', query, {
    tags,
  })
  return res?.docs ?? []
}

const DIFFICULTY_RANK: Record<DifficultyLevel, number> = {
  beginner: 0,
  intermediate: 1,
  deep: 2,
}

function normalizeTagSet(tags?: string[] | null): Set<string> {
  const set = new Set<string>()
  if (!tags) return set
  for (const raw of tags) {
    const cleaned = raw.trim().toLowerCase()
    if (cleaned) set.add(cleaned)
  }
  return set
}

function extractPrerequisiteEntryIds(entry: LibEntry): Set<string> {
  const ids = new Set<string>()
  const prereqs = entry.aiSummary?.prerequisites
  if (!prereqs) return ids
  for (const item of prereqs) {
    if (item.linkType !== 'reference' || !item.reference) continue
    if (item.reference.relationTo !== 'lib-entries') continue
    const val = item.reference.value
    if (typeof val === 'number' || typeof val === 'string') {
      ids.add(String(val))
    } else if (val && typeof val === 'object' && val.id !== undefined) {
      ids.add(String(val.id))
    }
  }
  return ids
}

function parseEntryTimestamp(entry: LibEntry): number {
  const raw = entry.publishedAt || entry.createdAt
  if (!raw) return 0
  const ts = Date.parse(raw)
  return Number.isFinite(ts) ? ts : 0
}

export async function getRelatedArticles(
  entry: LibEntry,
  limit = 4,
): Promise<LibEntry[]> {
  const candidates = await getArticles({
    domain: entry.domain,
    excludeSlug: entry.slug,
    limit: 60,
  })

  if (candidates.length <= 1) {
    return candidates.slice(0, limit)
  }

  const baseTags = normalizeTagSet(entry.tags)
  const basePrereqIds = extractPrerequisiteEntryIds(entry)
  const baseId = String(entry.id)
  const baseDiff = entry.difficulty ? DIFFICULTY_RANK[entry.difficulty] : null

  const scored = candidates.map((candidate) => {
    let score = 0

    // 1. Direct prerequisite relationship in either direction
    const candidateId = String(candidate.id)
    const candidatePrereqIds = extractPrerequisiteEntryIds(candidate)
    if (basePrereqIds.has(candidateId) || candidatePrereqIds.has(baseId)) {
      score += 12
    }

    // 2. Tag overlap (count + Jaccard precision bonus)
    if (baseTags.size > 0) {
      const candidateTags = normalizeTagSet(candidate.tags)
      if (candidateTags.size > 0) {
        let overlap = 0
        for (const tag of baseTags) {
          if (candidateTags.has(tag)) overlap += 1
        }
        if (overlap > 0) {
          const union = baseTags.size + candidateTags.size - overlap
          score += overlap * 10 + (overlap / union) * 4
        }
      }
    }

    // 3. Difficulty proximity (prefer same level or gentle step up)
    if (baseDiff !== null && candidate.difficulty) {
      const diffDelta = DIFFICULTY_RANK[candidate.difficulty] - baseDiff
      if (diffDelta === 0) {
        score += 3
      } else if (diffDelta === 1) {
        score += 2
      } else if (diffDelta === -1) {
        score += 1.5
      }
    }

    return {
      entry: candidate,
      score,
      timestamp: parseEntryTimestamp(candidate),
    }
  })

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    return b.timestamp - a.timestamp
  })

  return scored.slice(0, limit).map((item) => item.entry)
}

export async function getPublishedEntries(
  limit = 200,
  options?: { includeContent?: boolean; depth?: number; select?: string[] },
): Promise<LibEntry[]> {
  const includeContent = options?.includeContent ?? true
  const query: Record<string, string | number | boolean | undefined> = {
    'where[_status][equals]': 'published',
    limit,
    depth: options?.depth ?? 1,
    sort: '-publishedAt',
  }
  if (options?.select && options.select.length > 0) {
    for (const field of options.select) {
      query[`select[${field}]`] = true
    }
  } else if (!includeContent) {
    query['select[contentBlocks]'] = false
  }
  const res = await fetchCms<PayloadListResponse<LibEntry>>(
    '/lib-entries',
    query,
    {
      tags: ['lib-entries'],
    },
  )
  return res?.docs ?? []
}

export const getSeriesFacets = cache(async function getSeriesFacets(
  limit = 500,
): Promise<Array<Pick<LibSeries, 'id' | 'slug' | 'title' | 'domain' | 'seriesType' | 'updatedAt'>>> {
  const res = await fetchCms<
    PayloadListResponse<Pick<LibSeries, 'id' | 'slug' | 'title' | 'domain' | 'seriesType' | 'updatedAt'>>
  >(
    '/lib-series',
    {
      'select[slug]': true,
      'select[title]': true,
      'select[domain]': true,
      'select[seriesType]': true,
      'select[updatedAt]': true,
      limit,
      depth: 0,
      sort: '-updatedAt',
    },
    { tags: ['lib-series'] },
  )
  return res?.docs ?? []
})

export const getArticleFacets = cache(async function getArticleFacets(
  limit = 500,
): Promise<Array<Pick<LibEntry, 'id' | 'domain' | 'difficulty' | 'tags' | 'sourceMeta'>>> {
  const res = await fetchCms<
    PayloadListResponse<Pick<LibEntry, 'id' | 'domain' | 'difficulty' | 'tags' | 'sourceMeta'>>
  >(
    '/lib-entries',
    {
      'where[entryType][equals]': 'article',
      'where[_status][equals]': 'published',
      'select[domain]': true,
      'select[difficulty]': true,
      'select[tags]': true,
      'select[sourceMeta][canonicalUrl]': true,
      'select[sourceMeta][sourceUrl]': true,
      limit,
      depth: 0,
    },
    { tags: ['lib-entries'] },
  )
  return res?.docs ?? []
})

export const getGlossaryDomainCounts = cache(async function getGlossaryDomainCounts(
  limit = 500,
): Promise<Record<string, number>> {
  const res = await fetchCms<PayloadListResponse<Pick<LibGlossary, 'id' | 'domain'>>>(
    '/lib-glossary',
    {
      'select[domain]': true,
      limit,
      depth: 0,
    },
    { tags: ['lib-glossary'] },
  )
  const counts: Record<string, number> = {}
  for (const item of res?.docs ?? []) {
    counts[item.domain] = (counts[item.domain] ?? 0) + 1
  }
  return counts
})

export const getSeriesChapterCounts = cache(async function getSeriesChapterCounts(): Promise<
  Map<string, number>
> {
  const res = await fetchCms<PayloadListResponse<LibEntry>>(
    '/lib-entries',
    {
      'where[entryType][equals]': 'tutorial',
      'where[_status][equals]': 'published',
      'select[series]': true,
      limit: 500,
      depth: 0,
    },
    {
      tags: ['lib-entries'],
    },
  )

  const counts = new Map<string, number>()
  for (const entry of res?.docs ?? []) {
    if (!entry.series) continue
    const id =
      typeof entry.series === 'object'
        ? String(entry.series.id)
        : String(entry.series)
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return counts
})

const getGlossaryTermsCached = cache(async function getGlossaryTermsCached(
  domain: LibDomain | '',
  limit: number,
  includeSource: boolean,
  sort: string,
): Promise<LibGlossary[]> {
  const query: Record<string, string | number | boolean | undefined> = {
    limit,
    depth: includeSource ? 2 : 0,
    sort,
  }
  if (!includeSource) {
    query['select[enTerm]'] = true
    query['select[zhTerm]'] = true
    query['select[domain]'] = true
    query['select[shortDefinition]'] = true
    query['select[keepOriginal]'] = true
  }
  if (domain) {
    query['where[domain][equals]'] = domain
  }

  const tags = includeSource ? ['lib-glossary', 'lib-entries'] : ['lib-glossary']
  if (domain) tags.push(`lib-domain:${domain}`)

  const res = await fetchCms<PayloadListResponse<LibGlossary>>(
    '/lib-glossary',
    query,
    { tags },
  )
  return res?.docs ?? []
})

export async function getGlossaryTerms(params?: {
  domain?: LibDomain
  limit?: number
  includeSource?: boolean
  sort?: 'enTerm' | '-createdAt' | '-updatedAt'
}): Promise<LibGlossary[]> {
  return getGlossaryTermsCached(
    params?.domain ?? '',
    params?.limit ?? 500,
    params?.includeSource ?? false,
    params?.sort ?? 'enTerm',
  )
}

export const getPublishedSourceLinkMap = cache(async function getPublishedSourceLinkMap(): Promise<
  Map<string, string>
> {
  const res = await fetchCms<
    PayloadListResponse<Pick<LibEntry, 'slug' | 'entryType' | 'series' | 'sourceMeta'>>
  >(
    '/lib-entries',
    {
      'where[_status][equals]': 'published',
      'select[slug]': true,
      'select[entryType]': true,
      'select[series]': true,
      'select[sourceMeta]': true,
      limit: 500,
      depth: 1,
    },
    {
      tags: ['lib-entries', 'lib-series'],
    },
  )

  return buildSourceLinkMap(res?.docs ?? [])
})

export async function searchLibCms(params: {
  q: string
  type?: string
  domain?: LibDomain
  entryType?: EntryType
  series?: string
  limit?: number
  page?: number
}): Promise<CmsSearchResponse | null> {
  return fetchCms<CmsSearchResponse>(
    '/lib/search',
    {
      q: params.q,
      type: params.type,
      domain: params.domain,
      entryType: params.entryType,
      series: params.series,
      limit: params.limit ?? 18,
      page: params.page ?? 1,
    },
    {
      revalidate: 60,
      tags: ['lib-entries', 'lib-series', 'lib-glossary'],
    },
  )
}

export const getPublicAnnotationsByEntrySlug = cache(
  async function getPublicAnnotationsByEntrySlug(
    entrySlug: string,
  ): Promise<LibAnnotation[]> {
    if (!entrySlug) return []

    const res = await fetchCms<{ docs: LibAnnotation[]; totalDocs: number }>(
      '/lib/annotations',
      { entrySlug },
      {
        revalidate: DEFAULT_REVALIDATE,
        tags: ['lib-annotations', `lib-annotations:${entrySlug}`],
      },
    )

    return res?.docs ?? []
  },
)

export const getPublicAnnotationsBySeriesSlug = cache(
  async function getPublicAnnotationsBySeriesSlug(
    seriesSlug: string,
  ): Promise<LibAnnotation[]> {
    if (!seriesSlug) return []

    const res = await fetchCms<{ docs: LibAnnotation[]; totalDocs: number }>(
      '/lib/annotations',
      { seriesSlug },
      {
        revalidate: DEFAULT_REVALIDATE,
        tags: ['lib-annotations', `lib-annotations:series:${seriesSlug}`],
      },
    )

    return res?.docs ?? []
  },
)
