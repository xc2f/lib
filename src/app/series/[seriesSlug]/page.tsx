import { ChevronRight } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { EmptyState } from '@/components/cards/EmptyState'
import { DifficultyIndicator } from '@/components/ui/difficulty-indicator'
import { PrerequisiteChip } from '@/components/reader/PrerequisiteChip'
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
      <div
        className={
          coverUrl
            ? 'grid grid-cols-1 gap-10 border-b border-border/80 pb-10 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start'
            : 'border-b border-border/80 pb-10'
        }
      >
        <div className="max-w-2xl space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-muted-foreground">
              <nav aria-label="面包屑" className="inline-flex items-center gap-1.5">
                <Link
                  href="/series"
                  prefetch={false}
                  className="transition-colors hover:text-foreground"
                >
                  专题
                </Link>
                <span className="text-border">/</span>
                <Link
                  href={`/topics/${series.domain}`}
                  prefetch={false}
                  className="font-medium text-foreground/80 transition-colors hover:text-primary"
                >
                  {domain.label}
                </Link>
              </nav>
              <span className="text-border">·</span>
              <span>{SERIES_TYPE_LABELS[series.seriesType]}</span>
              <span className="text-border">·</span>
              <span>{SERIES_STATUS_LABELS[series.status]}</span>
              <span className="text-border">·</span>
              <span>{orderedChapters.length} 篇</span>
            </div>

            <h1 className="lib-page-title sm:text-[34px] sm:leading-[1.2]">
              {series.title}
            </h1>

            {series.description && (
              <p className="text-[15px] leading-[1.75] text-muted-foreground">
                {series.description}
              </p>
            )}
          </div>

          {firstChapter && (
            <div>
              <Link
                href={`/series/${series.slug}/${firstChapter.slug}`}
                prefetch={false}
                className="group inline-flex h-9 items-center gap-1 rounded-md bg-foreground px-4 text-xs font-medium text-background transition-opacity hover:opacity-90"
              >
                <span>开始阅读第一章</span>
                <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.85} />
              </Link>
            </div>
          )}

          {prerequisites.length > 0 && (
            <div className="space-y-2.5 border-t border-border/60 pt-5">
              <div className="text-xs font-medium text-muted-foreground">前置知识</div>
              <div className="flex flex-wrap gap-2">
                {prerequisites.map((item, idx) => (
                  <PrerequisiteChip key={item.id ?? `${item.text}-${idx}`} item={item} />
                ))}
              </div>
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
                          prefetch={false}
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
                            {group.chapters.some((c) => Boolean(c.readingTime)) && (
                              <span className="w-14 whitespace-nowrap text-right">
                                {chapter.readingTime ? `${chapter.readingTime} min` : ''}
                              </span>
                            )}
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
