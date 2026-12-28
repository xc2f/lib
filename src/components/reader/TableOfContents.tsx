'use client'

import * as React from 'react'
import { ListTree } from 'lucide-react'

import { useBilingualMode } from '@/components/bilingual/BilingualProvider'
import { splitHeadingNumber } from '@/components/reader/BiHeadingView'
import { useOptionalPinnedBlocks } from '@/components/reader/PinnedBlocksProvider'
import { ReaderSidebarControls } from '@/components/reader/ReaderSidebarControls'
import { stripInlineMarkdown } from '@/lib/markdown'
import { cn } from '@/lib/utils'
import type { TocItem } from '@/types/cms'

interface TableOfContentsProps {
  items: TocItem[]
  hasBilingual?: boolean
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

  React.useEffect(() => {
    const element = ref.current
    if (element?.title && element.title !== text) {
      element.removeAttribute('title')
    }
  }, [text])

  const handleInspect = React.useCallback(
    (event: React.MouseEvent<HTMLSpanElement>) => {
      const element = event.currentTarget
      const isTruncated =
        maxLines === 1
          ? element.scrollWidth > element.clientWidth + 1
          : element.scrollHeight > element.clientHeight + 1
      if (isTruncated) {
        if (element.title !== text) element.title = text
      } else if (element.title) {
        element.removeAttribute('title')
      }
    },
    [maxLines, text],
  )

  const split = splitHeadingNumber(text)

  return (
    <span ref={ref} onMouseEnter={handleInspect} className={className}>
      {split ? (
        <>
          <span className="mr-1 font-medium tabular-nums text-muted-foreground/80">
            {split.prefix}
          </span>
          {split.rest}
        </>
      ) : (
        text
      )}
    </span>
  )
}

export function TableOfContents({
  items,
  hasBilingual = true,
  bare = false,
  className,
}: TableOfContentsProps) {
  const { mode } = useBilingualMode()
  const pinnedCtx = useOptionalPinnedBlocks()
  const showOriginal = mode === 'en' || mode === 'en-zh'
  const showBilingual = mode === 'en-zh' || mode === 'zh-en'
  const [activeId, setActiveId] = React.useState<string>(items[0]?.id ?? '')
  const linkRefs = React.useRef<Record<string, HTMLAnchorElement | null>>({})

  React.useEffect(() => {
    if (items.length === 0) return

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

    let scrollRafId: number | null = null
    const onScroll = () => {
      if (observedElements.length === 0 || scrollRafId !== null) return
      scrollRafId = window.requestAnimationFrame(() => {
        scrollRafId = null
        if (observedElements.length === 0) return
        const nearBottom =
          window.innerHeight + window.scrollY >=
          document.documentElement.scrollHeight - 48
        if (nearBottom) {
          setActiveId(observedElements[observedElements.length - 1].id)
        }
      })
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('lib:content-ready', attachObserver)

    return () => {
      if (scrollRafId !== null) window.cancelAnimationFrame(scrollRafId)
      observer?.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('lib:content-ready', attachObserver)
    }
  }, [items])

  React.useEffect(() => {
    if (!activeId) return
    linkRefs.current[activeId]?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  const listElement = (
    <ul className="space-y-0.5 border-l border-border/65 text-[12.5px]">
      {items.map((item) => {
        const isActive = activeId === item.id
        const chineseTitle = item.zh?.trim()
          ? stripInlineMarkdown(item.zh)
          : ''
        const englishTitle = item.en?.trim()
          ? stripInlineMarkdown(item.en)
          : null
        const primaryTitle = showOriginal
          ? englishTitle ?? chineseTitle
          : chineseTitle || englishTitle || ''
        const secondaryTitle =
          showBilingual && chineseTitle && englishTitle
            ? showOriginal
              ? chineseTitle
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
      <ReaderSidebarControls hasBilingual={hasBilingual} />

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
