'use client'

import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Clock,
  CornerDownLeft,
  FileText,
  Languages,
  Layers,
  Loader2,
  Search,
  X,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import type { SearchResultItem } from '@/app/api/search/route'
import { startNavigationProgress } from '@/components/layout/NavigationProgress'
import { OPEN_SEARCH_EVENT, openGlobalSearch } from '@/components/search/events'
import { getDomainMeta } from '@/lib/domains'
import {
  getReadingHistory,
  type ReadingHistoryItem,
} from '@/lib/reading-progress'
import { cn } from '@/lib/utils'

export { OPEN_SEARCH_EVENT, openGlobalSearch }

interface CommandSearchProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialQuery?: string
}

type ResultKind = SearchResultItem['kind']
type FilterKind = 'all' | ResultKind

const KIND_ORDER: ResultKind[] = ['series', 'article', 'chapter', 'glossary']

const KIND_META: Record<
  ResultKind,
  {
    label: string
    emptyHeading: string
    icon: React.ComponentType<{ className?: string }>
  }
> = {
  series: { label: '专题', emptyHeading: '专题', icon: Layers },
  article: { label: '文章', emptyHeading: '最新文章', icon: FileText },
  chapter: { label: '章节', emptyHeading: '章节', icon: BookOpen },
  glossary: { label: '术语', emptyHeading: '术语', icon: Languages },
}

export function CommandSearch({
  open,
  onOpenChange,
  initialQuery = '',
}: CommandSearchProps) {
  const router = useRouter()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const itemRefs = React.useRef<Map<string, HTMLButtonElement>>(new Map())
  const isComposingRef = React.useRef(false)
  const [query, setQuery] = React.useState(initialQuery)
  const [committedQuery, setCommittedQuery] = React.useState(initialQuery)
  const [results, setResults] = React.useState<SearchResultItem[]>([])
  const [loading, setLoading] = React.useState(false)
  const [activeKind, setActiveKind] = React.useState<FilterKind>('all')
  const [activeIndex, setActiveIndex] = React.useState(0)
  const [recentHistory, setRecentHistory] = React.useState<ReadingHistoryItem[]>([])

  React.useEffect(() => {
    if (open) {
      setRecentHistory(getReadingHistory(3))
    }
  }, [open])

  React.useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isComposingRef.current && !e.isComposing) {
        onOpenChange(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onOpenChange])

  React.useEffect(() => {
    if (open) {
      isComposingRef.current = false
      setQuery(initialQuery)
      setCommittedQuery(initialQuery)
      setActiveKind('all')
      setActiveIndex(0)
      window.setTimeout(() => inputRef.current?.focus(), 20)
    } else {
      isComposingRef.current = false
      setQuery('')
      setCommittedQuery('')
      setActiveKind('all')
      setActiveIndex(0)
    }
  }, [open, initialQuery])

  React.useEffect(() => {
    if (!open) return

    const controller = new AbortController()
    const trimmed = committedQuery.trim()
    const timer = window.setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal },
        )
        if (res.ok) {
          const data = (await res.json()) as { results?: SearchResultItem[] }
          setResults(data.results ?? [])
          setActiveKind('all')
          setActiveIndex(0)
        }
      } catch {
        // Ignore aborted requests
      } finally {
        setLoading(false)
      }
    }, trimmed ? 180 : 0)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [committedQuery, open])

  const trimmedQuery = committedQuery.trim()
  const encodedQuery = encodeURIComponent(trimmedQuery)

  const kindCounts = React.useMemo(() => {
    const counts: Record<ResultKind, number> = {
      series: 0,
      article: 0,
      chapter: 0,
      glossary: 0,
    }
    for (const item of results) {
      counts[item.kind] += 1
    }
    return counts
  }, [results])

  const availableKinds = React.useMemo(
    () => KIND_ORDER.filter((k) => kindCounts[k] > 0),
    [kindCounts],
  )

  const groups = React.useMemo(() => {
    const filtered =
      trimmedQuery && activeKind !== 'all'
        ? results.filter((item) => item.kind === activeKind)
        : results

    return KIND_ORDER.map((kind) => ({
      kind,
      heading: trimmedQuery ? KIND_META[kind].label : KIND_META[kind].emptyHeading,
      items: filtered.filter((item) => item.kind === kind),
    })).filter((g) => g.items.length > 0)
  }, [results, activeKind, trimmedQuery])

  const showRecent = !trimmedQuery && recentHistory.length > 0

  const navigableItems = React.useMemo<Array<{ id: string; href: string }>>(() => {
    const list: Array<{ id: string; href: string }> = []
    if (showRecent) {
      for (const item of recentHistory) {
        list.push({ id: `recent:${item.href}`, href: `${item.href}?resume=1` })
      }
    }
    for (const group of groups) {
      for (const item of group.items) {
        list.push({ id: item.id, href: item.href })
      }
    }
    return list
  }, [showRecent, recentHistory, groups])

  const indexById = React.useMemo(() => {
    const map = new Map<string, number>()
    navigableItems.forEach((item, idx) => map.set(item.id, idx))
    return map
  }, [navigableItems])

  if (!open) return null

  const navigate = (href: string) => {
    onOpenChange(false)
    try {
      const url = new URL(href, window.location.origin)
      const target = `${url.pathname}${url.search}`
      const current = `${window.location.pathname}${window.location.search}`
      if (target !== current) {
        startNavigationProgress()
      }
    } catch {
      startNavigationProgress()
    }
    router.push(href)
  }

  const scrollItemIntoView = (index: number) => {
    const target = navigableItems[index]
    if (!target) return
    itemRefs.current.get(target.id)?.scrollIntoView({ block: 'nearest' })
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (isComposingRef.current || e.nativeEvent.isComposing || e.keyCode === 229) {
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (navigableItems.length === 0) return
      const next = (activeIndex + 1) % navigableItems.length
      setActiveIndex(next)
      scrollItemIntoView(next)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (navigableItems.length === 0) return
      const next = (activeIndex - 1 + navigableItems.length) % navigableItems.length
      setActiveIndex(next)
      scrollItemIntoView(next)
    } else if (e.key === 'Enter' && navigableItems[activeIndex]) {
      e.preventDefault()
      navigate(navigableItems[activeIndex].href)
    }
  }

  const showFilterBar = Boolean(trimmedQuery) && availableKinds.length > 1
  const showGroupHeaders = !trimmedQuery || activeKind === 'all'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="全局双语搜索"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-4 backdrop-blur-[2px] sm:pt-[11vh]"
      onClick={() => onOpenChange(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="lib-surface-popover w-full max-w-[600px] overflow-hidden rounded-xl bg-card"
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 border-b border-border/80 px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            onCompositionStart={() => {
              isComposingRef.current = true
            }}
            onCompositionEnd={(e) => {
              isComposingRef.current = false
              setCommittedQuery(e.currentTarget.value)
            }}
            onChange={(e) => {
              const next = e.target.value
              setQuery(next)
              if (!isComposingRef.current && !(e.nativeEvent as InputEvent).isComposing) {
                setCommittedQuery(next)
              }
            }}
            placeholder="搜索标题、正文或双语术语..."
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground/80 focus:outline-none"
          />
          {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />}
          {query && !loading && (
            <button
              type="button"
              onClick={() => {
                isComposingRef.current = false
                setQuery('')
                setCommittedQuery('')
                setActiveKind('all')
                setActiveIndex(0)
                inputRef.current?.focus()
              }}
              aria-label="清空搜索"
              className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <kbd className="hidden shrink-0 items-center rounded border border-border bg-muted/70 px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted-foreground shadow-[0_1px_0_hsl(var(--border))] sm:inline-flex">
            Esc
          </kbd>
        </div>

        {/* Category Filter Tabs (search mode with multiple categories) */}
        {showFilterBar && (
          <div className="flex items-center gap-1 border-b border-border/80 bg-muted/40 px-3 py-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveKind('all')
                setActiveIndex(0)
              }}
              className={cn(
                'rounded-md px-2 py-1 text-xs transition-colors',
                activeKind === 'all'
                  ? 'bg-card font-medium text-foreground shadow-[0_1px_2px_rgba(28,24,18,0.08)] ring-1 ring-border/85'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              全部
              <span className="ml-1 text-[11px] opacity-65">{results.length}</span>
            </button>
            {availableKinds.map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => {
                  setActiveKind(kind)
                  setActiveIndex(0)
                }}
                className={cn(
                  'rounded-md px-2 py-1 text-xs transition-colors',
                  activeKind === kind
                    ? 'bg-card font-medium text-foreground shadow-[0_1px_2px_rgba(28,24,18,0.08)] ring-1 ring-border/85'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {KIND_META[kind].label}
                <span className="ml-1 text-[11px] opacity-65">{kindCounts[kind]}</span>
              </button>
            ))}
          </div>
        )}

        {/* Results Body */}
        <div className="lib-scrollbar max-h-[min(60dvh,420px)] overflow-y-auto overscroll-contain px-2.5 pb-3 pt-2.5 sm:max-h-[56vh]">
          {navigableItems.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm text-muted-foreground">
                {loading
                  ? '检索中...'
                  : trimmedQuery
                    ? `站内未找到与「${trimmedQuery}」相关的内容`
                    : '暂无已发布内容'}
              </p>

              {!loading && trimmedQuery && (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => navigate(`/glossary?q=${encodedQuery}`)}
                    className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-muted/40 px-3 py-1 text-foreground/85 transition-colors hover:border-primary/40 hover:bg-primary/[0.06] hover:text-primary"
                  >
                    <span>在术语中查看</span>
                    <ArrowRight className="h-3 w-3 opacity-65" />
                  </button>
                  <a
                    href={`https://zh.wikipedia.org/w/index.php?search=${encodedQuery}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-muted/40 px-3 py-1 text-foreground/85 transition-colors hover:border-primary/40 hover:bg-primary/[0.06] hover:text-primary"
                  >
                    <span>维基百科</span>
                    <ArrowUpRight className="h-3 w-3 opacity-65" />
                  </a>
                  <a
                    href={`https://www.google.com/search?q=${encodedQuery}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-muted/40 px-3 py-1 text-foreground/85 transition-colors hover:border-primary/40 hover:bg-primary/[0.06] hover:text-primary"
                  >
                    <span>Google 搜索</span>
                    <ArrowUpRight className="h-3 w-3 opacity-65" />
                  </a>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {showRecent && (
                <section className="border-b border-border/65 pb-3">
                  <div className="flex items-center justify-between px-2.5 pb-1.5">
                    <span className="text-[11px] font-medium text-muted-foreground/85">
                      最近阅读
                    </span>
                  </div>
                  <ul className="space-y-0.5">
                    {recentHistory.map((item) => {
                      const itemId = `recent:${item.href}`
                      const flatIdx = indexById.get(itemId) ?? 0
                      const active = flatIdx === activeIndex
                      const domain = getDomainMeta(item.domain)
                      const progressLabel =
                        item.progress >= 95
                          ? '已读完'
                          : item.progress > 0
                            ? `${item.progress}%`
                            : null
                      const hasSecondary = Boolean(item.seriesTitle)

                      return (
                        <li key={item.href}>
                          <button
                            ref={(el) => {
                              if (el) {
                                itemRefs.current.set(itemId, el)
                              } else {
                                itemRefs.current.delete(itemId)
                              }
                            }}
                            type="button"
                            onMouseEnter={() => setActiveIndex(flatIdx)}
                            onClick={() => navigate(`${item.href}?resume=1`)}
                            className={cn(
                              'flex w-full gap-3 rounded-lg px-2.5 py-2 text-left transition-colors',
                              hasSecondary ? 'items-start' : 'items-center',
                              active
                                ? 'bg-accent/90 text-accent-foreground ring-1 ring-inset ring-border/70'
                                : 'hover:bg-accent/45',
                            )}
                          >
                            <Clock
                              className={cn(
                                'h-4 w-4 shrink-0 transition-colors',
                                hasSecondary && 'mt-0.5',
                                active ? 'text-primary' : 'text-muted-foreground/75',
                              )}
                              strokeWidth={1.75}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[13.5px] font-medium leading-snug text-foreground">
                                {item.title}
                              </div>
                              {item.seriesTitle && (
                                <p className="mt-0.5 truncate text-xs text-muted-foreground/85">
                                  {item.seriesTitle}
                                </p>
                              )}
                            </div>
                            <span
                              className={cn(
                                'inline-flex shrink-0 items-center gap-1.5 text-[11px] tabular-nums text-muted-foreground/80',
                                hasSecondary && 'mt-0.5',
                              )}
                            >
                              <span>
                                {progressLabel
                                  ? `${domain.shortLabel} · ${progressLabel}`
                                  : domain.shortLabel}
                              </span>
                              {active && (
                                <CornerDownLeft
                                  className="hidden h-3 w-3 text-muted-foreground/75 sm:inline-block"
                                  strokeWidth={1.75}
                                />
                              )}
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )}
              {groups.map((group, groupIdx) => (
                <section
                  key={group.kind}
                  className={cn(
                    groupIdx > 0 && showGroupHeaders && 'border-t border-border/65 pt-3',
                  )}
                >
                  {showGroupHeaders && (
                    <div className="flex items-center justify-between px-2.5 pb-1.5">
                      <span className="text-[11px] font-medium text-muted-foreground/85">
                        {group.heading}
                      </span>
                      {trimmedQuery && (
                        <span className="text-[11px] tabular-nums text-muted-foreground/65">
                          {group.items.length}
                        </span>
                      )}
                    </div>
                  )}

                  <ul className="space-y-0.5">
                    {group.items.map((item) => {
                      const flatIdx = indexById.get(item.id) ?? 0
                      const kind = KIND_META[item.kind]
                      const Icon = kind.icon
                      const domain = getDomainMeta(item.domain)
                      const active = flatIdx === activeIndex

                      const candidatePreview = trimmedQuery
                        ? item.snippet || item.subtitle
                        : item.kind === 'series'
                          ? undefined
                          : item.subtitle

                      const rawPreview =
                        candidatePreview &&
                        candidatePreview.trim() !== item.title.trim()
                          ? candidatePreview
                          : undefined

                      const secondaryText =
                        item.kind === 'chapter' && item.seriesTitle
                          ? rawPreview && rawPreview !== item.seriesTitle
                            ? `${item.seriesTitle} · ${rawPreview}`
                            : item.seriesTitle
                          : rawPreview

                      const hasSecondary = Boolean(secondaryText)

                      return (
                        <li key={item.id}>
                          <button
                            ref={(el) => {
                              if (el) {
                                itemRefs.current.set(item.id, el)
                              } else {
                                itemRefs.current.delete(item.id)
                              }
                            }}
                            type="button"
                            onMouseEnter={() => setActiveIndex(flatIdx)}
                            onClick={() => navigate(item.href)}
                            className={cn(
                              'flex w-full gap-3 rounded-lg px-2.5 py-2 text-left transition-colors',
                              hasSecondary ? 'items-start' : 'items-center',
                              active
                                ? 'bg-accent/90 text-accent-foreground ring-1 ring-inset ring-border/70'
                                : 'hover:bg-accent/45',
                            )}
                          >
                            <Icon
                              className={cn(
                                'h-4 w-4 shrink-0 transition-colors',
                                hasSecondary && 'mt-0.5',
                                active ? 'text-primary' : 'text-muted-foreground/75',
                              )}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[13.5px] font-medium leading-snug text-foreground">
                                {item.title}
                              </div>
                              {hasSecondary && (
                                <p className="mt-0.5 truncate text-xs text-muted-foreground/85">
                                  {secondaryText}
                                </p>
                              )}
                            </div>
                            <span
                              className={cn(
                                'inline-flex shrink-0 items-center gap-1.5 text-right text-[11px] text-muted-foreground/80',
                                hasSecondary && 'mt-0.5',
                              )}
                            >
                              <span>{domain.shortLabel}</span>
                              {active && (
                                <CornerDownLeft
                                  className="hidden h-3 w-3 text-muted-foreground/75 sm:inline-block"
                                  strokeWidth={1.75}
                                />
                              )}
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/80 bg-muted/40 px-4 py-2.5 text-[11px] text-muted-foreground">
          <div className="hidden items-center gap-3 sm:flex">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] leading-none shadow-[0_1px_0_hsl(var(--border))]">
                ↑↓
              </kbd>
              <span>选择</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] leading-none shadow-[0_1px_0_hsl(var(--border))]">
                ↵
              </kbd>
              <span>打开</span>
            </span>
          </div>

          {trimmedQuery ? (
            <div className="ml-auto flex items-center gap-3">
              <span className="text-muted-foreground/70">延伸检索</span>
              <button
                type="button"
                onClick={() => navigate(`/glossary?q=${encodedQuery}`)}
                className="inline-flex items-center gap-0.5 transition-colors hover:text-foreground"
              >
                <span>术语</span>
                <ArrowRight className="h-3 w-3 opacity-60" />
              </button>
              <a
                href={`https://zh.wikipedia.org/w/index.php?search=${encodedQuery}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 transition-colors hover:text-foreground"
              >
                <span>维基百科</span>
                <ArrowUpRight className="h-3 w-3 opacity-60" />
              </a>
              <a
                href={`https://www.google.com/search?q=${encodedQuery}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 transition-colors hover:text-foreground"
              >
                <span>Google</span>
                <ArrowUpRight className="h-3 w-3 opacity-60" />
              </a>
            </div>
          ) : (
            <div className="ml-auto flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/series')}
                className="transition-colors hover:text-foreground"
              >
                全部专题
              </button>
              <button
                type="button"
                onClick={() => navigate('/articles')}
                className="transition-colors hover:text-foreground"
              >
                全部文章
              </button>
              <button
                type="button"
                onClick={() => navigate('/glossary')}
                className="transition-colors hover:text-foreground"
              >
                全部术语
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
