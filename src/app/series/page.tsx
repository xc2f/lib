import type { Metadata } from 'next'
import Link from 'next/link'

import { EmptyState } from '@/components/cards/EmptyState'
import { SeriesCard } from '@/components/cards/SeriesCard'
import { Pagination } from '@/components/ui/pagination'
import { getAllSeries, getPaginatedSeries, getSeriesChapterCounts } from '@/lib/cms'
import { DOMAIN_LIST, isValidDomain } from '@/lib/domains'
import { cn } from '@/lib/utils'
import type { SeriesType } from '@/types/cms'

export const revalidate = 300

export const metadata: Metadata = {
  title: '专题',
  description: '成套整理的双语技术教程与专题合集。',
}

const SERIES_PER_PAGE = 12

interface SeriesIndexPageProps {
  searchParams: Promise<{ domain?: string; type?: string; page?: string }>
}

function parsePage(raw?: string): number {
  const n = Number.parseInt(raw ?? '1', 10)
  return Number.isFinite(n) && n > 0 ? n : 1
}

function buildSeriesHref(params: {
  domain?: string
  type?: string
  page?: number
}): string {
  const sp = new URLSearchParams()
  if (params.domain) sp.set('domain', params.domain)
  if (params.type) sp.set('type', params.type)
  if (params.page && params.page > 1) sp.set('page', String(params.page))
  const qs = sp.toString()
  return qs ? `/series?${qs}` : '/series'
}

export default async function SeriesIndexPage({ searchParams }: SeriesIndexPageProps) {
  const { domain: rawDomain, type: rawType, page: rawPage } = await searchParams
  const activeDomain = rawDomain && isValidDomain(rawDomain) ? rawDomain : undefined
  const activeType: SeriesType | undefined =
    rawType === 'tutorial' || rawType === 'collection' ? rawType : undefined
  const currentPage = parsePage(rawPage)

  const [seriesPage, allSeries, chapterCounts] = await Promise.all([
    getPaginatedSeries({
      domain: activeDomain,
      seriesType: activeType,
      page: currentPage,
      limit: SERIES_PER_PAGE,
    }),
    getAllSeries({ limit: 500 }),
    getSeriesChapterCounts(),
  ])
  const filtered = seriesPage.docs

  const domainCounts: Record<string, number> = { all: 0 }
  for (const d of DOMAIN_LIST) domainCounts[d.value] = 0
  for (const item of allSeries) {
    if (activeType && item.seriesType !== activeType) continue
    domainCounts.all += 1
    domainCounts[item.domain] = (domainCounts[item.domain] ?? 0) + 1
  }

  return (
    <div className="lib-container space-y-8 py-12">
      <div className="space-y-1.5">
        <div className="lib-eyebrow">SERIES</div>
        <h1 className="lib-page-title">专题</h1>
        <p className="text-sm text-muted-foreground">
          成套整理的教程与专题，按章节顺序阅读。
        </p>
      </div>

      {/* Unified underline tab bar */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border">
        <div className="flex flex-wrap items-center gap-5 text-[13.5px]">
          <Link
            href={rawType ? `/series?type=${rawType}` : '/series'}
            className={cn(
              '-mb-px border-b-[1.5px] pb-3 transition-colors',
              !activeDomain
                ? 'border-foreground font-medium text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            全部{' '}
            <span className="tabular-nums text-xs opacity-65">
              {domainCounts.all ?? 0}
            </span>
          </Link>
          {DOMAIN_LIST.map((d) => {
            const active = activeDomain === d.value
            const href = rawType
              ? `/series?domain=${d.value}&type=${rawType}`
              : `/series?domain=${d.value}`
            return (
              <Link
                key={d.value}
                href={href}
                className={cn(
                  '-mb-px border-b-[1.5px] pb-3 transition-colors',
                  active
                    ? 'border-foreground font-medium text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {d.shortLabel}{' '}
                <span className="tabular-nums text-xs opacity-65">
                  {domainCounts[d.value] ?? 0}
                </span>
              </Link>
            )
          })}
        </div>

        <div className="flex items-center gap-4 pb-3 text-xs">
          {[
            { value: '', label: '全部' },
            { value: 'tutorial', label: '教程' },
            { value: 'collection', label: '合集' },
          ].map((opt) => {
            const active = (rawType ?? '') === opt.value
            const params = new URLSearchParams()
            if (activeDomain) params.set('domain', activeDomain)
            if (opt.value) params.set('type', opt.value)
            const qs = params.toString()
            return (
              <Link
                key={opt.value || 'all'}
                href={qs ? `/series?${qs}` : '/series'}
                className={cn(
                  'transition-colors',
                  active
                    ? 'font-medium text-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {opt.label}
              </Link>
            )
          })}
        </div>
      </div>

      {filtered.length > 0 ? (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((series) => (
              <SeriesCard
                key={series.id}
                series={series}
                chapterCount={chapterCounts.get(String(series.id))}
              />
            ))}
          </div>
          <Pagination
            page={seriesPage.page}
            totalPages={seriesPage.totalPages}
            totalItems={seriesPage.totalDocs}
            itemUnit="个专题"
            getPageHref={(p) =>
              buildSeriesHref({
                domain: activeDomain,
                type: activeType,
                page: p,
              })
            }
          />
        </>
      ) : (
        <EmptyState
          title="没有找到匹配的专题"
          description="试试切换其他学科或分类。"
          actionHref="/series"
          actionLabel="查看全部专题"
        />
      )}
    </div>
  )
}
