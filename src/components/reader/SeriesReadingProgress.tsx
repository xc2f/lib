'use client'

import { ChevronRight } from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'

import {
  getReadingHistoryItem,
  getSeriesProgress,
  READING_HISTORY_CHANGED_EVENT,
  READING_HISTORY_STORAGE_KEY,
  SERIES_PROGRESS_STORAGE_KEY,
} from '@/lib/reading-progress'

interface SeriesProgressContextValue {
  lastChapterSlug: string | null
  lastChapterProgress: number
}

const SeriesProgressContext = React.createContext<SeriesProgressContextValue>({
  lastChapterSlug: null,
  lastChapterProgress: 0,
})

interface SeriesProgressProviderProps {
  seriesSlug: string
  children: React.ReactNode
}

export function SeriesProgressProvider({
  seriesSlug,
  children,
}: SeriesProgressProviderProps) {
  const [lastChapterSlug, setLastChapterSlug] = React.useState<string | null>(null)
  const [lastChapterProgress, setLastChapterProgress] = React.useState(0)

  React.useEffect(() => {
    const sync = () => {
      const progress = getSeriesProgress(seriesSlug)
      const slug = progress?.chapterSlug ?? null
      setLastChapterSlug(slug)
      if (slug) {
        const historyItem = getReadingHistoryItem(`/series/${seriesSlug}/${slug}`)
        setLastChapterProgress(historyItem?.progress ?? 0)
      } else {
        setLastChapterProgress(0)
      }
    }

    sync()

    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key === SERIES_PROGRESS_STORAGE_KEY ||
        event.key === READING_HISTORY_STORAGE_KEY
      ) {
        sync()
      }
    }

    window.addEventListener('pageshow', sync)
    window.addEventListener('storage', handleStorage)
    window.addEventListener(READING_HISTORY_CHANGED_EVENT, sync)

    return () => {
      window.removeEventListener('pageshow', sync)
      window.removeEventListener('storage', handleStorage)
      window.removeEventListener(READING_HISTORY_CHANGED_EVENT, sync)
    }
  }, [seriesSlug])

  const value = React.useMemo(
    () => ({ lastChapterSlug, lastChapterProgress }),
    [lastChapterSlug, lastChapterProgress],
  )

  return (
    <SeriesProgressContext.Provider value={value}>
      {children}
    </SeriesProgressContext.Provider>
  )
}

interface SeriesReadingCtaProps {
  seriesSlug: string
  chapters: Array<{
    slug: string
    title: string
  }>
}

export function SeriesReadingCta({ seriesSlug, chapters }: SeriesReadingCtaProps) {
  const { lastChapterSlug } = React.useContext(SeriesProgressContext)
  const firstChapter = chapters[0]

  if (!firstChapter) return null

  const resumedChapter = lastChapterSlug
    ? chapters.find((chapter) => chapter.slug === lastChapterSlug) ?? null
    : null

  const targetChapter = resumedChapter ?? firstChapter

  return (
    <div>
      <Link
        href={
          resumedChapter
            ? `/series/${seriesSlug}/${targetChapter.slug}?resume=1`
            : `/series/${seriesSlug}/${targetChapter.slug}`
        }
        prefetch={false}
        className="group inline-flex h-9 max-w-full items-center gap-1 rounded-md bg-foreground px-4 text-xs font-medium text-background shadow-[0_1px_2px_rgba(28,24,18,0.2),inset_0_1px_0_rgba(255,255,255,0.14)] transition-all hover:opacity-92"
      >
        {resumedChapter ? (
          <>
            <span className="shrink-0">继续阅读</span>
            <span className="shrink-0 opacity-50">·</span>
            <span className="truncate">{resumedChapter.title}</span>
          </>
        ) : (
          <span>开始阅读第一章</span>
        )}
        <ChevronRight
          className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5"
          strokeWidth={1.85}
        />
      </Link>
    </div>
  )
}

interface ChapterLastReadBadgeProps {
  chapterSlug: string
}

export function ChapterLastReadBadge({ chapterSlug }: ChapterLastReadBadgeProps) {
  const { lastChapterSlug, lastChapterProgress } = React.useContext(
    SeriesProgressContext,
  )

  if (!lastChapterSlug || lastChapterSlug !== chapterSlug) {
    return null
  }

  return (
    <span className="inline-flex shrink-0 items-center rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium leading-none tabular-nums text-primary">
      {lastChapterProgress >= 95
        ? '上次已读完'
        : lastChapterProgress > 0
          ? `上次读到 ${lastChapterProgress}%`
          : '上次读到'}
    </span>
  )
}
