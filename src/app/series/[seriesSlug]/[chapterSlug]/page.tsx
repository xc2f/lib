import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { AiSummaryCard } from '@/components/reader/AiSummaryCard'
import { AnnotationLayer } from '@/components/reader/AnnotationLayer'
import { AnnotationProvider } from '@/components/reader/AnnotationProvider'
import { ArticleFooterActions } from '@/components/reader/ArticleFooterActions'
import { BiRenderer } from '@/components/reader/BiRenderer'
import { MobileReaderDock } from '@/components/reader/MobileReaderDock'
import { PinnedBlocksProvider } from '@/components/reader/PinnedBlocksProvider'
import { PinnedReferenceOverlays } from '@/components/reader/PinnedReferenceOverlays'
import { ReaderSidebarPanel } from '@/components/reader/ReaderSidebarPanel'
import { ReadingHistoryTracker } from '@/components/reader/ReadingHistoryTracker'
import {
  SeriesChapterShell,
  SeriesInlineOnly,
} from '@/components/reader/SeriesChapterShell'
import { SourceMetaCard } from '@/components/reader/SourceMetaCard'
import { DifficultyIndicator } from '@/components/ui/difficulty-indicator'
import { extractBlockOrder } from '@/lib/annotations'
import {
  getEntryBySlug,
  getGlossaryTerms,
  getPublicAnnotationsByEntrySlug,
  getPublishedSourceLinkMap,
  getSeriesBySlug,
  getSeriesChapters,
} from '@/lib/cms'
import { getDomainMeta } from '@/lib/domains'
import { blocksHaveExternalMarkdownLinks } from '@/lib/internalLinks'
import { isMarkdownExportDisabled } from '@/lib/markdownExport'
import {
  extractToc,
  flattenGroupedChapters,
  hasBilingualContent,
  isOriginalOnlyEntry,
  formatDate,
  groupChaptersBySection,
} from '@/lib/utils'

export const revalidate = 300

interface SeriesChapterPageProps {
  params: Promise<{ seriesSlug: string; chapterSlug: string }>
}

export async function generateMetadata({
  params,
}: SeriesChapterPageProps): Promise<Metadata> {
  const { seriesSlug, chapterSlug } = await params
  const [series, entry] = await Promise.all([
    getSeriesBySlug(seriesSlug),
    getEntryBySlug(chapterSlug),
  ])
  if (!series || !entry) return { title: '章节未找到' }
  const domain = getDomainMeta(entry.domain)
  const description = entry.aiSummary?.tldr || series.description || undefined
  const ogParams = new URLSearchParams({
    title: entry.title,
    eyebrow: `${domain.label} · ${series.title}`,
  })
  if (description) ogParams.set('subtitle', description)
  const ogImage = `/api/og?${ogParams.toString()}`

  return {
    title: `${entry.title} · ${series.title}`,
    description,
    openGraph: {
      title: `${entry.title} · ${series.title}`,
      description,
      type: 'article',
      images: [{ url: ogImage, width: 1200, height: 630, alt: entry.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${entry.title} · ${series.title}`,
      description,
      images: [ogImage],
    },
  }
}

export default async function SeriesChapterPage({ params }: SeriesChapterPageProps) {
  const { seriesSlug, chapterSlug } = await params
  const [series, entry, initialAnnotations] = await Promise.all([
    getSeriesBySlug(seriesSlug),
    getEntryBySlug(chapterSlug),
    getPublicAnnotationsByEntrySlug(chapterSlug),
  ])

  if (!series || !entry) {
    notFound()
  }

  const blocks = entry.contentBlocks ?? []
  const [chapters, linkMap, domainGlossary] = await Promise.all([
    getSeriesChapters(series.id, series.slug),
    blocksHaveExternalMarkdownLinks(blocks)
      ? getPublishedSourceLinkMap()
      : Promise.resolve(null),
    getGlossaryTerms({ domain: entry.domain }),
  ])
  const groups = groupChaptersBySection(series, chapters)
  const flatChapters = flattenGroupedChapters(groups)

  const currentIdx = flatChapters.findIndex((c) => c.slug === entry.slug)
  const prevChapter = currentIdx > 0 ? flatChapters[currentIdx - 1] : null
  const nextChapter =
    currentIdx >= 0 && currentIdx < flatChapters.length - 1
      ? flatChapters[currentIdx + 1]
      : null
  const prevGroup = prevChapter?.sectionGroup?.trim() || null
  const nextGroup = nextChapter?.sectionGroup?.trim() || null

  const toc = extractToc(entry.contentBlocks ?? [])
  const hasBilingual = hasBilingualContent(entry.contentBlocks ?? [])
  const originalOnly = isOriginalOnlyEntry(entry)
  const blockOrder = extractBlockOrder(entry.contentBlocks ?? [])
  const domain = getDomainMeta(entry.domain)

  const sidebarSeries = {
    title: series.title,
    slug: series.slug,
  }
  const sidebarGroups = groups.map((group) => ({
    title: group.title,
    chapters: group.chapters.map((chapter) => ({
      id: chapter.id,
      slug: chapter.slug,
      title: chapter.title,
    })),
  }))

  return (
    <AnnotationProvider
      entrySlug={entry.slug}
      entryTitle={entry.title}
      blockOrder={blockOrder}
      initialAnnotations={initialAnnotations}
    >
      <PinnedBlocksProvider
        entrySlug={entry.slug}
        entryTitle={entry.title}
        entryHref={`/series/${series.slug}/${entry.slug}`}
        seriesSlug={series.slug}
        seriesTitle={series.title}
        toc={toc}
      >
      <ReadingHistoryTracker
        href={`/series/${series.slug}/${entry.slug}`}
        kind="chapter"
        title={entry.title}
        seriesTitle={series.title}
        domain={entry.domain}
      />
      <div className="lib-container pb-4 pt-6 sm:pb-6">
        <SeriesChapterShell
          series={sidebarSeries}
          groups={sidebarGroups}
          currentChapterSlug={entry.slug}
          sectionGroup={entry.sectionGroup}
          hasBilingual={hasBilingual}
          toc={<ReaderSidebarPanel toc={toc} hasBilingual={hasBilingual} />}
        >
          <header className="space-y-3 border-b border-border pb-5 sm:pb-6">
            {entry.sectionGroup && (
              <div className="lib-series-section-group hidden text-xs text-muted-foreground lg:block">
                {entry.sectionGroup}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-muted-foreground">
              <Link
                href={`/topics/${entry.domain}`}
                prefetch={false}
                className="font-medium text-foreground/80 hover:text-primary"
              >
                {domain.shortLabel}
              </Link>
              {entry.difficulty && (
                <>
                  <span className="text-muted-foreground/45" aria-hidden="true">·</span>
                  <DifficultyIndicator level={entry.difficulty} />
                </>
              )}
              {entry.readingTime ? (
                <>
                  <span className="text-muted-foreground/45" aria-hidden="true">·</span>
                  <span>约 {entry.readingTime} 分钟</span>
                </>
              ) : null}
              {entry.publishedAt && !entry.sourceMeta?.publishedDate && (
                <>
                  <span className="text-muted-foreground/45" aria-hidden="true">·</span>
                  <span>{formatDate(entry.publishedAt)}</span>
                </>
              )}
              {originalOnly && (
                <span className="inline-flex items-center rounded-[5px] bg-muted/85 px-1.5 py-[3px] text-[10.5px] font-medium leading-none text-muted-foreground ring-1 ring-inset ring-border/90 dark:bg-muted/70">
                  原文
                </span>
              )}
            </div>

            <h1 className="font-serif text-[24px] font-semibold leading-[1.3] tracking-[-0.02em] text-foreground sm:text-[32px] sm:leading-[1.2]">
              {entry.title}
            </h1>

            <SourceMetaCard sourceMeta={entry.sourceMeta} />
          </header>

          <AiSummaryCard aiSummary={entry.aiSummary} />

          <div className="mt-8">
            <BiRenderer
              blocks={entry.contentBlocks}
              domain={entry.domain}
              linkMap={linkMap}
              domainGlossary={domainGlossary}
            />
          </div>

          {entry.tags && entry.tags.length > 0 && (
            <div className="mt-10 flex flex-wrap items-center gap-3 border-t border-border/70 pt-5 text-xs text-muted-foreground">
              {entry.tags.map((tag) => (
                <Link
                  key={tag}
                  href={`/articles?tag=${encodeURIComponent(tag)}`}
                  prefetch={false}
                  className="hover:text-foreground"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          )}

          <ArticleFooterActions
            title={entry.title}
            slug={entry.slug}
            seriesTitle={series.title}
            originalAuthor={entry.sourceMeta?.author}
            originalOnly={originalOnly}
            allowMarkdownDownload={!isMarkdownExportDisabled(entry, series)}
          />

          {/* Mandatory Prev / Next Chapter Navigation */}
          <nav
            aria-label="章节翻页"
            className="mt-12 grid grid-cols-1 gap-3 border-t border-border pt-6 sm:grid-cols-2"
          >
            {prevChapter ? (
              <Link
                href={`/series/${series.slug}/${prevChapter.slug}`}
                prefetch={false}
                className="lib-surface lib-surface-interactive group flex min-w-0 flex-col items-start rounded-xl p-4"
              >
                <span className="inline-flex max-w-full items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="inline-flex shrink-0 items-center gap-1">
                    <ChevronLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" strokeWidth={1.75} />
                    上一章
                  </span>
                  {prevGroup && (
                    <>
                      <span className="shrink-0 text-muted-foreground/45" aria-hidden="true">·</span>
                      <span className="truncate">{prevGroup}</span>
                    </>
                  )}
                </span>
                <span className="mt-1.5 line-clamp-1 font-serif text-[15px] font-semibold tracking-[-0.015em] text-foreground transition-colors group-hover:text-primary">
                  {prevChapter.title}
                </span>
              </Link>
            ) : (
              <Link
                href={`/series/${series.slug}`}
                prefetch={false}
                className="flex flex-col items-start rounded-xl border border-dashed border-border/85 bg-card/45 p-4 text-muted-foreground transition-colors hover:border-foreground/15 hover:bg-card/80 hover:text-foreground"
              >
                <span className="inline-flex items-center gap-1 text-xs">
                  <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                  返回专题目录
                </span>
                <span className="mt-1.5 line-clamp-1 font-serif text-[15px] font-semibold tracking-[-0.015em]">
                  {series.title}
                </span>
              </Link>
            )}

            {nextChapter ? (
              <Link
                href={`/series/${series.slug}/${nextChapter.slug}`}
                prefetch={false}
                className="lib-surface lib-surface-interactive group flex min-w-0 flex-col items-end rounded-xl p-4 text-right"
              >
                <span className="inline-flex max-w-full items-center gap-1.5 text-xs text-muted-foreground">
                  {nextGroup && (
                    <>
                      <span className="truncate">{nextGroup}</span>
                      <span className="shrink-0 text-muted-foreground/45" aria-hidden="true">·</span>
                    </>
                  )}
                  <span className="inline-flex shrink-0 items-center gap-1">
                    下一章
                    <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} />
                  </span>
                </span>
                <span className="mt-1.5 line-clamp-1 font-serif text-[15px] font-semibold tracking-[-0.015em] text-foreground transition-colors group-hover:text-primary">
                  {nextChapter.title}
                </span>
              </Link>
            ) : (
              <Link
                href={`/series/${series.slug}`}
                prefetch={false}
                className="flex flex-col items-end rounded-xl border border-dashed border-border/85 bg-card/45 p-4 text-right text-muted-foreground transition-colors hover:border-foreground/15 hover:bg-card/80 hover:text-foreground"
              >
                <span className="inline-flex items-center gap-1 text-xs">
                  已是最后一章
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </span>
                <span className="mt-1.5 line-clamp-1 font-serif text-[15px] font-semibold tracking-[-0.015em]">
                  返回专题目录
                </span>
              </Link>
            )}
          </nav>
          <SeriesInlineOnly>
            <MobileReaderDock toc={toc} hasSeriesChapters hasBilingual={hasBilingual} />
          </SeriesInlineOnly>
        </SeriesChapterShell>
      </div>
      <PinnedReferenceOverlays sidebarBreakpoint="xl" />
      <AnnotationLayer />
      </PinnedBlocksProvider>
    </AnnotationProvider>
  )
}
