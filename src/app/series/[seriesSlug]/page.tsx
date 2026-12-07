import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { EmptyState } from '@/components/cards/EmptyState'
import { PrerequisiteChip } from '@/components/reader/PrerequisiteChip'
import {
  ChapterLastReadBadge,
  SeriesProgressProvider,
  SeriesReadingCta,
} from '@/components/reader/SeriesReadingProgress'
import { DifficultyIndicator } from '@/components/ui/difficulty-indicator'
import {
  getSeriesBySlug,
  getSeriesChapters,
  resolveMediaObjectPosition,
  resolveMediaUrl,
} from '@/lib/cms'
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

function formatTotalReadingTime(totalMinutes: number): string | null {
  if (totalMinutes <= 0) return null
  if (totalMinutes < 60) return `约 ${totalMinutes} 分钟`
  const hours = Math.floor(totalMinutes / 60)
  const mins = totalMinutes % 60
  return mins > 0 ? `约 ${hours} 小时 ${mins} 分钟` : `约 ${hours} 小时`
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
  const ctaChapters = orderedChapters.map((chapter) => ({
    slug: chapter.slug,
    title: chapter.title,
  }))

  const domain = getDomainMeta(series.domain)
  const coverUrl = resolveMediaUrl(series.coverImage, 'large')
  const coverPosition = resolveMediaObjectPosition(series.coverImage)
  const prerequisites = (series.prerequisites ?? []).filter((p) => p.text?.trim())
  const totalReadingMinutes = orderedChapters.reduce(
    (sum, chapter) => sum + (chapter.readingTime ?? 0),
    0,
  )
  const totalReadingLabel = formatTotalReadingTime(totalReadingMinutes)
  const hasAside = Boolean(coverUrl || prerequisites.length > 0)

  return (
    <SeriesProgressProvider seriesSlug={series.slug}>
      <div className="lib-container py-10">
        <div
          className={
            hasAside
              ? 'grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:grid-rows-[auto_1fr] lg:gap-x-12 lg:gap-y-10'
              : 'max-w-[820px] space-y-10'
          }
        >
          {/* Header */}
          <header
            className={
              hasAside
                ? 'min-w-0 space-y-5 border-b border-border/80 pb-8 lg:col-start-1 lg:row-start-1'
                : 'min-w-0 space-y-5 border-b border-border/80 pb-8'
            }
          >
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
                {totalReadingLabel && (
                  <>
                    <span className="text-border">·</span>
                    <span>{totalReadingLabel}</span>
                  </>
                )}
              </div>

              <h1 className="lib-page-title sm:text-[34px] sm:leading-[1.2]">
                {series.title}
              </h1>

              {series.description && (
                <p className="max-w-2xl text-[15px] leading-[1.75] text-muted-foreground">
                  {series.description}
                </p>
              )}
            </div>

            {ctaChapters.length > 0 && (
              <SeriesReadingCta seriesSlug={series.slug} chapters={ctaChapters} />
            )}
          </header>

          {/* Right sticky rail (cover & prerequisites only, no redundant summary box) */}
          {hasAside && (
            <aside className="h-full lg:col-start-2 lg:row-start-1 lg:row-span-2">
              <div className="lib-scrollbar space-y-6 lg:sticky lg:top-[100px] lg:max-h-[calc(100vh-7.5rem)] lg:overflow-y-auto">
                {coverUrl && (
                  <div className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={coverUrl}
                      alt={series.title}
                      style={coverPosition ? { objectPosition: coverPosition } : undefined}
                      className="aspect-[16/10] w-full object-cover"
                    />
                  </div>
                )}

                {prerequisites.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="text-xs font-medium text-muted-foreground">前置知识</div>
                    <div className="flex flex-wrap gap-2">
                      {prerequisites.map((item, idx) => (
                        <PrerequisiteChip
                          key={item.id ?? `${item.text}-${idx}`}
                          item={item}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </aside>
          )}

          {/* Chapter directory */}
          <section
            className={
              hasAside
                ? 'min-w-0 space-y-8 lg:col-start-1 lg:row-start-2'
                : 'min-w-0 space-y-8'
            }
          >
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
                              <div className="flex flex-wrap items-center gap-2 text-[15px] font-medium text-foreground transition-colors group-hover:text-primary">
                                <span>{chapter.title}</span>
                                <ChapterLastReadBadge chapterSlug={chapter.slug} />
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
      </div>
    </SeriesProgressProvider>
  )
}
