'use client'

import { ChevronDown, ChevronRight, X } from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'
import { createPortal } from 'react-dom'

import { cn } from '@/lib/utils'

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect

/** Two rows of `leading-5` (20px) + `gap-y-1.5` (6px) = 46px. */
const TWO_LINE_MAX_HEIGHT_PX = 46

export interface ArticleTagItem {
  tag: string
  count: number
  href: string
  active: boolean
}

interface ArticleTagFilterProps {
  tags: ArticleTagItem[]
  activeTag?: string
  clearHref?: string
}

export function ArticleTagFilter({
  tags,
  activeTag,
  clearHref,
}: ArticleTagFilterProps) {
  const listRef = React.useRef<HTMLDivElement | null>(null)
  const [expanded, setExpanded] = React.useState(false)
  const [sheetOpen, setSheetOpen] = React.useState(false)
  const [hasOverflow, setHasOverflow] = React.useState(false)

  useIsomorphicLayoutEffect(() => {
    const el = listRef.current
    if (!el) return

    const measure = () => {
      const overflowing = el.scrollHeight > TWO_LINE_MAX_HEIGHT_PX + 2
      setHasOverflow(overflowing)
      if (!overflowing) {
        setExpanded(false)
        setSheetOpen(false)
      }
    }

    measure()

    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [tags, activeTag])

  useIsomorphicLayoutEffect(() => {
    if (!sheetOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [sheetOpen])

  React.useEffect(() => {
    if (!sheetOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSheetOpen(false)
    }
    const mq = window.matchMedia('(min-width: 768px)')
    const onMediaChange = (e: MediaQueryListEvent) => {
      if (e.matches) setSheetOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    mq.addEventListener('change', onMediaChange)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      mq.removeEventListener('change', onMediaChange)
    }
  }, [sheetOpen])

  return (
    <>
      <div className="flex items-start gap-x-2.5 text-xs leading-5 md:gap-x-3">
        <span className="shrink-0 text-muted-foreground">标签：</span>
        <div
          ref={listRef}
          className={cn(
            'flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5',
            expanded
              ? 'max-h-[46px] overflow-hidden md:max-h-none md:overflow-visible'
              : 'max-h-[46px] overflow-hidden',
          )}
        >
          {activeTag && clearHref && (
            <Link
              href={clearHref}
              className="inline-flex h-5 shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md bg-rose-500/[0.08] px-1.5 font-medium text-rose-600 transition-colors hover:bg-rose-500/15 dark:bg-rose-500/15 dark:text-rose-400 dark:hover:bg-rose-500/25"
            >
              <X className="h-3 w-3 shrink-0" strokeWidth={2} />
              <span>清除 #{activeTag}</span>
            </Link>
          )}
          {tags.map(({ tag, href, active }) => (
            <Link
              key={tag}
              href={href}
              className={cn(
                'shrink-0 whitespace-nowrap transition-colors',
                active
                  ? 'font-medium text-primary'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              #{tag}
            </Link>
          ))}
        </div>
        {hasOverflow && (
          <>
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={sheetOpen}
              className="inline-flex h-5 shrink-0 items-center gap-0.5 whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground md:hidden"
            >
              <span>全部</span>
              <ChevronRight className="h-3 w-3" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={expanded}
              className="hidden h-5 shrink-0 items-center gap-0.5 whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground md:inline-flex"
            >
              <span>{expanded ? '收起' : '展开'}</span>
              <ChevronDown
                className={cn(
                  'h-3 w-3 transition-transform duration-150',
                  expanded && 'rotate-180',
                )}
                strokeWidth={1.75}
              />
            </button>
          </>
        )}
      </div>

      {sheetOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 backdrop-blur-[2px] md:hidden"
            onClick={() => setSheetOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="全部标签"
              className="flex max-h-[75dvh] w-full flex-col rounded-t-2xl border-t border-border bg-card shadow-[0_-12px_40px_-12px_rgba(28,24,18,0.18)] animate-in fade-in-0 slide-in-from-bottom-4 duration-200 dark:shadow-[0_-16px_44px_-12px_rgba(0,0,0,0.7)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/80 px-5 pb-2.5 pt-3.5">
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-medium text-foreground">全部标签</span>
                  <span className="tabular-nums text-xs text-muted-foreground">
                    {tags.length}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {activeTag && clearHref && (
                    <Link
                      href={clearHref}
                      onClick={() => setSheetOpen(false)}
                      className="inline-flex h-7 items-center gap-0.5 rounded-lg bg-rose-500/[0.08] px-2 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-500/15 dark:bg-rose-500/15 dark:text-rose-400"
                    >
                      <X className="h-3 w-3 shrink-0" strokeWidth={2} />
                      <span>清除筛选</span>
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => setSheetOpen(false)}
                    aria-label="关闭标签抽屉"
                    className="-mr-1.5 inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground active:scale-95"
                  >
                    <X className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              <div className="overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,calc(0.75rem+env(safe-area-inset-bottom)))] pt-3.5">
                <div className="flex flex-wrap gap-2">
                  {tags.map(({ tag, count, href, active }) => (
                    <Link
                      key={tag}
                      href={href}
                      onClick={() => setSheetOpen(false)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs transition-colors active:scale-95',
                        active
                          ? 'border-primary/40 bg-primary/[0.08] font-medium text-primary'
                          : 'border-border/80 bg-background/60 text-foreground/85 hover:border-foreground/20 hover:text-foreground',
                      )}
                    >
                      <span>#{tag}</span>
                      <span
                        className={cn(
                          'tabular-nums text-[11px]',
                          active ? 'text-primary/75' : 'text-muted-foreground/75',
                        )}
                      >
                        {count}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
