'use client'

import { useRouter } from 'next/navigation'
import * as React from 'react'

import { startNavigationProgress } from '@/components/layout/NavigationProgress'
import { ReaderFocusFloatingBar } from '@/components/reader/ReaderPreferencesProvider'
import {
  SeriesCollapsedBar,
  SeriesMobileNavBar,
  SeriesSidebar,
  type SidebarChapterGroup,
  type SidebarSeriesInfo,
} from '@/components/reader/SeriesSidebar'
import { saveSeriesProgress } from '@/lib/reading-progress'
import { cn } from '@/lib/utils'

const STORAGE_KEY = 'lib-series-sidebar-collapsed'
const COLLAPSED_HTML_CLASS = 'series-sidebar-collapsed'

export function SeriesInlineOnly({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('lib-series-inline-only xl:hidden', className)}>
      {children}
    </div>
  )
}

interface SeriesChapterShellProps {
  series: SidebarSeriesInfo
  groups: SidebarChapterGroup[]
  currentChapterSlug: string
  sectionGroup?: string | null
  hasBilingual?: boolean
  toc: React.ReactNode
  children: React.ReactNode
}

export function SeriesChapterShell({
  series,
  groups,
  currentChapterSlug,
  sectionGroup,
  hasBilingual = true,
  toc,
  children,
}: SeriesChapterShellProps) {
  const router = useRouter()

  React.useEffect(() => {
    try {
      const isCollapsed = window.localStorage.getItem(STORAGE_KEY) === '1'
      document.documentElement.classList.toggle(COLLAPSED_HTML_CLASS, isCollapsed)
    } catch {
      // Ignore storage errors
    }
  }, [])

  React.useEffect(() => {
    saveSeriesProgress(series.slug, currentChapterSlug)
  }, [series.slug, currentChapterSlug])

  React.useEffect(() => {
    const flat = groups.flatMap((g) => g.chapters)
    const idx = flat.findIndex((c) => c.slug === currentChapterSlug)
    if (idx < 0) return
    const prevChapter = idx > 0 ? flat[idx - 1] : null
    const nextChapter = idx < flat.length - 1 ? flat[idx + 1] : null

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
      if (e.key !== '[' && e.key !== ']') return
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      const targetChapter = e.key === '[' ? prevChapter : nextChapter
      if (!targetChapter) return
      e.preventDefault()
      startNavigationProgress()
      router.push(`/series/${series.slug}/${targetChapter.slug}`)
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [groups, currentChapterSlug, series.slug, router])

  const toggleCollapsed = React.useCallback((next: boolean) => {
    document.documentElement.classList.toggle(COLLAPSED_HTML_CLASS, next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
    } catch {
      // Ignore storage errors
    }
  }, [])

  return (
    <>
      <SeriesMobileNavBar
        series={series}
        groups={groups}
        currentChapterSlug={currentChapterSlug}
        sectionGroup={sectionGroup}
      />

      <div className="lib-series-grid grid grid-cols-1 gap-4 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[210px_minmax(0,1fr)_200px]">
        <div className="lib-series-left hidden h-full lg:block">
          <SeriesSidebar
            series={series}
            groups={groups}
            currentChapterSlug={currentChapterSlug}
            onCollapseDesktop={() => toggleCollapsed(true)}
          />
        </div>

        <article className="lib-series-article mx-auto w-full min-w-0 max-w-[760px] lg:max-w-[700px]">
          <SeriesCollapsedBar
            series={series}
            groups={groups}
            currentChapterSlug={currentChapterSlug}
            sectionGroup={sectionGroup}
            onPinDesktop={() => toggleCollapsed(false)}
          />
          {children}
        </article>

        <div className="lib-series-toc hidden h-full xl:block">
          <div className="sticky top-[85px] max-h-[calc(100vh-6.75rem)] pr-2 will-change-transform [backface-visibility:hidden] [transform:translate3d(0,0,0)]">
            {toc}
          </div>
        </div>
      </div>
      <ReaderFocusFloatingBar hasBilingual={hasBilingual} />
    </>
  )
}
