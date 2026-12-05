import type { Metadata } from 'next'
import Link from 'next/link'

import { EmptyState } from '@/components/cards/EmptyState'
import { SeriesCard } from '@/components/cards/SeriesCard'
import { getAllSeries, getSeriesChapterCounts } from '@/lib/cms'
import { DOMAIN_LIST, isValidDomain } from '@/lib/domains'
import { cn } from '@/lib/utils'

export const revalidate = 300

export const metadata: Metadata = {
  title: '专题系列',
  description: '成套整理的双语技术教程与专题合集。',
}

interface SeriesIndexPageProps {
  searchParams: Promise<{ domain?: string; type?: string }>
}

export default async function SeriesIndexPage({ searchParams }: SeriesIndexPageProps) {
  const { domain: rawDomain, type: rawType } = await searchParams
  const activeDomain = rawDomain && isValidDomain(rawDomain) ? rawDomain : undefined

  const [allSeries, chapterCounts] = await Promise.all([
    getAllSeries({ domain: activeDomain, limit: 100 }),
    getSeriesChapterCounts(),
  ])
  const filtered =
    rawType === 'tutorial' || rawType === 'collection'
      ? allSeries.filter((s) => s.seriesType === rawType)
      : allSeries

  return (
    <div className="lib-container space-y-8 py-12">
      <div className="space-y-1.5">
        <div className="lib-eyebrow">SERIES</div>
        <h1 className="lib-page-title">专题系列</h1>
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
            全部学科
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
                {d.shortLabel}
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
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((series) => (
            <SeriesCard
              key={series.id}
              series={series}
              chapterCount={chapterCounts.get(String(series.id))}
            />
          ))}
        </div>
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
