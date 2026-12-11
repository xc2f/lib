'use client'

import * as React from 'react'
import { ListTree } from 'lucide-react'

import { BilingualModeSwitcher } from '@/components/bilingual/BilingualProvider'
import { stripInlineMarkdown } from '@/lib/markdown'
import { cn } from '@/lib/utils'
import type { TocItem } from '@/types/cms'

interface TableOfContentsProps {
  items: TocItem[]
  className?: string
}

export function TableOfContents({ items, className }: TableOfContentsProps) {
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
  }, [items])

  React.useEffect(() => {
    if (!activeId) return
    linkRefs.current[activeId]?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  return (
    <aside className={cn('space-y-6', className)}>
      <BilingualModeSwitcher variant="panel" />

      {items.length > 0 && (
        <nav
          aria-label="本页大纲"
          className="lib-scrollbar max-h-[calc(100vh-14rem)] overflow-y-auto space-y-2 border-t border-border/60 pt-5 pr-1"
        >
          <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <ListTree aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.7} />
            <span>本页大纲</span>
          </div>
          <ul className="space-y-1 border-l border-border/70 text-[13px]">
            {items.map((item) => {
              const isActive = activeId === item.id
              return (
                <li key={item.id}>
                  <a
                    ref={(el) => {
                      linkRefs.current[item.id] = el
                    }}
                    href={`#${item.id}`}
                    onClick={() => setActiveId(item.id)}
                    className={cn(
                      '-ml-px block border-l-2 py-1 transition-colors',
                      item.level === 'h2' && 'pl-3',
                      item.level === 'h3' && 'pl-5 text-[12.5px]',
                      item.level === 'h4' && 'pl-7 text-[12px]',
                      isActive
                        ? 'border-foreground font-medium text-foreground'
                        : 'border-transparent text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <span className="line-clamp-2">{stripInlineMarkdown(item.zh)}</span>
                  </a>
                </li>
              )
            })}
          </ul>
        </nav>
      )}
    </aside>
  )
}
