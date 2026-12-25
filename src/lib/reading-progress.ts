import type { LibDomain } from '@/types/cms'

export interface SeriesProgressEntry {
  chapterSlug: string
  updatedAt: number
}

type SeriesProgressMap = Record<string, SeriesProgressEntry>

export const SERIES_PROGRESS_STORAGE_KEY = 'lib-series-progress'
const MAX_STORED_SERIES = 100

export interface ReadingHistoryItem {
  href: string
  kind: 'article' | 'chapter'
  title: string
  seriesTitle?: string
  domain: LibDomain
  progress: number
  scrollY?: number
  blockId?: string
  updatedAt: number
}

export const READING_HISTORY_STORAGE_KEY = 'lib-reading-history'
export const READING_HISTORY_CHANGED_EVENT = 'lib:reading-history-changed'
const MAX_HISTORY_ITEMS = 20

function notifyReadingHistoryChanged(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(READING_HISTORY_CHANGED_EVENT))
}

function readProgressMap(): SeriesProgressMap {
  if (typeof window === 'undefined') return {}

  try {
    const raw = window.localStorage.getItem(SERIES_PROGRESS_STORAGE_KEY)
    if (!raw) return {}

    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {}
    }

    const result: SeriesProgressMap = {}
    for (const [slug, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (
        value &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        typeof (value as { chapterSlug?: unknown }).chapterSlug === 'string'
      ) {
        const entry = value as { chapterSlug: string; updatedAt?: unknown }
        result[slug] = {
          chapterSlug: entry.chapterSlug,
          updatedAt: typeof entry.updatedAt === 'number' ? entry.updatedAt : 0,
        }
      }
    }
    return result
  } catch {
    return {}
  }
}

export function getSeriesProgress(seriesSlug: string): SeriesProgressEntry | null {
  if (!seriesSlug) return null
  const map = readProgressMap()
  return map[seriesSlug] ?? null
}

export function saveSeriesProgress(seriesSlug: string, chapterSlug: string): void {
  if (typeof window === 'undefined' || !seriesSlug || !chapterSlug) return

  try {
    const map = readProgressMap()
    map[seriesSlug] = {
      chapterSlug,
      updatedAt: Date.now(),
    }

    const entries = Object.entries(map)
    if (entries.length > MAX_STORED_SERIES) {
      entries.sort((a, b) => b[1].updatedAt - a[1].updatedAt)
      const trimmed: SeriesProgressMap = Object.fromEntries(
        entries.slice(0, MAX_STORED_SERIES),
      )
      window.localStorage.setItem(SERIES_PROGRESS_STORAGE_KEY, JSON.stringify(trimmed))
      return
    }

    window.localStorage.setItem(SERIES_PROGRESS_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Ignore storage errors (e.g. private mode or quota exceeded)
  }
}

function extractSeriesChapter(
  href: string,
): { seriesSlug: string; chapterSlug: string } | null {
  const match = /^\/series\/([^/?#]+)\/([^/?#]+)/.exec(href)
  if (!match) return null
  try {
    return {
      seriesSlug: decodeURIComponent(match[1]),
      chapterSlug: decodeURIComponent(match[2]),
    }
  } catch {
    return {
      seriesSlug: match[1],
      chapterSlug: match[2],
    }
  }
}

function getHistoryDedupeKey(
  item: Pick<ReadingHistoryItem, 'href' | 'kind'>,
): string {
  if (item.kind === 'chapter') {
    const parsed = extractSeriesChapter(item.href)
    if (parsed) return `series:${parsed.seriesSlug}`
  }
  return `href:${item.href}`
}

function readHistoryList(): ReadingHistoryItem[] {
  if (typeof window === 'undefined') return []

  try {
    const raw = window.localStorage.getItem(READING_HISTORY_STORAGE_KEY)
    if (!raw) return []

    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []

    const items: ReadingHistoryItem[] = []
    for (const rawItem of parsed) {
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) continue
      const item = rawItem as Record<string, unknown>
      if (
        typeof item.href === 'string' &&
        typeof item.title === 'string' &&
        (item.kind === 'article' || item.kind === 'chapter') &&
        typeof item.domain === 'string'
      ) {
        items.push({
          href: item.href,
          kind: item.kind,
          title: item.title,
          seriesTitle:
            typeof item.seriesTitle === 'string' ? item.seriesTitle : undefined,
          domain: item.domain as LibDomain,
          progress:
            typeof item.progress === 'number' && Number.isFinite(item.progress)
              ? Math.max(0, Math.min(100, Math.round(item.progress)))
              : 0,
          scrollY:
            typeof item.scrollY === 'number' && Number.isFinite(item.scrollY) && item.scrollY >= 0
              ? Math.round(item.scrollY)
              : undefined,
          blockId:
            typeof item.blockId === 'string' && item.blockId.trim()
              ? item.blockId.trim()
              : undefined,
          updatedAt:
            typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)
              ? item.updatedAt
              : 0,
        })
      }
    }

    items.sort((a, b) => b.updatedAt - a.updatedAt)

    const seen = new Set<string>()
    const deduped: ReadingHistoryItem[] = []
    for (const item of items) {
      const key = getHistoryDedupeKey(item)
      if (seen.has(key)) continue
      seen.add(key)
      deduped.push(item)
    }

    return deduped
  } catch {
    return []
  }
}

export function getReadingHistory(limit = 6): ReadingHistoryItem[] {
  return readHistoryList().slice(0, limit)
}

export function getReadingHistoryItem(href: string): ReadingHistoryItem | null {
  if (!href) return null
  return readHistoryList().find((item) => item.href === href) ?? null
}

export function saveReadingHistory(
  input: Omit<ReadingHistoryItem, 'updatedAt' | 'progress'> & {
    progress?: number
  },
): void {
  if (typeof window === 'undefined' || !input.href || !input.title) return

  try {
    const list = readHistoryList()
    const existing = list.find((item) => item.href === input.href)
    const nextProgress =
      typeof input.progress === 'number' && Number.isFinite(input.progress)
        ? Math.max(0, Math.min(100, Math.round(input.progress)))
        : existing?.progress ?? 0

    const nextItem: ReadingHistoryItem = {
      href: input.href,
      kind: input.kind,
      title: input.title,
      seriesTitle: input.seriesTitle,
      domain: input.domain,
      progress: nextProgress,
      scrollY:
        typeof input.scrollY === 'number' && Number.isFinite(input.scrollY)
          ? Math.max(0, Math.round(input.scrollY))
          : existing?.scrollY,
      blockId: input.blockId !== undefined ? input.blockId : existing?.blockId,
      updatedAt: Date.now(),
    }

    const targetKey = getHistoryDedupeKey(nextItem)
    const deduped = [
      nextItem,
      ...list.filter((item) => getHistoryDedupeKey(item) !== targetKey),
    ].slice(0, MAX_HISTORY_ITEMS)

    window.localStorage.setItem(READING_HISTORY_STORAGE_KEY, JSON.stringify(deduped))
  } catch {
    // Ignore storage errors
  }
}

export function removeReadingHistory(href: string): void {
  if (typeof window === 'undefined' || !href) return
  try {
    const parsed = extractSeriesChapter(href)
    const next = readHistoryList().filter((item) => {
      if (item.href === href) return false
      if (parsed && item.kind === 'chapter') {
        const itemParsed = extractSeriesChapter(item.href)
        if (itemParsed?.seriesSlug === parsed.seriesSlug) return false
      }
      return true
    })
    window.localStorage.setItem(READING_HISTORY_STORAGE_KEY, JSON.stringify(next))

    // Keep series-level progress in sync when a chapter entry is removed
    if (parsed) {
      const map = readProgressMap()
      if (map[parsed.seriesSlug]) {
        delete map[parsed.seriesSlug]
        window.localStorage.setItem(SERIES_PROGRESS_STORAGE_KEY, JSON.stringify(map))
      }
    }

    notifyReadingHistoryChanged()
  } catch {
    // Ignore storage errors
  }
}

export function clearReadingHistory(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(READING_HISTORY_STORAGE_KEY)
    window.localStorage.removeItem(SERIES_PROGRESS_STORAGE_KEY)
    notifyReadingHistoryChanged()
  } catch {
    // Ignore storage errors
  }
}
