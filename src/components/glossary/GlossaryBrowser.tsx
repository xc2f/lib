'use client'

import { Search, X } from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'

import { EmptyState } from '@/components/cards/EmptyState'
import { Pagination } from '@/components/ui/pagination'
import { DOMAIN_LIST, getDomainMeta, isValidDomain } from '@/lib/domains'
import { getEntryInternalPath } from '@/lib/internalLinks'
import { cn } from '@/lib/utils'
import type { LibDomain, LibGlossary } from '@/types/cms'

export interface GlossaryBacklinkEntry {
  href: string
  label: string
  domain: LibDomain
  titleText: string
  tags: string[]
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function isStrictAcronym(term: string): boolean {
  return /^[A-Z][A-Z0-9-]{1,7}$/.test(term)
}

function matchesAsciiWord(haystack: string, term: string, caseSensitive: boolean): boolean {
  const flags = caseSensitive ? '' : 'i'
  const pattern = new RegExp(
    `(?:^|[^a-zA-Z0-9])${escapeRegExp(term)}(?:$|[^a-zA-Z0-9])`,
    flags,
  )
  return pattern.test(haystack)
}

interface GlossaryBrowserProps {
  terms: LibGlossary[]
  entries?: GlossaryBacklinkEntry[]
  initialDomain?: string
  initialQuery?: string
}

interface GroupedTerm {
  key: string
  enTerm: string
  entries: LibGlossary[]
}

const GLOSSARY_PER_PAGE = 24

interface ResolvedGlossarySource {
  href: string
  entryLabel: string
  headingLabel: string | null
  searchText: string
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/`([^`]+)`/g, '$1')
    .replace(/`/g, '')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/__([^_\n]+)__/g, '$1')
    .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

function resolveGlossarySource(
  item: LibGlossary,
): ResolvedGlossarySource | null {
  const { sourceEntry } = item
  if (!sourceEntry || typeof sourceEntry !== 'object') return null
  if (sourceEntry._status && sourceEntry._status !== 'published') return null

  const title = sourceEntry.title?.trim()
  const baseHref = getEntryInternalPath(sourceEntry)
  if (!title || !baseHref) return null

  const seriesTitle =
    sourceEntry.entryType === 'tutorial' &&
    sourceEntry.series &&
    typeof sourceEntry.series === 'object'
      ? sourceEntry.series.title?.trim()
      : null

  const entryLabel = seriesTitle ? `${seriesTitle} · ${title}` : title
  const rawHeading = item.sourceHeading?.trim()
  const headingLabel = rawHeading ? stripInlineMarkdown(rawHeading) : null
  const anchor = item.sourceAnchor?.trim() || null

  const params = new URLSearchParams()
  const enTerm = stripInlineMarkdown(item.enTerm)
  const zhTerm = stripInlineMarkdown(item.zhTerm)
  if (enTerm) params.set('term', enTerm)
  if (zhTerm.length >= 2 && zhTerm.toLowerCase() !== enTerm.toLowerCase()) {
    params.set('termZh', zhTerm)
  }

  const queryString = params.toString()
  const hash = anchor ? `#${encodeURIComponent(anchor)}` : ''
  const href = `${baseHref}${queryString ? `?${queryString}` : ''}${hash}`

  return {
    href,
    entryLabel,
    headingLabel,
    searchText: headingLabel ? `${entryLabel} ${headingLabel}` : entryLabel,
  }
}

export function GlossaryBrowser({
  terms,
  entries = [],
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
      const key = stripInlineMarkdown(item.enTerm).toLowerCase()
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

  const entriesByDomain = React.useMemo(() => {
    const map = new Map<LibDomain, GlossaryBacklinkEntry[]>()
    for (const entry of entries) {
      const list = map.get(entry.domain) ?? []
      list.push(entry)
      map.set(entry.domain, list)
    }
    return map
  }, [entries])

  const findRelatedEntries = React.useCallback(
    (item: LibGlossary, excludeHref?: string): Array<{ href: string; label: string }> => {
      const candidates = entriesByDomain.get(item.domain)
      if (!candidates || candidates.length === 0) return []

      const enTerm = stripInlineMarkdown(item.enTerm)
      const zhTerm = stripInlineMarkdown(item.zhTerm)
      const enLower = enTerm.toLowerCase()
      const zhLower = zhTerm.toLowerCase()
      const isAcronym = isStrictAcronym(enTerm)
      const canMatchEn = isAcronym || enTerm.length >= 4
      const canMatchZh = zhTerm.length >= 2 && zhLower !== enLower

      if (!canMatchEn && !canMatchZh) return []

      const params = new URLSearchParams()
      if (enTerm) params.set('term', enTerm)
      if (zhTerm.length >= 2 && zhLower !== enLower) {
        params.set('termZh', zhTerm)
      }
      const queryString = params.toString()

      const matched: Array<{ href: string; label: string }> = []
      for (const candidate of candidates) {
        if (excludeHref && excludeHref.startsWith(candidate.href)) continue

        // 1. Exact tag match (highest precision)
        const tagHit = candidate.tags.some((tag) => {
          const tagLower = tag.toLowerCase()
          return (
            (canMatchEn && (isAcronym ? tag === enTerm : tagLower === enLower)) ||
            (canMatchZh && tagLower === zhLower)
          )
        })

        // 2. Strict word-boundary match in title / originalTitle (no TL;DR noise)
        const titleHit =
          (canMatchEn && matchesAsciiWord(candidate.titleText, enTerm, isAcronym)) ||
          (canMatchZh && candidate.titleText.toLowerCase().includes(zhLower))

        if (tagHit || titleHit) {
          matched.push({
            href: `${candidate.href}${queryString ? `?${queryString}` : ''}`,
            label: candidate.label,
          })
          if (matched.length >= 3) break
        }
      }
      return matched
    },
    [entriesByDomain],
  )

  // Filter and group identical English terms into dictionary entries with multiple senses
  const grouped = React.useMemo<GroupedTerm[]>(() => {
    const lower = query.trim().toLowerCase()
    const filtered = terms.filter((item) => {
      if (selectedDomain !== 'all' && item.domain !== selectedDomain) {
        return false
      }
      if (!lower) return true
      const source = resolveGlossarySource(item)
      return (
        stripInlineMarkdown(item.enTerm).toLowerCase().includes(lower) ||
        stripInlineMarkdown(item.zhTerm).toLowerCase().includes(lower) ||
        (item.shortDefinition?.toLowerCase().includes(lower) ?? false) ||
        (source?.searchText.toLowerCase().includes(lower) ?? false)
      )
    })

    const map = new Map<string, GroupedTerm>()
    for (const item of filtered) {
      const displayEnTerm = stripInlineMarkdown(item.enTerm)
      const key = displayEnTerm.toLowerCase()
      const existing = map.get(key)
      if (existing) {
        existing.entries.push(item)
      } else {
        map.set(key, { key, enTerm: displayEnTerm, entries: [item] })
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
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between md:border-b md:border-border">
        <div className="lib-no-scrollbar flex flex-nowrap items-center gap-5 overflow-x-auto border-b border-border text-[13.5px] md:border-b-0">
          <button
            type="button"
            onClick={() => setSelectedDomain('all')}
            className={cn(
              'relative shrink-0 whitespace-nowrap pb-3 transition-colors',
              selectedDomain === 'all'
                ? 'font-medium text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-[1.5px] after:bg-foreground'
                : 'text-muted-foreground hover:text-foreground',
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
                  'relative shrink-0 whitespace-nowrap pb-3 transition-colors',
                  active
                    ? 'font-medium text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-[1.5px] after:bg-foreground'
                    : 'text-muted-foreground hover:text-foreground',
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

        <div className="relative w-full md:mb-2 md:-mt-2 md:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索术语..."
            className="lib-surface-recessed h-8 w-full rounded-lg pl-8 pr-7 text-xs text-foreground placeholder:text-muted-foreground transition-colors focus:border-foreground/25 focus:bg-card focus:outline-none"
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
              ? '当前暂无术语词条，收录后会显示在这里。'
              : '尝试更换关键词或切换到「全部」学科。'
          }
        />
      ) : (
        <div>
          <div className="hidden grid-cols-[240px_180px_100px_1fr] gap-6 border-b border-border pb-2.5 text-xs font-medium text-muted-foreground md:grid">
            <span>英文术语</span>
            <span>中文译名</span>
            <span>学科</span>
            <span>释义</span>
          </div>

          <div className="divide-y divide-border/80">
            {pagedGroups.map((group) => {
              const allSenses = allByKey.get(group.key) ?? group.entries
              const hiddenOtherSenses =
                selectedDomain === 'all'
                  ? []
                  : allSenses.filter((s) => s.domain !== selectedDomain)

              return (
                <div key={group.key}>
                  <div className="-mx-3 grid grid-cols-1 rounded-xl px-3 py-4 transition-colors hover:bg-card/75 md:grid-cols-[240px_1fr] md:gap-6 md:py-0">
                  {/* Left column: English term shown once per group */}
                  <div className="flex flex-wrap items-baseline gap-2 pb-1.5 md:py-4">
                    <span className="font-mono text-[15px] font-semibold tracking-[-0.01em] text-foreground md:text-[14.5px]">
                      {group.enTerm}
                    </span>
                    {group.entries.length === 1 && group.entries[0].keepOriginal && (
                      <span className="rounded-[5px] bg-muted/85 px-1.5 py-0.5 text-[10px] leading-none text-muted-foreground ring-1 ring-inset ring-border/80">
                        保留原文
                      </span>
                    )}
                  </div>

                  {/* Right columns: one or more discipline senses stacked cleanly */}
                  <div className="divide-y divide-dashed divide-border/60">
                    {group.entries.map((item, senseIndex) => {
                      const domain = getDomainMeta(item.domain)
                      const source = resolveGlossarySource(item)
                      const related = findRelatedEntries(item, source?.href)
                      return (
                        <div
                          key={item.id}
                          className={cn(
                            'grid grid-cols-1 gap-1.5 md:grid-cols-[180px_100px_1fr] md:items-baseline md:gap-6 md:py-4',
                            senseIndex > 0 ? 'pt-3' : '',
                            senseIndex < group.entries.length - 1 ? 'pb-3' : '',
                          )}
                        >
                          <div className="flex items-baseline justify-between gap-3 md:contents">
                            <div className="flex flex-wrap items-baseline gap-2">
                              <span className="text-[14px] font-medium text-foreground">
                                {stripInlineMarkdown(item.zhTerm)}
                              </span>
                              {group.entries.length > 1 && item.keepOriginal && (
                                <span className="rounded-[5px] bg-muted/85 px-1.5 py-0.5 text-[10px] leading-none text-muted-foreground ring-1 ring-inset ring-border/80">
                                  保留原文
                                </span>
                              )}
                            </div>

                            <div className="shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedDomain((prev) =>
                                    prev === item.domain ? 'all' : item.domain,
                                  )
                                }
                                title={`按「${domain.label}」筛选术语`}
                                className="text-xs text-muted-foreground transition-colors hover:text-primary"
                              >
                                {domain.shortLabel}
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1.5 text-[13.5px] text-muted-foreground">
                            <p className="leading-relaxed text-foreground/85">
                              {item.shortDefinition || '—'}
                            </p>

                            {source && (
                              <p className="text-xs leading-relaxed text-muted-foreground/85">
                                <span className="text-muted-foreground/75">来源：</span>
                                <Link
                                  href={source.href}
                                  className="text-foreground/75 underline decoration-border underline-offset-[3px] transition-colors hover:text-primary hover:decoration-primary/60"
                                >
                                  {source.entryLabel}
                                  {source.headingLabel && (
                                    <>
                                      <span className="mx-1 text-muted-foreground/60">
                                        ›
                                      </span>
                                      {source.headingLabel}
                                    </>
                                  )}
                                </Link>
                              </p>
                            )}

                            {related.length > 0 && (
                              <p className="text-xs leading-relaxed text-muted-foreground/85">
                                <span className="text-muted-foreground/75">相关：</span>
                                {related.map((entry, idx) => (
                                  <React.Fragment key={entry.href}>
                                    {idx > 0 && (
                                      <span className="mx-1.5 text-muted-foreground/50">
                                        ·
                                      </span>
                                    )}
                                    <Link
                                      href={entry.href}
                                      prefetch={false}
                                      className="text-foreground/75 underline decoration-border underline-offset-[3px] transition-colors hover:text-primary hover:decoration-primary/60"
                                    >
                                      {entry.label}
                                    </Link>
                                  </React.Fragment>
                                ))}
                              </p>
                            )}

                            {hiddenOtherSenses.length > 0 && (
                              <p className="text-xs leading-relaxed text-muted-foreground/85">
                                <span className="text-muted-foreground/75">另见：</span>
                                {hiddenOtherSenses.map((other, idx) => {
                                  const otherDomain = getDomainMeta(other.domain)
                                  return (
                                    <React.Fragment key={other.id}>
                                      {idx > 0 && (
                                        <span className="mx-1.5 text-muted-foreground/50">
                                          ·
                                        </span>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => setSelectedDomain(other.domain)}
                                        className="text-foreground/75 underline decoration-border underline-offset-[3px] transition-colors hover:text-primary hover:decoration-primary/60"
                                      >
                                        {otherDomain.shortLabel}「{other.zhTerm}」
                                      </button>
                                    </React.Fragment>
                                  )
                                })}
                              </p>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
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
