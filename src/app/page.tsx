import { ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { Suspense } from 'react'

import { ArticleCard } from '@/components/cards/ArticleCard'
import { EmptyState } from '@/components/cards/EmptyState'
import { SeriesCard } from '@/components/cards/SeriesCard'
import { ContinueReadingStrip } from '@/components/home/ContinueReadingStrip'
import { DomainIcon } from '@/components/ui/domain-icon'
import {
  getAllSeries,
  getArticles,
  getGlossaryTerms,
  getSeriesChapterCounts,
} from '@/lib/cms'
import { DOMAIN_LIST, getDomainMeta } from '@/lib/domains'
import { stripInlineMarkdown } from '@/lib/markdown'

export const revalidate = 300

async function SeriesSection() {
  const [seriesList, chapterCounts] = await Promise.all([
    getAllSeries({ limit: 6 }),
    getSeriesChapterCounts(),
  ])

  if (seriesList.length === 0) {
    return (
      <EmptyState
        title="暂无专题"
        description="发布新的专题后，会显示在这里。"
      />
    )
  }

  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {seriesList.map((series) => (
        <SeriesCard
          key={series.id}
          series={series}
          chapterCount={chapterCounts.get(String(series.id))}
        />
      ))}
    </div>
  )
}

function SeriesSkeleton() {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 animate-pulse">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div
          key={idx}
          className="space-y-3 rounded-xl border border-border/60 bg-card/50 p-5"
        >
          <div className="h-3 w-16 rounded bg-muted/65" />
          <div className="h-5 w-4/5 rounded bg-muted/75" />
          <div className="space-y-2 pt-1">
            <div className="h-3.5 w-full rounded bg-muted/50" />
            <div className="h-3.5 w-2/3 rounded bg-muted/50" />
          </div>
        </div>
      ))}
    </div>
  )
}

async function ArticlesSection() {
  const articles = await getArticles({ limit: 6 })

  if (articles.length === 0) {
    return (
      <EmptyState
        title="暂无文章"
        description="发布新的文章后，会显示在这里。"
      />
    )
  }

  return (
    <div className="divide-y divide-border/80">
      {articles.map((article) => (
        <ArticleCard key={article.id} article={article} />
      ))}
    </div>
  )
}

function ArticlesSkeleton() {
  return (
    <div className="divide-y divide-border/80 animate-pulse">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx} className="space-y-2.5 py-5">
          <div className="h-3 w-20 rounded bg-muted/60" />
          <div className="h-5 w-3/4 rounded bg-muted/75" />
          <div className="h-3.5 w-full max-w-xl rounded bg-muted/50" />
        </div>
      ))}
    </div>
  )
}

async function GlossarySection() {
  const targetCount = 12
  const perDomain = await Promise.all(
    DOMAIN_LIST.map((domain) =>
      getGlossaryTerms({
        domain: domain.value,
        limit: targetCount,
        sort: '-createdAt',
      }),
    ),
  )

  const glossaryTerms: (typeof perDomain)[number] = []
  for (let round = 0; round < targetCount && glossaryTerms.length < targetCount; round++) {
    for (const bucket of perDomain) {
      const term = bucket[round]
      if (term) {
        glossaryTerms.push(term)
        if (glossaryTerms.length >= targetCount) break
      }
    }
  }

  if (glossaryTerms.length === 0) {
    return null
  }

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between border-b border-border pb-3.5">
        <div className="space-y-0.5">
          <div className="lib-eyebrow">GLOSSARY</div>
          <h2 className="lib-section-title">
            术语
          </h2>
        </div>
        <Link
          href="/glossary"
          prefetch={false}
          className="group inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <span>全部术语</span>
          <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {glossaryTerms.map((term, idx) => {
          const enTerm = stripInlineMarkdown(term.enTerm)
          const zhTerm = stripInlineMarkdown(term.zhTerm)
          const domain = getDomainMeta(term.domain)
          const definition = term.shortDefinition?.trim()
          const total = glossaryTerms.length
          const isLastMobile = idx === total - 1
          const isLastSmRow = idx >= total - (total % 2 || 2)
          const isLastLgRow = idx >= total - (total % 3 || 3)

          return (
            <div
              key={term.id}
              className={[
                'border-b border-border/75 py-1',
                isLastMobile ? 'max-sm:border-b-0' : '',
                isLastSmRow ? 'sm:max-lg:border-b-0' : '',
                isLastLgRow ? 'lg:border-b-0' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <Link
                href={`/glossary?domain=${term.domain}&q=${encodeURIComponent(enTerm)}`}
                prefetch={false}
                className="group -mx-2.5 block rounded-xl px-2.5 py-2.5 transition-colors hover:bg-card/85"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate font-mono text-[14px] font-semibold tracking-[-0.01em] text-foreground transition-colors group-hover:text-primary">
                    {enTerm}
                  </span>
                  <span className="shrink-0 text-[11px] text-muted-foreground/75">
                    {domain.shortLabel}
                  </span>
                </div>

                <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5">
                  <span className="text-[13px] font-medium text-foreground/85">
                    {zhTerm}
                  </span>
                  {term.keepOriginal && (
                    <span className="rounded-[5px] bg-muted/85 px-1.5 py-0.5 text-[10px] leading-none text-muted-foreground ring-1 ring-inset ring-border/80">
                      保留原文
                    </span>
                  )}
                </div>

                {definition && (
                  <p className="mt-1 line-clamp-1 text-xs leading-relaxed text-muted-foreground/85">
                    {definition}
                  </p>
                )}
              </Link>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export default function HomePage() {
  return (
    <div className="lib-container space-y-12 pb-4 pt-10 sm:pb-6 sm:pt-12">
      {/* Editorial Intro */}
      <section className="space-y-5 border-b border-border pb-8">
        <div className="space-y-2.5">
          <div className="lib-eyebrow">LIBRARY</div>
          <h1 className="font-serif text-[32px] font-semibold tracking-[-0.025em] text-foreground sm:text-[40px] sm:leading-[1.12]">
            Lib <span className="lib-brand-cjk">文库</span>
          </h1>
          <p className="max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
            收录计算机、人工智能、图形学、数学与物理方向的双语教程与文章，方便对照原文慢读。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 text-[13.5px]">
          {DOMAIN_LIST.map((domain) => (
            <Link
              key={domain.value}
              href={`/topics/${domain.value}`}
              prefetch={false}
              className="group inline-flex items-center gap-2 text-muted-foreground transition-colors hover:text-foreground"
            >
              <DomainIcon
                domain={domain.value}
                className="h-3.5 w-3.5 text-muted-foreground/70 transition-colors group-hover:text-primary"
              />
              <span className="font-medium text-foreground/85 group-hover:text-primary">
                {domain.label}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Continue Reading */}
      <ContinueReadingStrip />

      {/* Latest Deep Articles */}
      <section className="space-y-4">
        <div className="flex items-end justify-between border-b border-border pb-3.5">
          <div className="space-y-0.5">
            <div className="lib-eyebrow">ARTICLES</div>
            <h2 className="lib-section-title">
              最新文章
            </h2>
          </div>
          <Link
            href="/articles"
            prefetch={false}
            className="group inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>全部文章</span>
            <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} />
          </Link>
        </div>

        <Suspense fallback={<ArticlesSkeleton />}>
          <ArticlesSection />
        </Suspense>
      </section>

      {/* Series */}
      <section className="space-y-5">
        <div className="flex items-end justify-between">
          <div className="space-y-0.5">
            <div className="lib-eyebrow">SERIES</div>
            <h2 className="lib-section-title">
              专题
            </h2>
          </div>
          <Link
            href="/series"
            prefetch={false}
            className="group inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>全部专题</span>
            <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} />
          </Link>
        </div>

        <Suspense fallback={<SeriesSkeleton />}>
          <SeriesSection />
        </Suspense>
      </section>

      {/* Glossary quick index */}
      <Suspense fallback={null}>
        <GlossarySection />
      </Suspense>
    </div>
  )
}
