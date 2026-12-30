import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { ArticleCard } from '@/components/cards/ArticleCard'
import { AiSummaryCard } from '@/components/reader/AiSummaryCard'
import { AnnotationLayer } from '@/components/reader/AnnotationLayer'
import { AnnotationProvider } from '@/components/reader/AnnotationProvider'
import { ArticleFooterActions } from '@/components/reader/ArticleFooterActions'
import { BiRenderer } from '@/components/reader/BiRenderer'
import { MobileReaderDock } from '@/components/reader/MobileReaderDock'
import { PinnedBlocksProvider } from '@/components/reader/PinnedBlocksProvider'
import { PinnedReferenceOverlays } from '@/components/reader/PinnedReferenceOverlays'
import { ReaderFocusFloatingBar } from '@/components/reader/ReaderPreferencesProvider'
import { ReaderSidebarPanel } from '@/components/reader/ReaderSidebarPanel'
import { ReadingHistoryTracker } from '@/components/reader/ReadingHistoryTracker'
import { SourceMetaCard } from '@/components/reader/SourceMetaCard'
import { DifficultyIndicator } from '@/components/ui/difficulty-indicator'
import { extractBlockOrder } from '@/lib/annotations'
import {
  getEntryBySlug,
  getGlossaryTerms,
  getPublicAnnotationsByEntrySlug,
  getPublishedSourceLinkMap,
  getRelatedArticles,
} from '@/lib/cms'
import { getDomainMeta } from '@/lib/domains'
import { blocksHaveExternalMarkdownLinks } from '@/lib/internalLinks'
import { isMarkdownExportDisabled } from '@/lib/markdownExport'
import {
  extractToc,
  formatDate,
  hasBilingualContent,
  isOriginalOnlyEntry,
} from '@/lib/utils'

export const revalidate = 300

interface ArticleDetailPageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({
  params,
}: ArticleDetailPageProps): Promise<Metadata> {
  const { slug } = await params
  const entry = await getEntryBySlug(slug)
  if (!entry) return { title: '文章未找到' }
  const domain = getDomainMeta(entry.domain)
  const description =
    entry.aiSummary?.tldr || entry.sourceMeta?.originalTitle || undefined
  const ogParams = new URLSearchParams({
    title: entry.title,
    eyebrow: `${domain.label} · 文章`,
  })
  if (description) ogParams.set('subtitle', description)
  const ogImage = `/api/og?${ogParams.toString()}`

  return {
    title: entry.title,
    description,
    openGraph: {
      title: entry.title,
      description,
      type: 'article',
      images: [{ url: ogImage, width: 1200, height: 630, alt: entry.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: entry.title,
      description,
      images: [ogImage],
    },
  }
}

export default async function ArticleDetailPage({ params }: ArticleDetailPageProps) {
  const { slug } = await params
  const [entry, initialAnnotations] = await Promise.all([
    getEntryBySlug(slug),
    getPublicAnnotationsByEntrySlug(slug),
  ])

  if (!entry) {
    notFound()
  }

  const blocks = entry.contentBlocks ?? []
  const [relatedArticles, linkMap, domainGlossary] = await Promise.all([
    getRelatedArticles(entry, 4),
    blocksHaveExternalMarkdownLinks(blocks)
      ? getPublishedSourceLinkMap()
      : Promise.resolve(null),
    getGlossaryTerms({ domain: entry.domain }),
  ])

  const toc = extractToc(entry.contentBlocks ?? [])
  const hasBilingual = hasBilingualContent(entry.contentBlocks ?? [])
  const originalOnly = isOriginalOnlyEntry(entry)
  const blockOrder = extractBlockOrder(entry.contentBlocks ?? [])
  const domain = getDomainMeta(entry.domain)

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
        entryHref={`/articles/${entry.slug}`}
        toc={toc}
      >
      <ReadingHistoryTracker
        href={`/articles/${entry.slug}`}
        kind="article"
        title={entry.title}
        domain={entry.domain}
      />
      <div className="lib-container pb-4 pt-6 sm:pb-6">
      {/* Keep a focused reading column and align the right rail with the header search bar */}
      <div className="lib-article-grid grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_332px] xl:grid-cols-[minmax(0,760px)_332px] xl:gap-11">
        <article className="lib-article-main mx-auto w-full min-w-0 max-w-[760px] lg:mx-0 lg:max-w-none">
          <div className="lib-article-back lib-print-hidden mb-4 sm:mb-5">
            <Link
              href="/articles"
              prefetch={false}
              className="group inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <ChevronLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" strokeWidth={1.75} />
              <span>返回文章</span>
            </Link>
          </div>
          <header className="space-y-3 border-b border-border pb-5 sm:pb-6">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-muted-foreground">
              <Link
                href={`/topics/${entry.domain}`}
                prefetch={false}
                className="font-medium text-foreground/80 hover:text-primary"
              >
                {domain.label}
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

            <h1 className="font-serif text-[24px] font-semibold leading-[1.3] tracking-[-0.02em] text-foreground sm:text-[34px] sm:leading-[1.2]">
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
            originalAuthor={entry.sourceMeta?.author}
            originalOnly={originalOnly}
            allowMarkdownDownload={!isMarkdownExportDisabled(entry)}
          />

          {relatedArticles.length > 0 && (
            <section className="lib-print-hidden mt-16 space-y-2 border-t border-border pt-10">
              <div className="flex items-baseline justify-between pb-2">
                <h2 className="lib-section-title">
                  延伸阅读 · {domain.label}
                </h2>
                <Link
                  href={`/topics/${entry.domain}`}
                  prefetch={false}
                  className="group inline-flex items-center gap-0.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
                >
                  <span>全部</span>
                  <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} />
                </Link>
              </div>
              <div className="divide-y divide-border/80">
                {relatedArticles.map((item) => (
                  <ArticleCard key={item.id} article={item} />
                ))}
              </div>
            </section>
          )}
        </article>

        <div className="lib-article-rail hidden h-full lg:block">
          <div className="sticky top-[85px] max-h-[calc(100vh-6.75rem)] pr-2 will-change-transform [backface-visibility:hidden] [transform:translate3d(0,0,0)]">
            <ReaderSidebarPanel toc={toc} hasBilingual={hasBilingual} />
          </div>
        </div>
      </div>
      </div>
      <ReaderFocusFloatingBar hasBilingual={hasBilingual} />
      <MobileReaderDock toc={toc} hasBilingual={hasBilingual} className="lg:hidden" />
      <PinnedReferenceOverlays sidebarBreakpoint="lg" />
      <AnnotationLayer />
      </PinnedBlocksProvider>
    </AnnotationProvider>
  )
}
