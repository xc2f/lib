'use client'

import { List } from 'lucide-react'
import * as React from 'react'

import {
  SeriesSidebar,
  type SidebarChapterGroup,
  type SidebarSeriesInfo,
} from '@/components/reader/SeriesSidebar'
import { saveSeriesProgress } from '@/lib/reading-progress'
import { cn } from '@/lib/utils'

const STORAGE_KEY = 'lib-series-sidebar-collapsed'

interface SeriesChapterShellProps {
  series: SidebarSeriesInfo
  groups: SidebarChapterGroup[]
  currentChapterSlug: string
  toc: React.ReactNode
  children: React.ReactNode
}

export function SeriesChapterShell({
  series,
  groups,
  currentChapterSlug,
  toc,
  children,
}: SeriesChapterShellProps) {
  const [collapsed, setCollapsed] = React.useState(false)

  React.useEffect(() => {
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === '1') {
        setCollapsed(true)
      }
    } catch {
      // Ignore storage errors
    }
  }, [])

  React.useEffect(() => {
    saveSeriesProgress(series.slug, currentChapterSlug)
  }, [series.slug, currentChapterSlug])

  const toggleCollapsed = React.useCallback((next: boolean) => {
    setCollapsed(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
    } catch {
      // Ignore storage errors
    }
  }, [])

  return (
    <div
      className={cn(
        'grid grid-cols-1 gap-4 lg:gap-10',
        collapsed
          ? 'xl:grid-cols-[minmax(0,760px)_minmax(220px,1fr)] xl:gap-16'
          : 'lg:grid-cols-[210px_minmax(0,1fr)] xl:grid-cols-[210px_minmax(0,1fr)_200px]',
      )}
    >
      <div className={cn(collapsed && 'lg:hidden')}>
        <SeriesSidebar
          series={series}
          groups={groups}
          currentChapterSlug={currentChapterSlug}
          desktopCollapsed={collapsed}
          onCollapseDesktop={() => toggleCollapsed(true)}
        />
      </div>

      <article
        className={cn(
          'w-full min-w-0',
          !collapsed && 'mx-auto max-w-[700px]',
        )}
      >
        {collapsed && (
          <div className="mb-3 hidden lg:block">
            <button
              type="button"
              onClick={() => toggleCollapsed(false)}
              className="inline-flex items-center gap-1.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <List className="h-3.5 w-3.5" strokeWidth={1.65} />
              <span>{series.title}</span>
            </button>
          </div>
        )}
        {children}
      </article>

      <div className="hidden xl:block">
        <div className="sticky top-[100px] max-h-[calc(100vh-7.5rem)] pr-2">
          {toc}
        </div>
      </div>
    </div>
  )
}
