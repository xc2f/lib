'use client'

import { ChevronRight, X } from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'

import { getDomainMeta } from '@/lib/domains'
import {
  clearReadingHistory,
  getReadingHistory,
  READING_HISTORY_STORAGE_KEY,
  removeReadingHistory,
  type ReadingHistoryItem,
} from '@/lib/reading-progress'
import { cn } from '@/lib/utils'

function formatRelativeTime(timestamp: number): string {
  if (!timestamp) return ''
  const diffMs = Date.now() - timestamp
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return '刚刚'
  if (mins < 60) return `${mins} 分钟前`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} 小时前`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days} 天前`
  return '较早'
}

export function ContinueReadingStrip() {
  const [items, setItems] = React.useState<ReadingHistoryItem[]>([])

  React.useEffect(() => {
    const sync = () => {
      setItems(getReadingHistory(3))
    }
    sync()

    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === READING_HISTORY_STORAGE_KEY) {
        sync()
      }
    }
    window.addEventListener('pageshow', sync)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('pageshow', sync)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  if (items.length === 0) return null

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between">
        <div className="space-y-0.5">
          <div className="lib-eyebrow">CONTINUE</div>
          <h2 className="lib-section-title">
            继续阅读
          </h2>
        </div>
        <button
          type="button"
          onClick={() => {
            clearReadingHistory()
            setItems([])
          }}
          className="text-xs text-muted-foreground/75 transition-colors hover:text-foreground"
        >
          清空记录
        </button>
      </div>

      <div className="lib-no-scrollbar -mx-5 -my-1.5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 py-1.5 scroll-pl-5 sm:-mx-8 sm:gap-4 sm:px-8 sm:scroll-pl-8 lg:mx-0 lg:my-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:p-0">
        {items.map((item) => {
          const domain = getDomainMeta(item.domain)
          const timeLabel = formatRelativeTime(item.updatedAt)
          const statusLabel =
            item.progress >= 95
              ? '已读完'
              : item.progress > 0
                ? `已读 ${item.progress}%`
                : null

          return (
            <div
              key={item.href}
              className={cn(
                'lib-surface lib-surface-interactive group relative shrink-0 snap-start overflow-hidden rounded-xl lg:w-auto lg:shrink',
                items.length === 1 ? 'w-full' : 'w-[min(78vw,310px)] sm:w-[320px]',
              )}
            >
              <button
                type="button"
                aria-label={`移除「${item.title}」`}
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  removeReadingHistory(item.href)
                  setItems(getReadingHistory(3))
                }}
                className="absolute right-2.5 top-2.5 z-10 rounded-md p-1 text-muted-foreground/70 opacity-65 transition-all hover:bg-muted/80 hover:text-foreground focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>

              <Link
                href={`${item.href}?resume=1`}
                prefetch={false}
                className="flex h-full flex-col justify-between gap-4 px-4 pb-3.5 pt-4"
              >
                <div className="space-y-1.5 pr-6">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="shrink-0 font-medium text-foreground/80">
                      {domain.label}
                    </span>
                    {item.seriesTitle ? (
                      <>
                        <span aria-hidden="true" className="shrink-0 text-muted-foreground/45">·</span>
                        <span className="truncate">{item.seriesTitle}</span>
                      </>
                    ) : null}
                  </div>
                  <div className="line-clamp-2 font-serif text-[16px] font-semibold leading-[1.38] tracking-[-0.015em] text-foreground transition-colors duration-200 group-hover:text-primary">
                    {item.title}
                  </div>
                </div>

                <div>
                  <div
                    aria-hidden="true"
                    className="relative mb-2.5 h-px w-full bg-border/75"
                  >
                    {item.progress > 0 && (
                      <div
                        className={
                          item.progress >= 95
                            ? 'absolute -top-[0.5px] left-0 h-[2px] rounded-full bg-[#6B9E7D]/85 transition-all dark:bg-[#78AE8B]/80'
                            : 'absolute -top-[0.5px] left-0 h-[2px] rounded-full bg-primary/75 transition-all'
                        }
                        style={{ width: `${Math.min(100, item.progress)}%` }}
                      />
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[11.5px] tabular-nums text-muted-foreground">
                    <span>
                      {statusLabel && timeLabel
                        ? `${statusLabel} · ${timeLabel}`
                        : statusLabel || timeLabel || '最近阅读'}
                    </span>
                    <span className="inline-flex items-center gap-0.5 font-medium text-muted-foreground/80 transition-colors duration-200 group-hover:text-primary">
                      <span>继续</span>
                      <ChevronRight
                        className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                        strokeWidth={1.75}
                      />
                    </span>
                  </div>
                </div>
              </Link>
            </div>
          )
        })}
      </div>
    </section>
  )
}
