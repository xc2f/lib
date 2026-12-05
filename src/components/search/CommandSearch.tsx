'use client'

import {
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

interface CommandSearchProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const KIND_META: Record<
  SearchResultItem['kind'],
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  article: { label: '长文', icon: FileText },
  chapter: { label: '章节', icon: BookOpen },
  series: { label: '系列', icon: Layers },
  glossary: { label: '术语', icon: Languages },
}

export function CommandSearch({ open, onOpenChange }: CommandSearchProps) {
  const router = useRouter()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [query, setQuery] = React.useState('')
  const [results, setResults] = React.useState<SearchResultItem[]>([])
  const [loading, setLoading] = React.useState(false)
  const [activeIndex, setActiveIndex] = React.useState(0)

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onOpenChange(!open)
      } else if (e.key === 'Escape' && open) {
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
      setQuery('')
      setActiveIndex(0)
    }
  }, [open])

  React.useEffect(() => {
    if (!open) return

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(query.trim())}`,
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
    }, query ? 180 : 0)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query, open])

  if (!open) return null

  const navigate = (href: string) => {
    onOpenChange(false)
    router.push(href)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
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
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索中英文标题、正文或双语术语..."
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />}
          {query && !loading && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="清空搜索"
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-1.5">
          {results.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              {loading
                ? '检索中...'
                : query
                  ? `未找到与「${query}」相关的内容`
                  : '暂无已发布内容'}
            </div>
          ) : (
            <ul className="space-y-0.5">
              {results.map((item, idx) => {
                const kind = KIND_META[item.kind]
                const Icon = kind.icon
                const domain = getDomainMeta(item.domain)
                const active = idx === activeIndex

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
                        {(item.subtitle || item.snippet) && (
                          <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                            {item.subtitle || item.snippet}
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
      </div>
    </div>
  )
}
