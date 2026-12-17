import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { EmptyState } from '@/components/cards/EmptyState'
import { ChapterSummaryPreview } from '@/components/reader/ChapterSummaryPreview'
import { PrerequisiteChip } from '@/components/reader/PrerequisiteChip'
import {
  ChapterLastReadBadge,
  SeriesProgressProvider,
  SeriesReadingCta,
} from '@/components/reader/SeriesReadingProgress'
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
  const hasMultipleGroups = groups.length > 1

  let runningChapterIndex = 0
  const indexedGroups = groups.map((group, groupIdx) => ({
    ...group,
    anchorId: `section-${groupIdx + 1}`,
    chapters: group.chapters.map((chapter) => {
      runningChapterIndex += 1
      return {
        chapter,
        number: runningChapterIndex,
      }
    }),
  }))

  return (
    <SeriesProgressProvider seriesSlug={series.slug}>
      <div className="lib-container py-10">
        {/* Header hero */}
        <header
          className={
            coverUrl
              ? 'grid grid-cols-1 gap-6 border-b border-border/80 pb-8 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-center lg:gap-10'
              : 'border-b border-border/80 pb-8'
          }
        >
          <div className={coverUrl ? 'min-w-0 space-y-5' : 'max-w-3xl space-y-5'}>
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
          </div>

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
        </header>

        {/* Chapter directory with sticky left rail */}
        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-12">
          <aside className="h-full">
            <div className="lib-scrollbar space-y-6 lg:sticky lg:top-[100px] lg:max-h-[calc(100vh-7.5rem)] lg:overflow-y-auto">
              <div className="space-y-0.5">
                <div className="lib-eyebrow">CONTENTS</div>
                <h2 className="text-lg font-semibold tracking-[-0.015em] text-foreground">
                  章节目录
                </h2>
              </div>

              {hasMultipleGroups && (
                <nav aria-label="章节分组导航" className="hidden space-y-1 lg:block">
                  {indexedGroups.map((group) => (
                    <a
                      key={group.anchorId}
                      href={`#${group.anchorId}`}
                      className="group flex items-baseline justify-between gap-3 rounded-md px-2 py-1.5 -mx-2 text-[13px] text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
                    >
                      <span className="truncate">{group.title}</span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground/65 group-hover:text-muted-foreground">
                        {group.chapters.length}
                      </span>
                    </a>
                  ))}
                </nav>
              )}

              {prerequisites.length > 0 && (
                <div
                  className={
                    hasMultipleGroups
                      ? 'space-y-2.5 lg:border-t lg:border-border/60 lg:pt-5'
                      : 'space-y-2.5'
                  }
                >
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

          <section className="min-w-0">
            {indexedGroups.length > 0 ? (
              <div className="space-y-10">
                {indexedGroups.map((group) => {
                  const showGroupHeader = hasMultipleGroups || group.title !== '全部章节'
                  return (
                    <div
                      key={group.anchorId}
                      id={group.anchorId}
                      className="scroll-mt-[100px]"
                    >
                      {showGroupHeader && (
                        <div className="flex items-baseline justify-between gap-4 border-b border-border/80 pb-2.5">
                          <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">
                            {group.title}
                          </h3>
                          <span className="shrink-0 text-xs tabular-nums text-muted-foreground/75">
                            {group.chapters.length} 篇
                          </span>
                        </div>
                      )}

                      <ol
                        className={
                          showGroupHeader
                            ? 'divide-y divide-border/55'
                            : 'divide-y divide-border/55 border-t border-border/70'
                        }
                      >
                        {group.chapters.map(({ chapter, number }) => (
                          <li key={chapter.id}>
                            <Link
                              href={`/series/${series.slug}/${chapter.slug}`}
                              prefetch={false}
                              className="group -mx-3 flex items-start gap-4 rounded-lg px-3 py-3.5 transition-colors hover:bg-muted/45"
                            >
                              <span className="w-6 shrink-0 pt-[3px] font-mono text-xs tabular-nums text-muted-foreground/70 transition-colors group-hover:text-muted-foreground">
                                {String(number).padStart(2, '0')}
                              </span>

                              <div className="min-w-0 flex-1">
                                <div className="flex items-baseline justify-between gap-4">
                                  <div className="flex min-w-0 flex-1 items-baseline gap-2">
                                    <span className="min-w-0 shrink truncate text-[15px] font-medium leading-snug text-foreground transition-colors group-hover:text-primary">
                                      {chapter.title}
                                    </span>
                                    {chapter.sourceMeta?.originalTitle && (
                                      <span className="min-w-0 shrink-[999] truncate text-xs font-normal text-muted-foreground/65">
                                        {chapter.sourceMeta.originalTitle}
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex shrink-0 items-center gap-2.5">
                                    <ChapterLastReadBadge chapterSlug={chapter.slug} />
                                    {chapter.readingTime ? (
                                      <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground/75">
                                        {chapter.readingTime} min
                                      </span>
                                    ) : null}
                                  </div>
                                </div>

                                {chapter.aiSummary?.tldr?.trim() && (
                                  <ChapterSummaryPreview text={chapter.aiSummary.tldr.trim()} />
                                )}
                              </div>
                            </Link>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )
                })}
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
