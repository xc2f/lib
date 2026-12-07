export interface SeriesProgressEntry {
  chapterSlug: string
  updatedAt: number
}

type SeriesProgressMap = Record<string, SeriesProgressEntry>

export const SERIES_PROGRESS_STORAGE_KEY = 'lib-series-progress'
const MAX_STORED_SERIES = 100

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
