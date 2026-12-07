'use client'

import { ChevronRight } from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'

import {
  getSeriesProgress,
  SERIES_PROGRESS_STORAGE_KEY,
} from '@/lib/reading-progress'

interface SeriesProgressContextValue {
  lastChapterSlug: string | null
}

const SeriesProgressContext = React.createContext<SeriesProgressContextValue>({
  lastChapterSlug: null,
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

  React.useEffect(() => {
    const sync = () => {
      const progress = getSeriesProgress(seriesSlug)
      setLastChapterSlug(progress?.chapterSlug ?? null)
    }

    sync()

    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === SERIES_PROGRESS_STORAGE_KEY) {
        sync()
      }
    }

    window.addEventListener('pageshow', sync)
    window.addEventListener('storage', handleStorage)

    return () => {
      window.removeEventListener('pageshow', sync)
      window.removeEventListener('storage', handleStorage)
    }
  }, [seriesSlug])

  const value = React.useMemo(() => ({ lastChapterSlug }), [lastChapterSlug])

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
        href={`/series/${seriesSlug}/${targetChapter.slug}`}
        prefetch={false}
        className="group inline-flex h-9 max-w-full items-center gap-1 rounded-md bg-foreground px-4 text-xs font-medium text-background transition-opacity hover:opacity-90"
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
  const { lastChapterSlug } = React.useContext(SeriesProgressContext)

  if (!lastChapterSlug || lastChapterSlug !== chapterSlug) {
    return null
  }

  return (
    <span className="inline-flex shrink-0 items-center rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium leading-none text-primary">
      上次读到
    </span>
  )
}
