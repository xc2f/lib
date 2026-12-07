'use client'

import { Search, X } from 'lucide-react'
import * as React from 'react'

import { EmptyState } from '@/components/cards/EmptyState'
import { Pagination } from '@/components/ui/pagination'
import { DOMAIN_LIST, getDomainMeta, isValidDomain } from '@/lib/domains'
import { cn } from '@/lib/utils'
import type { LibDomain, LibGlossary } from '@/types/cms'

interface GlossaryBrowserProps {
  terms: LibGlossary[]
  initialDomain?: string
  initialQuery?: string
}

interface GroupedTerm {
  key: string
  enTerm: string
  entries: LibGlossary[]
}

const GLOSSARY_PER_PAGE = 24

export function GlossaryBrowser({
  terms,
  initialDomain,
  initialQuery = '',
}: GlossaryBrowserProps) {
  const [selectedDomain, setSelectedDomain] = React.useState<LibDomain | 'all'>(
    initialDomain && isValidDomain(initialDomain) ? initialDomain : 'all',
  )
  const [query, setQuery] = React.useState(initialQuery)
  const [page, setPage] = React.useState(1)

  React.useEffect(() => {
    setPage(1)
  }, [selectedDomain, query])

  // Map every normalized enTerm -> all entries across all domains
  const allByKey = React.useMemo(() => {
    const map = new Map<string, LibGlossary[]>()
    for (const item of terms) {
      const key = item.enTerm.trim().toLowerCase()
      const list = map.get(key) ?? []
      list.push(item)
      map.set(key, list)
    }
    return map
  }, [terms])

  const domainCounts = React.useMemo(() => {
    const counts: Record<string, number> = { all: terms.length }
    for (const d of DOMAIN_LIST) counts[d.value] = 0
    for (const item of terms) {
      counts[item.domain] = (counts[item.domain] ?? 0) + 1
    }
    return counts
  }, [terms])

  // Filter and group identical English terms into dictionary entries with multiple senses
  const grouped = React.useMemo<GroupedTerm[]>(() => {
    const lower = query.trim().toLowerCase()
    const filtered = terms.filter((item) => {
      if (selectedDomain !== 'all' && item.domain !== selectedDomain) {
        return false
      }
      if (!lower) return true
      return (
        item.enTerm.toLowerCase().includes(lower) ||
        item.zhTerm.toLowerCase().includes(lower) ||
        (item.shortDefinition?.toLowerCase().includes(lower) ?? false)
      )
    })

    const map = new Map<string, GroupedTerm>()
    for (const item of filtered) {
      const key = item.enTerm.trim().toLowerCase()
      const existing = map.get(key)
      if (existing) {
        existing.entries.push(item)
      } else {
        map.set(key, { key, enTerm: item.enTerm, entries: [item] })
      }
    }
    return Array.from(map.values())
  }, [terms, selectedDomain, query])

  const totalPages = Math.max(1, Math.ceil(grouped.length / GLOSSARY_PER_PAGE))
  const safePage = Math.min(page, totalPages)
  const pagedGroups = React.useMemo(
    () =>
      grouped.slice(
        (safePage - 1) * GLOSSARY_PER_PAGE,
        safePage * GLOSSARY_PER_PAGE,
      ),
    [grouped, safePage],
  )

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="space-y-6">
      {/* Unified underline tab bar + search */}
      <div className="flex flex-col gap-3 border-b border-border sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-wrap items-center gap-5 text-[13.5px]">
          <button
            type="button"
            onClick={() => setSelectedDomain('all')}
            className={cn(
              '-mb-px border-b-[1.5px] pb-3 transition-colors',
              selectedDomain === 'all'
                ? 'border-foreground font-medium text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            全部{' '}
            <span className="tabular-nums text-xs opacity-65">
              {domainCounts.all ?? 0}
            </span>
          </button>
          {DOMAIN_LIST.map((domain) => {
            const active = selectedDomain === domain.value
            return (
              <button
                key={domain.value}
                type="button"
                onClick={() => setSelectedDomain(domain.value)}
                className={cn(
                  '-mb-px border-b-[1.5px] pb-3 transition-colors',
                  active
                    ? 'border-foreground font-medium text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {domain.shortLabel}{' '}
                <span className="tabular-nums text-xs opacity-65">
                  {domainCounts[domain.value] ?? 0}
                </span>
              </button>
            )
          })}
        </div>

        <div className="relative mb-2 w-full sm:-mt-2 sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索术语..."
            className="h-8 w-full rounded-md bg-muted/55 pl-8 pr-7 text-xs text-foreground placeholder:text-muted-foreground transition-colors focus:bg-muted/85 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="清空"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Dictionary table with grouped cross-domain senses */}
      {grouped.length === 0 ? (
        <EmptyState
          title="未找到匹配的术语"
          description={
            terms.length === 0
              ? '术语库暂无数据，请在后台「双语术语表」中添加词条。'
              : '尝试更换关键词或切换到「全部」学科。'
          }
        />
      ) : (
        <div>
          <div className="hidden grid-cols-[220px_180px_100px_1fr] gap-6 border-b border-border/70 pb-2.5 font-mono text-[11px] uppercase tracking-wider text-muted-foreground md:grid">
            <span>English</span>
            <span>中文译名</span>
            <span>学科</span>
            <span>释义</span>
          </div>

          <div className="divide-y divide-border/55">
            {pagedGroups.map((group) => {
              const allSenses = allByKey.get(group.key) ?? group.entries
              const hiddenOtherSenses =
                selectedDomain === 'all'
                  ? []
                  : allSenses.filter((s) => s.domain !== selectedDomain)

              return (
                <div
                  key={group.key}
                  className="grid grid-cols-1 md:grid-cols-[220px_1fr] md:gap-6"
                >
                  {/* Left column: English term shown once per group */}
                  <div className="flex items-baseline gap-2 pt-4 pb-1 md:py-4">
                    <span className="font-mono text-[14.5px] font-semibold text-foreground">
                      {group.enTerm}
                    </span>
                    {group.entries.length === 1 && group.entries[0].keepOriginal && (
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        保留英文
                      </span>
                    )}
                  </div>

                  {/* Right columns: one or more discipline senses stacked cleanly */}
                  <div className="divide-y divide-border/45">
                    {group.entries.map((item) => {
                      const domain = getDomainMeta(item.domain)
                      return (
                        <div
                          key={item.id}
                          className="grid grid-cols-1 gap-1.5 py-3 md:grid-cols-[180px_100px_1fr] md:items-baseline md:gap-6 md:py-4"
                        >
                          <div className="flex items-baseline gap-2">
                            <span className="text-[14px] font-medium text-foreground">
                              {item.zhTerm}
                            </span>
                            {group.entries.length > 1 && item.keepOriginal && (
                              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                保留英文
                              </span>
                            )}
                          </div>

                          <div className="text-xs text-muted-foreground">
                            {domain.shortLabel}
                          </div>

                          <div className="space-y-1 text-[13.5px] text-muted-foreground">
                            <p className="leading-relaxed">
                              {item.shortDefinition || '—'}
                            </p>

                            {hiddenOtherSenses.length > 0 && (
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground/80">
                                <span>另见：</span>
                                {hiddenOtherSenses.map((other) => {
                                  const otherDomain = getDomainMeta(other.domain)
                                  return (
                                    <button
                                      key={other.id}
                                      type="button"
                                      onClick={() => setSelectedDomain(other.domain)}
                                      className="underline decoration-border underline-offset-4 transition-colors hover:text-foreground hover:decoration-foreground/60"
                                    >
                                      {otherDomain.shortLabel}「{other.zhTerm}」
                                    </button>
                                  )
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>

          <Pagination
            page={safePage}
            totalPages={totalPages}
            totalItems={grouped.length}
            itemUnit="条术语"
            onPageChange={handlePageChange}
          />
        </div>
      )}
    </div>
  )
}
