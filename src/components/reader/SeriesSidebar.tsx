'use client'

import { ChevronDown, ChevronRight, ChevronsLeft, ChevronsRight, Menu, PanelLeft, X } from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'

import { cn } from '@/lib/utils'

export interface SidebarSeriesInfo {
  title: string
  slug: string
}

export interface SidebarChapterItem {
  id: number | string
  slug: string
  title: string
}

export interface SidebarChapterGroup {
  title: string
  chapters: SidebarChapterItem[]
}

interface SeriesSidebarProps {
  series: SidebarSeriesInfo
  groups: SidebarChapterGroup[]
  currentChapterSlug: string
  onCollapseDesktop?: () => void
  desktopCollapsed?: boolean
}

interface SidebarContentProps extends SeriesSidebarProps {
  onNavigate?: () => void
  onPinDesktop?: () => void
  hideHeader?: boolean
  visible?: boolean
}

function SidebarContent({
  series,
  groups,
  currentChapterSlug,
  onNavigate,
  onCollapseDesktop,
  onPinDesktop,
  hideHeader = false,
  visible = true,
}: SidebarContentProps) {
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({})
  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null)
  const activeLinkRef = React.useRef<HTMLAnchorElement | null>(null)

  const toggleGroup = (title: string) => {
    setCollapsed((prev) => ({ ...prev, [title]: !prev[title] }))
  }

  React.useEffect(() => {
    if (!visible) return
    const frameId = window.requestAnimationFrame(() => {
      const container = scrollContainerRef.current
      const activeEl = activeLinkRef.current
      if (!container || !activeEl) return

      const containerRect = container.getBoundingClientRect()
      const activeRect = activeEl.getBoundingClientRect()
      const isInView =
        activeRect.top >= containerRect.top + 12 &&
        activeRect.bottom <= containerRect.bottom - 12

      if (!isInView) {
        const targetTop =
          container.scrollTop +
          (activeRect.top - containerRect.top) -
          container.clientHeight / 2 +
          activeRect.height / 2
        container.scrollTo({ top: Math.max(0, targetTop), behavior: 'auto' })
      }
    })

    return () => window.cancelAnimationFrame(frameId)
  }, [visible, currentChapterSlug])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {!hideHeader && (
        <div className="mb-4 flex shrink-0 items-center justify-between gap-2 border-b border-border/70 pb-3">
          <Link
            href={`/series/${series.slug}`}
            prefetch={false}
            onClick={onNavigate}
            className="line-clamp-2 text-sm font-semibold leading-snug text-foreground hover:text-primary"
          >
            {series.title}
          </Link>
          {onCollapseDesktop && (
            <button
              type="button"
              onClick={onCollapseDesktop}
              aria-label="收起章节目录"
              title="收起章节目录"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground/70 transition-colors hover:bg-muted/80 hover:text-foreground"
            >
              <ChevronsLeft className="h-3.5 w-3.5" strokeWidth={1.65} />
            </button>
          )}
          {onPinDesktop && (
            <button
              type="button"
              onClick={onPinDesktop}
              aria-label="固定章节目录"
              title="固定章节目录"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground/70 transition-colors hover:bg-muted/80 hover:text-foreground"
            >
              <PanelLeft className="h-3.5 w-3.5" strokeWidth={1.65} />
            </button>
          )}
        </div>
      )}

      <div
        ref={scrollContainerRef}
        className="lib-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1"
      >
        <nav aria-label="章节目录" className="space-y-4 pb-2">
          {groups.map((group) => {
            const isCollapsed = Boolean(collapsed[group.title])
            const showGroupHeader = groups.length > 1 || group.title !== '全部章节'

            return (
              <div key={group.title} className="space-y-1">
                {showGroupHeader && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.title)}
                    className="flex w-full items-center justify-between py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    <span className="truncate">{group.title}</span>
                    {isCollapsed ? (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                    )}
                  </button>
                )}

                {!isCollapsed && (
                  <ul className="space-y-0.5 border-l border-border/60 pl-2.5">
                    {group.chapters.map((chapter) => {
                      const active = chapter.slug === currentChapterSlug
                      return (
                        <li key={chapter.id}>
                          <Link
                            ref={active ? activeLinkRef : undefined}
                            href={`/series/${series.slug}/${chapter.slug}`}
                            prefetch={false}
                            onClick={onNavigate}
                            className={cn(
                              'block rounded py-1.5 text-[13.5px] leading-snug transition-colors',
                              active
                                ? 'font-medium text-primary'
                                : 'text-muted-foreground hover:text-foreground',
                            )}
                          >
                            <span className="line-clamp-2">{chapter.title}</span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )
          })}
        </nav>
      </div>
    </div>
  )
}

export function SeriesMobileNavBar({
  series,
  groups,
  currentChapterSlug,
}: Pick<SeriesSidebarProps, 'series' | 'groups' | 'currentChapterSlug'>) {
  const [mobileOpen, setMobileOpen] = React.useState(false)

  React.useEffect(() => {
    if (!mobileOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [mobileOpen])

  return (
    <>
      <div className="sticky top-[60px] z-30 -mx-5 -mt-6 mb-5 border-b border-border/60 bg-background/85 px-5 py-2 backdrop-blur-md supports-[backdrop-filter]:bg-background/80 sm:-mx-8 sm:px-8 lg:hidden">
        <div className="mx-auto flex max-w-[760px] items-center justify-between gap-3">
          <span className="truncate text-xs font-medium text-foreground">
            {series.title}
          </span>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <Menu className="h-3.5 w-3.5" />
            <span>目录</span>
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-border bg-background p-5 shadow-xl">
            <div className="mb-3 flex shrink-0 items-center justify-between border-b border-border/70 pb-3">
              <Link
                href={`/series/${series.slug}`}
                prefetch={false}
                onClick={() => setMobileOpen(false)}
                className="truncate text-xs font-medium text-muted-foreground hover:text-primary"
              >
                {series.title}
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="关闭目录"
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <SidebarContent
              series={series}
              groups={groups}
              currentChapterSlug={currentChapterSlug}
              hideHeader
              visible={mobileOpen}
              onNavigate={() => setMobileOpen(false)}
            />
          </div>
        </div>
      )}
    </>
  )
}

export function SeriesHoverSidebar({
  series,
  groups,
  currentChapterSlug,
  onPinDesktop,
}: Pick<SeriesSidebarProps, 'series' | 'groups' | 'currentChapterSlug'> & {
  onPinDesktop: () => void
}) {
  const [open, setOpen] = React.useState(false)
  const closeTimerRef = React.useRef<number | null>(null)

  const clearCloseTimer = React.useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }, [])

  const handleOpen = React.useCallback(() => {
    clearCloseTimer()
    setOpen(true)
  }, [clearCloseTimer])

  const handleScheduleClose = React.useCallback(() => {
    clearCloseTimer()
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false)
    }, 160)
  }, [clearCloseTimer])

  React.useEffect(() => {
    return () => clearCloseTimer()
  }, [clearCloseTimer])

  React.useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  return (
    <div
      className="fixed left-0 top-[100px] z-40 hidden lg:block"
      onMouseEnter={handleOpen}
      onMouseLeave={handleScheduleClose}
    >
      <button
        type="button"
        onClick={onPinDesktop}
        onFocus={handleOpen}
        aria-label={`展开「${series.title}」章节目录`}
        aria-expanded={open}
        title={`悬停预览或点击固定「${series.title}」章节目录`}
        className={cn(
          'flex items-center justify-center rounded-r-lg border border-l-0 border-border/75 bg-background/90 py-2.5 pl-1.5 pr-2 text-muted-foreground shadow-sm backdrop-blur-md transition-[opacity,color,background-color] duration-150 hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
          open && 'pointer-events-none opacity-0',
        )}
      >
        <ChevronsRight className="h-4 w-4" strokeWidth={1.65} />
      </button>

      <div
        className={cn(
          'absolute left-3 top-0 flex max-h-[calc(100vh-8.5rem)] w-[252px] origin-top-left flex-col rounded-xl border border-border/80 bg-background/95 p-4 shadow-lg backdrop-blur-md transition-[opacity,transform] duration-150 ease-out supports-[backdrop-filter]:bg-background/90',
          open
            ? 'pointer-events-auto translate-x-0 opacity-100'
            : 'pointer-events-none -translate-x-2 opacity-0',
        )}
      >
        <SidebarContent
          series={series}
          groups={groups}
          currentChapterSlug={currentChapterSlug}
          visible={open}
          onNavigate={() => setOpen(false)}
          onPinDesktop={() => {
            setOpen(false)
            onPinDesktop()
          }}
        />
      </div>
    </div>
  )
}

export function SeriesSidebar({
  series,
  groups,
  currentChapterSlug,
  onCollapseDesktop,
  desktopCollapsed = false,
}: SeriesSidebarProps) {
  if (desktopCollapsed) return null

  return (
    <aside className="hidden h-full lg:block">
      <div className="sticky top-[100px] flex max-h-[calc(100vh-7.5rem)] flex-col pr-2">
        <SidebarContent
          series={series}
          groups={groups}
          currentChapterSlug={currentChapterSlug}
          onCollapseDesktop={onCollapseDesktop}
        />
      </div>
    </aside>
  )
}
