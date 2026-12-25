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
  variant?: 'sidebar' | 'popover' | 'drawer'
  onNavigate?: () => void
  onPinDesktop?: () => void
  hideHeader?: boolean
  visible?: boolean
}

function SidebarContent({
  series,
  groups,
  currentChapterSlug,
  variant = 'sidebar',
  onNavigate,
  onCollapseDesktop,
  onPinDesktop,
  hideHeader = false,
  visible = true,
}: SidebarContentProps) {
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({})
  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null)
  const activeLinkRef = React.useRef<HTMLAnchorElement | null>(null)

  const { totalChapters, chapterNumbers } = React.useMemo(() => {
    const map = new Map<string | number, number>()
    let running = 0
    for (const group of groups) {
      for (const chapter of group.chapters) {
        running += 1
        map.set(chapter.id, running)
      }
    }
    return { totalChapters: running, chapterNumbers: map }
  }, [groups])

  const isPopover = variant === 'popover'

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
        <div
          className={cn(
            'flex shrink-0 items-start justify-between gap-3 border-b',
            isPopover
              ? 'border-border/80 bg-muted/35 px-4 py-3'
              : 'mb-3 border-border/75 pb-3',
          )}
        >
          <div className="min-w-0 flex-1">
            <Link
              href={`/series/${series.slug}`}
              prefetch={false}
              onClick={onNavigate}
              className={cn(
                'line-clamp-2 font-serif font-semibold leading-snug tracking-[-0.015em] text-foreground transition-colors hover:text-primary',
                isPopover ? 'text-[14.5px]' : 'text-[15px]',
              )}
            >
              {series.title}
            </Link>
            {totalChapters > 0 && (
              <div className="mt-0.5 text-[11px] tabular-nums text-muted-foreground/80">
                共 {totalChapters} 篇
              </div>
            )}
          </div>
          {onCollapseDesktop && (
            <button
              type="button"
              onClick={onCollapseDesktop}
              aria-label="收起章节目录"
              title="收起章节目录"
              className="-mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground/75 transition-colors hover:bg-muted/80 hover:text-foreground"
            >
              <PanelLeftClose className="h-3.5 w-3.5" strokeWidth={1.7} />
            </button>
          )}
          {onPinDesktop && (
            <button
              type="button"
              onClick={onPinDesktop}
              aria-label="固定到左侧栏"
              title="固定到左侧栏"
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-border/85 bg-card px-2 text-[11px] font-medium text-muted-foreground shadow-[0_1px_0_rgba(28,24,18,0.06)] transition-colors hover:border-foreground/20 hover:text-foreground"
            >
              <PanelLeft className="h-3 w-3" strokeWidth={1.75} />
              <span>固定</span>
            </button>
          )}
        </div>
      )}

      <div
        ref={scrollContainerRef}
        className={cn(
          'lib-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain',
          isPopover ? 'p-2' : '-mx-2 px-2 pr-1',
        )}
      >
        <nav aria-label="章节目录" className={cn(isPopover ? 'space-y-2.5' : 'space-y-3.5 pb-2')}>
          {groups.map((group) => {
            const isCollapsed = Boolean(collapsed[group.title])
            const showGroupHeader = groups.length > 1 || group.title !== '全部章节'

            return (
              <div key={group.title} className="space-y-1">
                {showGroupHeader && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.title)}
                    className="flex w-full items-center justify-between rounded-md px-2 py-1 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-muted/55 hover:text-foreground"
                  >
                    <span className="truncate">{group.title}</span>
                    {isCollapsed ? (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" strokeWidth={1.75} />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" strokeWidth={1.75} />
                    )}
                  </button>
                )}

                {!isCollapsed && (
                  <ul
                    className={cn(
                      'space-y-0.5',
                      showGroupHeader && 'ml-2 border-l border-border/65 pl-2',
                    )}
                  >
                    {group.chapters.map((chapter) => {
                      const active = chapter.slug === currentChapterSlug
                      const chapterNumber = chapterNumbers.get(chapter.id) ?? 1
                      return (
                        <li key={chapter.id}>
                          <Link
                            ref={active ? activeLinkRef : undefined}
                            href={`/series/${series.slug}/${chapter.slug}`}
                            prefetch={false}
                            onClick={onNavigate}
                            aria-current={active ? 'page' : undefined}
                            className={cn(
                              'group/ch flex items-baseline gap-2.5 rounded-lg px-2.5 py-2 text-[13px] leading-snug transition-colors',
                              active
                                ? 'bg-primary/[0.08] font-medium text-primary'
                                : 'text-foreground/80 hover:bg-muted/65 hover:text-foreground',
                            )}
                          >
                            <span
                              className={cn(
                                'w-4 shrink-0 font-mono text-[11px] tabular-nums transition-colors',
                                active
                                  ? 'font-medium text-primary/85'
                                  : 'text-muted-foreground/65 group-hover/ch:text-muted-foreground',
                              )}
                            >
                              {String(chapterNumber).padStart(2, '0')}
                            </span>
                            <span className="line-clamp-2 min-w-0 flex-1">{chapter.title}</span>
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
              <span className="shrink-0 text-muted-foreground/45" aria-hidden="true">/</span>
              <span className="truncate text-muted-foreground/85">{sectionGroup}</span>
            </>
          )}
        </div>
      </div>

      {mobileOpen && (
        <div
          data-annotation-ui="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 backdrop-blur-[2px] sm:p-5 lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="章节目录"
            className="flex max-h-[75vh] w-full flex-col rounded-t-2xl border-t border-border bg-card px-5 pb-[max(1.25rem,calc(0.75rem+env(safe-area-inset-bottom)))] pt-3.5 shadow-[0_-12px_40px_-12px_rgba(28,24,18,0.18)] animate-in fade-in-0 slide-in-from-bottom-4 duration-200 dark:shadow-[0_-16px_44px_-12px_rgba(0,0,0,0.7)] sm:max-w-lg sm:rounded-2xl sm:border sm:pb-5 sm:pt-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              onTouchStart={handleHeaderTouchStart}
              onTouchEnd={handleHeaderTouchEnd}
              className="mb-3 shrink-0 border-b border-border/80 pb-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-baseline gap-2">
                  <Link
                    href={`/series/${series.slug}`}
                    prefetch={false}
                    onClick={() => setMobileOpen(false)}
                    className="truncate font-serif text-[15px] font-semibold tracking-[-0.015em] text-foreground transition-colors hover:text-primary"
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
                  className="-mr-1.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground active:scale-95"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>
            <SidebarContent
              series={series}
              groups={groups}
              currentChapterSlug={currentChapterSlug}
              variant="drawer"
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
            <div className="lib-surface-popover flex max-h-[min(68vh,500px)] w-[296px] flex-col overflow-hidden rounded-xl bg-card">
              <SidebarContent
                series={series}
                groups={groups}
                currentChapterSlug={currentChapterSlug}
                variant="popover"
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
            <span className="shrink-0 text-muted-foreground/45" aria-hidden="true">/</span>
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
      <div className="sticky top-[85px] flex max-h-[calc(100vh-6.75rem)] flex-col pr-2 will-change-transform [backface-visibility:hidden] [transform:translate3d(0,0,0)]">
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
