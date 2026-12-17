'use client'

import * as React from 'react'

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

const SeriesShellContext = React.createContext<{ collapsed: boolean }>({
  collapsed: false,
})

export function SeriesInlineOnly({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  const { collapsed } = React.useContext(SeriesShellContext)
  return (
    <div className={cn(collapsed ? 'lg:hidden' : 'xl:hidden', className)}>
      {children}
    </div>
  )
}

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

  const shellContextValue = React.useMemo(() => ({ collapsed }), [collapsed])

  return (
    <SeriesShellContext.Provider value={shellContextValue}>
      <SeriesMobileNavBar
        series={series}
        groups={groups}
        currentChapterSlug={currentChapterSlug}
      />

      <div
        className={cn(
          'grid grid-cols-1 gap-4 lg:gap-10',
          collapsed
            ? 'lg:grid-cols-[minmax(0,720px)_minmax(200px,1fr)] xl:grid-cols-[minmax(0,760px)_minmax(220px,1fr)] xl:gap-16'
            : 'lg:grid-cols-[210px_minmax(0,1fr)] xl:grid-cols-[210px_minmax(0,1fr)_200px]',
        )}
      >
        {!collapsed && (
          <div className="hidden h-full lg:block">
            <SeriesSidebar
              series={series}
              groups={groups}
              currentChapterSlug={currentChapterSlug}
              desktopCollapsed={collapsed}
              onCollapseDesktop={() => toggleCollapsed(true)}
            />
          </div>
        )}

        <article
          className={cn(
            'mx-auto w-full min-w-0',
            collapsed
              ? 'max-w-[760px] lg:mx-0 lg:max-w-none'
              : 'max-w-[760px] lg:max-w-[700px]',
          )}
        >
          {collapsed && (
            <SeriesCollapsedBar
              series={series}
              groups={groups}
              currentChapterSlug={currentChapterSlug}
              onPinDesktop={() => toggleCollapsed(false)}
            />
          )}
          {children}
        </article>

        <div className={cn('hidden h-full', collapsed ? 'lg:block' : 'xl:block')}>
          <div className="sticky top-[84px] max-h-[calc(100vh-6.5rem)] pr-2">
            {toc}
          </div>
        </div>
      </div>
    </SeriesShellContext.Provider>
  )
}
