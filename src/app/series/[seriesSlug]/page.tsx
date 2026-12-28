import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { PrerequisiteChip } from '@/components/reader/PrerequisiteChip'
import { SeriesDirectoryWorkspace } from '@/components/reader/SeriesDirectoryWorkspace'
import {
  SeriesProgressProvider,
  SeriesReadingCta,
} from '@/components/reader/SeriesReadingProgress'
import {
  getPublicAnnotationsBySeriesSlug,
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
import {
  flattenGroupedChapters,
  groupChaptersBySection,
  isOriginalOnlyEntry,
} from '@/lib/utils'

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

  const [chapters, initialAnnotations] = await Promise.all([
    getSeriesChapters(series.id, series.slug),
    getPublicAnnotationsBySeriesSlug(series.slug),
  ])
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
  const directoryGroups = groups.map((group, groupIdx) => ({
    title: group.title,
    anchorId: `section-${groupIdx + 1}`,
    chapters: group.chapters.map((chapter) => {
      runningChapterIndex += 1
      return {
        id: chapter.id,
        slug: chapter.slug,
        title: chapter.title,
        number: runningChapterIndex,
        originalTitle: chapter.sourceMeta?.originalTitle ?? null,
        originalOnly: isOriginalOnlyEntry(chapter),
        readingTime: chapter.readingTime ?? null,
        tldr: chapter.aiSummary?.tldr?.trim() || null,
      }
    }),
  }))

  return (
    <SeriesProgressProvider seriesSlug={series.slug}>
      <div className="lib-container pb-4 pt-10 sm:pb-6">
        {/* Header hero */}
        <header
          className={
            coverUrl
              ? 'grid grid-cols-1 gap-6 border-b border-border pb-8 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-center lg:gap-10'
              : 'border-b border-border pb-8'
          }
        >
          <div className={coverUrl ? 'min-w-0 space-y-5' : 'max-w-3xl space-y-5'}>
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-muted-foreground">
                <Link
                  href={`/topics/${series.domain}`}
                  prefetch={false}
                  className="font-medium text-foreground/80 transition-colors hover:text-primary"
                >
                  {domain.label}
                </Link>
                <span className="text-muted-foreground/40" aria-hidden="true">·</span>
                <span>{SERIES_TYPE_LABELS[series.seriesType]}</span>
                <span className="text-muted-foreground/40" aria-hidden="true">·</span>
                <span>{SERIES_STATUS_LABELS[series.status]}</span>
                <span className="text-muted-foreground/40" aria-hidden="true">·</span>
                <span>{orderedChapters.length} 篇</span>
                {totalReadingLabel && (
                  <>
                    <span className="text-muted-foreground/40" aria-hidden="true">·</span>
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

            {prerequisites.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted-foreground">前置知识</span>
                {prerequisites.map((item, idx) => (
                  <PrerequisiteChip
                    key={item.id ?? `${item.text}-${idx}`}
                    item={item}
                  />
                ))}
              </div>
            )}

            {ctaChapters.length > 0 && (
              <SeriesReadingCta seriesSlug={series.slug} chapters={ctaChapters} />
            )}
          </div>

          {coverUrl && (
            <div className="lib-surface overflow-hidden rounded-xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={coverUrl}
                alt={series.title}
                decoding="async"
                fetchPriority="high"
                style={coverPosition ? { objectPosition: coverPosition } : undefined}
                className="aspect-[16/10] w-full object-cover"
              />
            </div>
          )}
        </header>

        {/* Chapter directory & series notes overview */}
        <SeriesDirectoryWorkspace
          seriesSlug={series.slug}
          seriesTitle={series.title}
          groups={directoryGroups}
          hasMultipleGroups={hasMultipleGroups}
          initialAnnotations={initialAnnotations}
        />
      </div>
    </SeriesProgressProvider>
  )
}
