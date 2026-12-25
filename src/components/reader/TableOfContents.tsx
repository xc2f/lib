'use client'

import * as React from 'react'
import { ChevronDown, ListTree } from 'lucide-react'

import { useBilingualMode } from '@/components/bilingual/BilingualProvider'
import { useOptionalPinnedBlocks } from '@/components/reader/PinnedBlocksProvider'
import { ReaderSidebarControls } from '@/components/reader/ReaderSidebarControls'
import { stripInlineMarkdown } from '@/lib/markdown'
import { cn } from '@/lib/utils'
import type { TocItem } from '@/types/cms'

interface TableOfContentsProps {
  items: TocItem[]
  variant?: 'sidebar' | 'inline'
  bare?: boolean
  className?: string
}

interface TocTitleProps {
  text: string
  maxLines: 1 | 2
  className: string
}

function TocTitle({ text, maxLines, className }: TocTitleProps) {
  const ref = React.useRef<HTMLSpanElement | null>(null)
  const [truncated, setTruncated] = React.useState(false)

  React.useEffect(() => {
    const element = ref.current
    if (!element) return

    const measure = () => {
      if (!element.isConnected) return

      if (maxLines === 1) {
        setTruncated(element.scrollWidth > element.clientWidth + 1)
        return
      }

      const range = document.createRange()
      range.selectNodeContents(element)
      setTruncated(
        range.getClientRects().length > maxLines ||
          element.scrollHeight > element.clientHeight + 1,
      )
    }

    measure()
    const resizeObserver =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(measure)
    resizeObserver?.observe(element)
    window.addEventListener('resize', measure)
    void document.fonts.ready.then(measure)

    return () => {
      resizeObserver?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [maxLines, text])

  return (
    <span ref={ref} title={truncated ? text : undefined} className={className}>
      {text}
    </span>
  )
}

export function TableOfContents({
  items,
  variant = 'sidebar',
  bare = false,
  className,
}: TableOfContentsProps) {
  const { mode } = useBilingualMode()
  const pinnedCtx = useOptionalPinnedBlocks()
  const showOriginal = mode === 'en' || mode === 'en-zh'
  const showBilingual = mode === 'en-zh' || mode === 'zh-en'
  const [activeId, setActiveId] = React.useState<string>(items[0]?.id ?? '')
  const [mobileOpen, setMobileOpen] = React.useState(false)
  const linkRefs = React.useRef<Record<string, HTMLAnchorElement | null>>({})

  React.useEffect(() => {
    if (variant !== 'sidebar' || items.length === 0) return

    let observer: IntersectionObserver | null = null
    let observedElements: HTMLElement[] = []

    const attachObserver = () => {
      observer?.disconnect()
      observedElements = items
        .map((item) => document.getElementById(item.id))
        .filter((el): el is HTMLElement => Boolean(el))

      if (observedElements.length === 0) return

      observer = new IntersectionObserver(
        (entries) => {
          const visible = entries
            .filter((entry) => entry.isIntersecting)
            .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
          if (visible.length > 0) {
            setActiveId(visible[0].target.id)
          }
        },
        {
          rootMargin: '-88px 0px -68% 0px',
          threshold: 0,
        },
      )

      observedElements.forEach((el) => observer?.observe(el))
    }

    attachObserver()

    const onScroll = () => {
      if (observedElements.length === 0) return
      const nearBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 48
      if (nearBottom) {
        setActiveId(observedElements[observedElements.length - 1].id)
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('lib:content-ready', attachObserver)

    return () => {
      observer?.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('lib:content-ready', attachObserver)
    }
  }, [items, variant])

  React.useEffect(() => {
    if (variant !== 'sidebar' || !activeId) return
    linkRefs.current[activeId]?.scrollIntoView({ block: 'nearest' })
  }, [activeId, variant])

  if (variant === 'inline') {
    if (items.length === 0) return null
    return (
      <aside className={className}>
        <button
          type="button"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((open) => !open)}
          className="flex min-h-10 w-full items-center justify-between py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <span className="flex items-center gap-2">
            <ListTree className="h-4 w-4" strokeWidth={1.7} />
            本页大纲
          </span>
          <ChevronDown
            className={cn('h-4 w-4 transition-transform', mobileOpen && 'rotate-180')}
          />
        </button>
        {mobileOpen && (
          <ul className="mb-2 space-y-1 border-l border-border/70 text-[13px]">
            {items.map((item) => (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  onClick={() => {
                    pinnedCtx?.recordJumpOrigin()
                    setMobileOpen(false)
                  }}
                  className={cn(
                    'block border-l-2 border-transparent py-1.5 text-muted-foreground transition-colors hover:text-foreground',
                    item.level === 'h2' && 'pl-3',
                    item.level === 'h3' && 'pl-5 text-[12.5px]',
                    item.level === 'h4' && 'pl-7 text-xs',
                  )}
                >
                  {stripInlineMarkdown(showOriginal ? item.en?.trim() || item.zh : item.zh)}
                </a>
              </li>
            ))}
          </ul>
        )}
      </aside>
    )
  }

  const listElement = (
    <ul className="space-y-0.5 border-l border-border/65 text-[12.5px]">
      {items.map((item) => {
        const isActive = activeId === item.id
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
              ref={(el) => {
                linkRefs.current[item.id] = el
              }}
              href={`#${item.id}`}
              onClick={() => {
                pinnedCtx?.recordJumpOrigin()
                setActiveId(item.id)
              }}
              className={cn(
                '-ml-px block border-l-[1.5px] py-1 leading-snug transition-colors',
                item.level === 'h2' && 'pl-3',
                item.level === 'h3' && 'pl-5 text-[12px]',
                item.level === 'h4' && 'pl-7 text-[11.5px]',
                isActive
                  ? 'border-foreground font-medium text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              <TocTitle
                text={primaryTitle}
                maxLines={showBilingual ? 1 : 2}
                className={showBilingual ? 'block truncate leading-tight' : 'line-clamp-2'}
              />
              {secondaryTitle && (
                <TocTitle
                  text={secondaryTitle}
                  maxLines={1}
                  className="mt-0.5 block truncate text-[10.5px] font-normal leading-tight text-muted-foreground/85"
                />
              )}
            </a>
          </li>
        )
      })}
    </ul>
  )

  if (bare) {
    return items.length > 0 ? (
      <nav aria-label="本页大纲" className={className}>
        {listElement}
      </nav>
    ) : null
  }

  return (
    <aside className={cn('space-y-4', className)}>
      <ReaderSidebarControls />

      {items.length > 0 && (
        <nav
          aria-label="本页大纲"
          className="lib-scrollbar max-h-[calc(100vh-14rem)] overflow-y-auto space-y-2 border-t border-border/60 pt-5 pr-1"
        >
          <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <ListTree aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.7} />
            <span>本页大纲</span>
          </div>
          {listElement}
        </nav>
      )}
    </aside>
  )
}
