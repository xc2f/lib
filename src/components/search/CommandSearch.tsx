'use client'

import {
  ArrowUpRight,
  BookOpen,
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
import { getDomainMeta } from '@/lib/domains'
import { cn } from '@/lib/utils'

export const OPEN_SEARCH_EVENT = 'lib:open-search'

export function openGlobalSearch(query = '') {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent<{ query?: string }>(OPEN_SEARCH_EVENT, {
      detail: { query },
    }),
  )
}

interface CommandSearchProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const KIND_META: Record<
  SearchResultItem['kind'],
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  article: { label: '文章', icon: FileText },
  chapter: { label: '章节', icon: BookOpen },
  series: { label: '专题', icon: Layers },
  glossary: { label: '术语', icon: Languages },
}

export function CommandSearch({ open, onOpenChange }: CommandSearchProps) {
  const router = useRouter()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const isComposingRef = React.useRef(false)
  const [query, setQuery] = React.useState('')
  const [committedQuery, setCommittedQuery] = React.useState('')
  const [results, setResults] = React.useState<SearchResultItem[]>([])
  const [loading, setLoading] = React.useState(false)
  const [activeIndex, setActiveIndex] = React.useState(0)

  React.useEffect(() => {
    const onOpenSearch = (e: Event) => {
      const detail = (e as CustomEvent<{ query?: string }>).detail
      const next = detail?.query ?? ''
      isComposingRef.current = false
      setQuery(next)
      setCommittedQuery(next)
      setActiveIndex(0)
      onOpenChange(true)
    }
    window.addEventListener(OPEN_SEARCH_EVENT, onOpenSearch)
    return () => window.removeEventListener(OPEN_SEARCH_EVENT, onOpenSearch)
  }, [onOpenChange])

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onOpenChange(!open)
      } else if (e.key === 'Escape' && open && !isComposingRef.current && !e.isComposing) {
        onOpenChange(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onOpenChange])

  React.useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 20)
    } else {
      isComposingRef.current = false
      setQuery('')
      setCommittedQuery('')
      setActiveIndex(0)
    }
  }, [open])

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
          setActiveIndex(0)
        }
      } catch {
        // Ignore
      } finally {
        setLoading(false)
      }
    }, trimmed ? 180 : 0)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [committedQuery, open])

  if (!open) return null

  const navigate = (href: string) => {
    onOpenChange(false)
    router.push(href)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (isComposingRef.current || e.nativeEvent.isComposing || e.keyCode === 229) {
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) =>
        results.length > 0 ? (prev - 1 + results.length) % results.length : 0,
      )
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault()
      navigate(results[activeIndex].href)
    }
  }

  const trimmedQuery = committedQuery.trim()
  const encodedQuery = encodeURIComponent(trimmedQuery)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="全局双语搜索"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-[12vh] backdrop-blur-[2px]"
      onClick={() => onOpenChange(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-xl overflow-hidden rounded-xl border border-border bg-background shadow-xl"
      >
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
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
            placeholder="搜索中英文标题、正文或双语术语..."
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />}
          {query && !loading && (
            <button
              type="button"
              onClick={() => {
                isComposingRef.current = false
                setQuery('')
                setCommittedQuery('')
              }}
              aria-label="清空搜索"
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-1.5">
          {results.length === 0 ? (
            <div className="px-4 py-9 text-center">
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
                    className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-muted/40 px-3 py-1 text-foreground/85 transition-colors hover:border-primary/40 hover:bg-primary/[0.06] hover:text-primary"
                  >
                    <span>在术语库中查看</span>
                    <ArrowUpRight className="h-3 w-3 opacity-65" />
                  </button>
                  <a
                    href={`https://zh.wikipedia.org/w/index.php?search=${encodedQuery}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-muted/40 px-3 py-1 text-foreground/85 transition-colors hover:border-primary/40 hover:bg-primary/[0.06] hover:text-primary"
                  >
                    <span>维基百科</span>
                    <ArrowUpRight className="h-3 w-3 opacity-65" />
                  </a>
                  <a
                    href={`https://www.google.com/search?q=${encodedQuery}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-muted/40 px-3 py-1 text-foreground/85 transition-colors hover:border-primary/40 hover:bg-primary/[0.06] hover:text-primary"
                  >
                    <span>Google 搜索</span>
                    <ArrowUpRight className="h-3 w-3 opacity-65" />
                  </a>
                </div>
              )}
            </div>
          ) : (
            <ul className="space-y-0.5">
              {results.map((item, idx) => {
                const kind = KIND_META[item.kind]
                const Icon = kind.icon
                const domain = getDomainMeta(item.domain)
                const active = idx === activeIndex
                const previewText = trimmedQuery
                  ? item.snippet || item.subtitle
                  : item.subtitle || item.snippet

                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => navigate(item.href)}
                      className={cn(
                        'flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left transition-colors',
                        active ? 'bg-accent' : 'hover:bg-accent/50',
                      )}
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-foreground">
                          {item.title}
                        </div>
                        {previewText && (
                          <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                            {previewText}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {domain.shortLabel} · {kind.label}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {trimmedQuery && results.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-muted/25 px-4 py-2 text-[11px] text-muted-foreground">
            <span>延伸检索</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate(`/glossary?q=${encodedQuery}`)}
                className="inline-flex items-center gap-0.5 transition-colors hover:text-foreground"
              >
                <span>术语库</span>
                <ArrowUpRight className="h-3 w-3 opacity-60" />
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
          </div>
        )}
      </div>
    </div>
  )
}
