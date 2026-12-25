import { ChevronRight } from 'lucide-react'
import Link from 'next/link'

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

export default async function HomePage() {
  const [seriesList, articles, glossaryTerms, chapterCounts] = await Promise.all([
    getAllSeries({ limit: 6 }),
    getArticles({ limit: 8 }),
    getGlossaryTerms({ limit: 12 }),
    getSeriesChapterCounts(),
  ])

  return (
    <div className="lib-container space-y-12 py-10 sm:py-12">
      {/* Editorial Intro */}
      <section className="space-y-5 border-b border-border/80 pb-8">
        <div className="space-y-2.5">
          <div className="lib-eyebrow">LIBRARY</div>
          <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-foreground sm:text-[36px] sm:leading-[1.15]">
            Lib 文库
          </h1>
          <p className="max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
            收录计算机、AI、图形学与数理方向的中英双语教程与文章，方便对照原文慢读。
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

      {/* Series */}
      <section className="space-y-5">
        <div className="flex items-end justify-between">
          <div className="space-y-0.5">
            <div className="lib-eyebrow">SERIES</div>
            <h2 className="text-lg font-semibold leading-tight tracking-[-0.015em] text-foreground">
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

        {seriesList.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {seriesList.map((series) => (
              <SeriesCard
                key={series.id}
                series={series}
                chapterCount={chapterCounts.get(String(series.id))}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            title="暂无专题"
            description="发布新的专题后，会显示在这里。"
          />
        )}
      </section>

      {/* Latest Deep Articles */}
      <section className="space-y-4">
        <div className="flex items-end justify-between border-b border-border/80 pb-3.5">
          <div className="space-y-0.5">
            <div className="lib-eyebrow">ARTICLES</div>
            <h2 className="text-lg font-semibold leading-tight tracking-[-0.015em] text-foreground">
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

        {articles.length > 0 ? (
          <div className="divide-y divide-border/60">
            {articles.map((article) => (
              <ArticleCard key={article.id} article={article} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="暂无文章"
            description="发布新的文章后，会显示在这里。"
          />
        )}
      </section>

      {/* Glossary quick index */}
      {glossaryTerms.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-end justify-between border-b border-border/80 pb-3.5">
            <div className="space-y-0.5">
              <div className="lib-eyebrow">GLOSSARY</div>
              <h2 className="text-lg font-semibold leading-tight tracking-[-0.015em] text-foreground">
                常用术语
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
            {glossaryTerms.map((term) => {
              const enTerm = stripInlineMarkdown(term.enTerm)
              const zhTerm = stripInlineMarkdown(term.zhTerm)
              const domain = getDomainMeta(term.domain)
              const definition = term.shortDefinition?.trim()

              return (
                <div key={term.id} className="border-b border-border/55 py-1">
                  <Link
                    href={`/glossary?domain=${term.domain}&q=${encodeURIComponent(enTerm)}`}
                    prefetch={false}
                    className="group -mx-2.5 block rounded-lg px-2.5 py-2.5 transition-colors hover:bg-muted/45"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="truncate font-mono text-[14px] font-medium tracking-[-0.01em] text-foreground transition-colors group-hover:text-primary">
                        {enTerm}
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-foreground/70">
                        {domain.shortLabel}
                      </span>
                    </div>

                    <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5">
                      <span className="text-[13px] font-medium text-foreground/85">
                        {zhTerm}
                      </span>
                      {term.keepOriginal && (
                        <span className="rounded bg-muted/80 px-1.5 py-0.5 text-[10px] leading-none text-muted-foreground">
                          保留英文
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
      )}
    </div>
  )
}
