'use client'

import { ChevronDown, ChevronLeft, ChevronRight, PanelLeft, PanelLeftClose, X } from 'lucide-react'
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
        <div className="mb-4 flex shrink-0 items-start justify-between gap-2 border-b border-border/70 pb-3">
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
              className="-mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground/70 transition-colors hover:bg-muted/80 hover:text-foreground"
            >
              <PanelLeftClose className="h-3.5 w-3.5" strokeWidth={1.7} />
            </button>
          )}
          {onPinDesktop && (
            <button
              type="button"
              onClick={onPinDesktop}
              aria-label="固定章节目录"
              title="固定章节目录"
              className="-mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground/70 transition-colors hover:bg-muted/80 hover:text-foreground"
            >
              <PanelLeft className="h-3.5 w-3.5" strokeWidth={1.7} />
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
  sectionGroup,
}: Pick<SeriesSidebarProps, 'series' | 'groups' | 'currentChapterSlug'> & {
  sectionGroup?: string | null
}) {
  const [mobileOpen, setMobileOpen] = React.useState(false)
  const touchStartYRef = React.useRef<number | null>(null)
  const totalChapters = React.useMemo(
    () => groups.reduce((sum, group) => sum + group.chapters.length, 0),
    [groups],
  )

  React.useEffect(() => {
    const onOpen = () => setMobileOpen(true)
    window.addEventListener('lib:open-series-drawer', onOpen)
    return () => window.removeEventListener('lib:open-series-drawer', onOpen)
  }, [])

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

  const handleHeaderTouchStart = (event: React.TouchEvent) => {
    touchStartYRef.current = event.touches[0]?.clientY ?? null
  }

  const handleHeaderTouchEnd = (event: React.TouchEvent) => {
    if (touchStartYRef.current === null) return
    const endY = event.changedTouches[0]?.clientY ?? touchStartYRef.current
    if (endY - touchStartYRef.current > 48) {
      setMobileOpen(false)
    }
    touchStartYRef.current = null
  }

  return (
    <>
      <div className="mx-auto mb-4 max-w-[760px] sm:mb-5 lg:hidden">
        <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <Link
            href={`/series/${series.slug}`}
            prefetch={false}
            className="group inline-flex min-w-0 shrink items-center gap-1 transition-colors hover:text-foreground"
          >
            <ChevronLeft
              className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:-translate-x-0.5"
              strokeWidth={1.75}
            />
            <span className="truncate">{series.title}</span>
          </Link>
          {sectionGroup && (
            <>
              <span className="shrink-0 text-border">/</span>
              <span className="truncate text-muted-foreground/85">{sectionGroup}</span>
            </>
          )}
        </div>
      </div>

      {mobileOpen && (
        <div
          data-annotation-ui="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 backdrop-blur-[2px] sm:p-5 lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="章节目录"
            className="flex max-h-[75vh] w-full flex-col rounded-t-2xl border-t border-border/80 bg-background px-5 pb-[max(1.25rem,calc(0.75rem+env(safe-area-inset-bottom)))] pt-2.5 shadow-[0_-12px_40px_-12px_rgba(0,0,0,0.16)] animate-in fade-in-0 slide-in-from-bottom-4 duration-200 dark:shadow-[0_-16px_44px_-12px_rgba(0,0,0,0.65)] sm:max-w-lg sm:rounded-2xl sm:border sm:pb-5 sm:pt-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              onTouchStart={handleHeaderTouchStart}
              onTouchEnd={handleHeaderTouchEnd}
              className="mb-3 shrink-0 border-b border-border/60 pb-2.5"
            >
              <div
                aria-hidden="true"
                className="mx-auto mb-2.5 h-1 w-9 rounded-full bg-border/80 sm:hidden"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-baseline gap-2">
                  <Link
                    href={`/series/${series.slug}`}
                    prefetch={false}
                    onClick={() => setMobileOpen(false)}
                    className="truncate text-sm font-medium text-foreground transition-colors hover:text-primary"
                  >
                    {series.title}
                  </Link>
                  {totalChapters > 0 && (
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {totalChapters} 篇
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="关闭章节目录"
                  className="-mr-1.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground active:scale-95"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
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

export function SeriesCollapsedBar({
  series,
  groups,
  currentChapterSlug,
  sectionGroup,
  onPinDesktop,
}: Pick<SeriesSidebarProps, 'series' | 'groups' | 'currentChapterSlug'> & {
  sectionGroup?: string | null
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
    }, 150)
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
    <div className="lib-series-collapsed-bar mb-3 hidden">
      <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
        <div
          className="relative inline-flex min-w-0 max-w-full shrink items-center"
          onMouseEnter={handleOpen}
          onMouseLeave={handleScheduleClose}
        >
          <Link
            href={`/series/${series.slug}`}
            prefetch={false}
            onFocus={handleOpen}
            aria-expanded={open}
            title={`悬停预览目录，点击返回「${series.title}」`}
            className="group inline-flex max-w-full items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <ChevronLeft
              className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:-translate-x-0.5"
              strokeWidth={1.75}
            />
            <span className="truncate">{series.title}</span>
          </Link>

          <div
            className={cn(
              'absolute left-0 top-full z-40 pt-2 transition-[opacity,transform] duration-150 ease-out',
              open
                ? 'pointer-events-auto translate-y-0 opacity-100'
                : 'pointer-events-none -translate-y-1 opacity-0',
            )}
          >
            <div className="flex max-h-[min(70vh,540px)] w-[320px] flex-col rounded-xl border border-border/80 bg-background/95 p-4 shadow-[0_12px_32px_-10px_rgba(0,0,0,0.12),0_2px_8px_-2px_rgba(0,0,0,0.05)] backdrop-blur-md supports-[backdrop-filter]:bg-background/90 dark:bg-card/95 dark:shadow-[0_16px_40px_-10px_rgba(0,0,0,0.6)]">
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
        </div>

        {sectionGroup && (
          <>
            <span className="shrink-0 text-border">/</span>
            <span className="truncate text-muted-foreground/85">{sectionGroup}</span>
          </>
        )}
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
      <div className="sticky top-[84px] flex max-h-[calc(100vh-6.5rem)] flex-col pr-2">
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
