'use client'

import { BookOpen, Languages, ListTree, Pin, StickyNote, X } from 'lucide-react'
import * as React from 'react'

import {
  BilingualModeSwitcher,
  SCROLL_ANCHOR_ADJUSTED_EVENT,
  useBilingualMode,
} from '@/components/bilingual/BilingualProvider'
import { useOptionalAnnotations } from '@/components/reader/AnnotationProvider'
import {
  useOptionalPinnedBlocks,
  useSelectionPinActive,
} from '@/components/reader/PinnedBlocksProvider'
import { ReaderPreferencesControls } from '@/components/reader/ReaderPreferencesProvider'
import { stripInlineMarkdown } from '@/lib/markdown'
import { cn } from '@/lib/utils'
import type { TocItem } from '@/types/cms'

interface MobileReaderDockProps {
  toc: TocItem[]
  hasSeriesChapters?: boolean
  className?: string
}

type ActiveSheet = 'toc' | 'view' | null

function getViewShortLabel(mode: 'zh' | 'en' | 'en-zh' | 'zh-en'): string {
  if (mode === 'en') return '原文'
  if (mode === 'zh') return '中文'
  return '双语'
}

export function MobileReaderDock({
  toc,
  hasSeriesChapters = false,
  className,
}: MobileReaderDockProps) {
  const { mode } = useBilingualMode()
  const annotationCtx = useOptionalAnnotations()
  const pinnedCtx = useOptionalPinnedBlocks()
  const selectionPinActive = useSelectionPinActive()

  const [dockVisible, setDockVisible] = React.useState(true)
  const [activeSheet, setActiveSheet] = React.useState<ActiveSheet>(null)
  const [activeTocId, setActiveTocId] = React.useState<string>(toc[0]?.id ?? '')
  const touchStartYRef = React.useRef<number | null>(null)
  const dockNavRef = React.useRef<HTMLElement | null>(null)

  const hasToc = toc.length > 0
  const showOriginal = mode === 'en' || mode === 'en-zh'
  const showBilingual = mode === 'en-zh' || mode === 'zh-en'
  const noteCount = annotationCtx?.annotations.length ?? 0
  const unlocked = annotationCtx?.unlocked ?? false
  const pinCount = pinnedCtx?.items.length ?? 0
  const pinExpanded = pinnedCtx?.mobileExpanded ?? false

  const suppressedByOverlay = Boolean(
    activeSheet ||
      annotationCtx?.activePopover ||
      annotationCtx?.pendingSelection ||
      selectionPinActive,
  )
  const shouldShowDock = dockVisible && !suppressedByOverlay

  // Signal BackToTop & JumpBack pill to lift above the floating dock whenever the dock is actually visible
  React.useEffect(() => {
    const navEl = dockNavRef.current
    if (!navEl) return

    const syncDockOffset = () => {
      const isRendered = navEl.getBoundingClientRect().height > 0
      if (isRendered && shouldShowDock) {
        document.documentElement.style.setProperty(
          '--lib-dock-offset',
          'max(3.5rem, calc(2.75rem + env(safe-area-inset-bottom)))',
        )
      } else if (isRendered) {
        document.documentElement.style.setProperty(
          '--lib-dock-offset',
          'env(safe-area-inset-bottom, 0px)',
        )
      } else {
        document.documentElement.style.removeProperty('--lib-dock-offset')
      }
    }

    syncDockOffset()
    const observer = new ResizeObserver(syncDockOffset)
    observer.observe(navEl)
    window.addEventListener('resize', syncDockOffset, { passive: true })

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', syncDockOffset)
      document.documentElement.style.removeProperty('--lib-dock-offset')
    }
  }, [shouldShowDock])

  // Smart scroll show/hide: hide on downward scroll, reveal on upward scroll or near top/bottom
  React.useEffect(() => {
    let lastY = window.scrollY
    let ticking = false

    const updateVisibility = () => {
      const currentY = window.scrollY
      const delta = currentY - lastY
      const nearTop = currentY < 80
      const nearBottom =
        window.innerHeight + currentY >= document.documentElement.scrollHeight - 120

      if (nearTop || nearBottom) {
        setDockVisible(true)
        lastY = currentY
      } else if (delta > 14) {
        setDockVisible(false)
        lastY = currentY
      } else if (delta < -10) {
        setDockVisible(true)
        lastY = currentY
      }
      ticking = false
    }

    const onScroll = () => {
      if (!ticking) {
        ticking = true
        window.requestAnimationFrame(updateVisibility)
      }
    }

    const onAnchorAdjusted = () => {
      lastY = window.scrollY
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener(SCROLL_ANCHOR_ADJUSTED_EVENT, onAnchorAdjusted)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener(SCROLL_ANCHOR_ADJUSTED_EVENT, onAnchorAdjusted)
    }
  }, [])

  // Track active heading so TOC sheet highlights current reading position
  React.useEffect(() => {
    if (!hasToc) return
    let observer: IntersectionObserver | null = null

    const attach = () => {
      observer?.disconnect()
      const els = toc
        .map((item) => document.getElementById(item.id))
        .filter((el): el is HTMLElement => Boolean(el))
      if (els.length === 0) return

      observer = new IntersectionObserver(
        (entries) => {
          const visible = entries
            .filter((e) => e.isIntersecting)
            .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
          if (visible.length > 0) {
            setActiveTocId(visible[0].target.id)
          }
        },
        { rootMargin: '-88px 0px -68% 0px', threshold: 0 },
      )
      els.forEach((el) => observer?.observe(el))
    }

    attach()
    window.addEventListener('lib:content-ready', attach)
    return () => {
      observer?.disconnect()
      window.removeEventListener('lib:content-ready', attach)
    }
  }, [toc, hasToc])

  // Lock body scroll & handle Escape when a bottom sheet is open
  React.useEffect(() => {
    if (!activeSheet) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActiveSheet(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [activeSheet])

  const handleSheetTouchStart = (event: React.TouchEvent) => {
    touchStartYRef.current = event.touches[0]?.clientY ?? null
  }

  const handleSheetTouchEnd = (event: React.TouchEvent) => {
    if (touchStartYRef.current === null) return
    const endY = event.changedTouches[0]?.clientY ?? touchStartYRef.current
    if (endY - touchStartYRef.current > 48) {
      setActiveSheet(null)
    }
    touchStartYRef.current = null
  }

  return (
    <>
      {/* Floating capsule dock */}
      <div
        data-annotation-ui="true"
        className={cn(
          'pointer-events-none fixed inset-x-0 bottom-[max(1.25rem,calc(0.5rem+env(safe-area-inset-bottom)))] z-40 flex items-center justify-center gap-1.5 px-3 transition-[opacity,transform] duration-200 ease-out sm:gap-2 sm:px-4',
          shouldShowDock
            ? 'translate-y-0 opacity-100'
            : 'translate-y-6 opacity-0',
          className,
        )}
      >
        <nav
          ref={dockNavRef}
          aria-label="阅读快捷工具栏"
          className={cn(
            'inline-flex shrink-0 items-center gap-0.5 rounded-full border border-border/80 bg-background/95 p-1 text-[11.5px] shadow-[0_8px_28px_-8px_rgba(0,0,0,0.14),0_2px_8px_-2px_rgba(0,0,0,0.06)] backdrop-blur-md supports-[backdrop-filter]:bg-background/90 dark:bg-card/95 dark:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.6)] dark:supports-[backdrop-filter]:bg-card/90 sm:text-xs',
            shouldShowDock ? 'pointer-events-auto' : 'pointer-events-none',
          )}
        >
          {hasSeriesChapters && (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('lib:open-series-drawer'))}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2 font-medium text-foreground/85 transition-colors hover:bg-muted/70 hover:text-foreground active:scale-95 sm:h-9 sm:gap-1.5 sm:px-3 lg:hidden"
            >
              <BookOpen className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1.75} />
              <span>章节</span>
            </button>
          )}

          {hasToc && (
            <button
              type="button"
              onClick={() => setActiveSheet('toc')}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2 font-medium text-foreground/85 transition-colors hover:bg-muted/70 hover:text-foreground active:scale-95 sm:h-9 sm:gap-1.5 sm:px-3"
            >
              <ListTree className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1.75} />
              <span>目录</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveSheet('view')}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2 font-medium text-foreground/85 transition-colors hover:bg-muted/70 hover:text-foreground active:scale-95 sm:h-9 sm:gap-1.5 sm:px-3"
          >
            <Languages className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1.75} />
            <span>{getViewShortLabel(mode)}</span>
          </button>

          {annotationCtx && (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('lib:open-annotations-drawer'))}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2 font-medium text-foreground/85 transition-colors hover:bg-muted/70 hover:text-foreground active:scale-95 sm:h-9 sm:gap-1.5 sm:px-3"
            >
              <StickyNote className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1.75} />
              <span>笔记</span>
              {noteCount > 0 && (
                <span className="tabular-nums text-[11px] font-normal text-muted-foreground">
                  {noteCount}
                </span>
              )}
              {unlocked && (
                <span
                  className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                  aria-label="已解锁编辑"
                />
              )}
            </button>
          )}
        </nav>

        {pinnedCtx && pinCount > 0 && (
          <button
            type="button"
            onClick={() => pinnedCtx.setMobileExpanded((open) => !open)}
            aria-expanded={pinExpanded}
            aria-label={`查看已钉住内容（${pinCount} 处）`}
            className={cn(
              'relative inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full border border-border/80 bg-background/95 shadow-[0_8px_28px_-8px_rgba(0,0,0,0.14),0_2px_8px_-2px_rgba(0,0,0,0.06)] backdrop-blur-md transition-colors active:scale-95 supports-[backdrop-filter]:bg-background/90 dark:bg-card/95 dark:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.6)] dark:supports-[backdrop-filter]:bg-card/90 sm:h-[46px] sm:w-[46px]',
              shouldShowDock ? 'pointer-events-auto' : 'pointer-events-none',
              pinExpanded
                ? 'border-primary/40 text-primary'
                : 'text-foreground/85 hover:text-foreground',
            )}
          >
            <Pin className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={1.75} />
            <span className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground px-1 font-mono text-[10px] font-medium leading-none tabular-nums text-background">
              {pinCount}
            </span>
          </button>
        )}
      </div>

      {/* Bottom sheet: View (bilingual mode) */}
      {activeSheet === 'view' && (
        <div
          data-annotation-ui="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 backdrop-blur-[2px] sm:p-5"
          onClick={() => setActiveSheet(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="阅读视图设置"
            className="w-full rounded-t-2xl border-t border-border/80 bg-background px-5 pb-[max(1.25rem,calc(0.75rem+env(safe-area-inset-bottom)))] pt-2.5 shadow-[0_-12px_40px_-12px_rgba(0,0,0,0.16)] animate-in fade-in-0 slide-in-from-bottom-4 duration-200 dark:shadow-[0_-16px_44px_-12px_rgba(0,0,0,0.65)] sm:max-w-lg sm:rounded-2xl sm:border sm:pb-5 sm:pt-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              onTouchStart={handleSheetTouchStart}
              onTouchEnd={handleSheetTouchEnd}
              className="mb-3.5 border-b border-border/60 pb-2.5"
            >
              <div aria-hidden="true" className="mx-auto mb-2.5 h-1 w-9 rounded-full bg-border/80 sm:hidden" />
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-medium text-foreground">视图</div>
                <button
                  type="button"
                  onClick={() => setActiveSheet(null)}
                  aria-label="关闭视图设置"
                  className="-mr-1.5 inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground active:scale-95"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>

            <div className="space-y-4 pb-1">
              <BilingualModeSwitcher variant="compact" className="w-full" />
              <ReaderPreferencesControls variant="compact" />
            </div>
          </div>
        </div>
      )}

      {/* Bottom sheet: Table of Contents */}
      {activeSheet === 'toc' && hasToc && (
        <div
          data-annotation-ui="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 backdrop-blur-[2px] sm:p-5"
          onClick={() => setActiveSheet(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="本页目录"
            className="flex max-h-[75vh] w-full flex-col rounded-t-2xl border-t border-border/80 bg-background px-5 pb-[max(1.25rem,calc(0.75rem+env(safe-area-inset-bottom)))] pt-2.5 shadow-[0_-12px_40px_-12px_rgba(0,0,0,0.16)] animate-in fade-in-0 slide-in-from-bottom-4 duration-200 dark:shadow-[0_-16px_44px_-12px_rgba(0,0,0,0.65)] sm:max-w-lg sm:rounded-2xl sm:border sm:pb-5 sm:pt-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              onTouchStart={handleSheetTouchStart}
              onTouchEnd={handleSheetTouchEnd}
              className="mb-3 shrink-0 border-b border-border/60 pb-2.5"
            >
              <div aria-hidden="true" className="mx-auto mb-2.5 h-1 w-9 rounded-full bg-border/80 sm:hidden" />
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-medium text-foreground">目录</div>
                <button
                  type="button"
                  onClick={() => setActiveSheet(null)}
                  aria-label="关闭目录"
                  className="-mr-1.5 inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground active:scale-95"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>

            <ul className="lib-scrollbar min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain border-l border-border/70 text-[13.5px]">
              {toc.map((item) => {
                const isActive = activeTocId === item.id
                const chineseTitle = stripInlineMarkdown(item.zh)
                const englishTitle = item.en?.trim()
                  ? stripInlineMarkdown(item.en)
                  : null
                const primaryTitle = showOriginal
                  ? englishTitle ?? chineseTitle
                  : chineseTitle
                const secondaryTitle = showBilingual
                  ? showOriginal
                    ? englishTitle
                      ? chineseTitle
                      : null
                    : englishTitle
                  : null

                return (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      onClick={() => {
                        pinnedCtx?.recordJumpOrigin()
                        setActiveTocId(item.id)
                        setActiveSheet(null)
                      }}
                      className={cn(
                        '-ml-px block border-l-2 py-2 transition-colors',
                        item.level === 'h2' && 'pl-3.5',
                        item.level === 'h3' && 'pl-6 text-[13px]',
                        item.level === 'h4' && 'pl-8 text-xs',
                        isActive
                          ? 'border-foreground font-medium text-foreground'
                          : 'border-transparent text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <span className="block leading-snug">{primaryTitle}</span>
                      {secondaryTitle && (
                        <span className="mt-0.5 block text-[11px] font-normal leading-snug text-muted-foreground/75">
                          {secondaryTitle}
                        </span>
                      )}
                    </a>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
      )}
    </>
  )
}
