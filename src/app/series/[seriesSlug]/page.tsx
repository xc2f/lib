import { ChevronRight } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { EmptyState } from '@/components/cards/EmptyState'
import { DifficultyIndicator } from '@/components/ui/difficulty-indicator'
import { getSeriesBySlug, getSeriesChapters, resolveMediaUrl } from '@/lib/cms'
import {
  getDomainMeta,
  SERIES_STATUS_LABELS,
  SERIES_TYPE_LABELS,
} from '@/lib/domains'
import { flattenGroupedChapters, groupChaptersBySection } from '@/lib/utils'

export const revalidate = 300

interface SeriesDetailPageProps {
  params: Promise<{ seriesSlug: string }>
}

export async function generateMetadata({
  params,
}: SeriesDetailPageProps): Promise<Metadata> {
  const { seriesSlug } = await params
  const series = await getSeriesBySlug(seriesSlug)
  if (!series) return { title: '专题未找到' }
  return {
    title: series.title,
    description: series.description || `${series.title} 双语精读专题目录`,
  }
}

export default async function SeriesDetailPage({ params }: SeriesDetailPageProps) {
  const { seriesSlug } = await params
  const series = await getSeriesBySlug(seriesSlug)

  if (!series) {
    notFound()
  }

  const chapters = await getSeriesChapters(series.id, series.slug)
  const groups = groupChaptersBySection(series, chapters)
  const orderedChapters = flattenGroupedChapters(groups)
  const firstChapter = orderedChapters[0]

  const domain = getDomainMeta(series.domain)
  const coverUrl = resolveMediaUrl(series.coverImage, 'large')
  const prerequisites = (series.prerequisites ?? []).filter((p) => p.text?.trim())

  return (
    <div className="lib-container space-y-12 py-12">
      {/* Top section aligned to unified container */}
      <div className="grid grid-cols-1 gap-10 border-b border-border/80 pb-10 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="space-y-5">
          <nav className="flex items-center gap-2 text-xs text-muted-foreground">
            <Link href="/series" className="hover:text-foreground">
              专题系列
            </Link>
            <span className="text-border">/</span>
            <Link href={`/topics/${series.domain}`} className="hover:text-foreground">
              {domain.label}
            </Link>
          </nav>

          <div className="space-y-2">
            <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
              {domain.shortLabel} · {SERIES_TYPE_LABELS[series.seriesType]} ·{' '}
              {SERIES_STATUS_LABELS[series.status]} · {orderedChapters.length} 篇
            </div>
            <h1 className="lib-page-title sm:text-[34px]">{series.title}</h1>
          </div>

          {series.description && (
            <p className="max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
              {series.description}
            </p>
          )}

          {prerequisites.length > 0 && (
            <div className="flex flex-wrap items-baseline gap-2 pt-1 text-xs">
              <span className="font-medium text-muted-foreground">前置知识：</span>
              {prerequisites.map((item, idx) => (
                <span
                  key={item.id ?? idx}
                  className="rounded-md border border-border/80 bg-card px-2 py-0.5 text-foreground/85"
                >
                  {item.text}
                </span>
              ))}
            </div>
          )}

          {firstChapter && (
            <div className="pt-2">
              <Link
                href={`/series/${series.slug}/${firstChapter.slug}`}
                className="group inline-flex h-9 items-center gap-1 rounded-md bg-foreground px-4 text-xs font-medium text-background transition-opacity hover:opacity-90"
              >
                <span>开始阅读第一章</span>
                <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.85} />
              </Link>
            </div>
          )}
        </div>

        {coverUrl && (
          <div className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverUrl}
              alt={series.title}
              className="aspect-[16/10] w-full object-cover"
            />
          </div>
        )}
      </div>

      {/* Chapter directory */}
      <section className="max-w-[820px] space-y-8">
        <div className="space-y-0.5">
          <div className="lib-eyebrow">CONTENTS</div>
          <h2 className="text-lg font-semibold tracking-[-0.015em] text-foreground">
            章节目录
          </h2>
        </div>

        {groups.length > 0 ? (
          <div className="space-y-8">
            {groups.map((group, groupIdx) => (
              <div key={group.title} className="space-y-2.5">
                {(groups.length > 1 || group.title !== '全部章节') && (
                  <h3 className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                    {String(groupIdx + 1).padStart(2, '0')} · {group.title}
                  </h3>
                )}

                <ol className="divide-y divide-border/60 border-t border-border/70">
                  {group.chapters.map((chapter, idx) => (
                      <li key={chapter.id}>
                        <Link
                          href={`/series/${series.slug}/${chapter.slug}`}
                          className="group -mx-3 flex items-baseline justify-between gap-4 rounded-lg px-3 py-3.5 transition-colors hover:bg-muted/45"
                        >
                          <div className="flex min-w-0 items-baseline gap-3.5">
                            <span className="font-mono text-xs tabular-nums text-muted-foreground">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <div className="min-w-0">
                              <div className="text-[15px] font-medium text-foreground transition-colors group-hover:text-primary">
                                {chapter.title}
                              </div>
                              {chapter.sourceMeta?.originalTitle && (
                                <div className="mt-0.5 truncate text-xs text-muted-foreground">
                                  {chapter.sourceMeta.originalTitle}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-3 text-xs tabular-nums text-muted-foreground">
                            {chapter.difficulty && (
                              <DifficultyIndicator
                                level={chapter.difficulty}
                                className="hidden sm:inline-flex"
                              />
                            )}
                            {chapter.readingTime ? (
                              <span>{chapter.readingTime} min</span>
                            ) : null}
                          </div>
                        </Link>
                      </li>
                    ))}
                </ol>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="本系列暂无已发布章节"
            description="在后台创建类型为「系列章节」并关联到本系列的条目后，将自动出现在目录中。"
          />
        )}
      </section>
    </div>
  )
}
