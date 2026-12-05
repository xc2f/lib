import { ChevronRight } from 'lucide-react'
import Link from 'next/link'

import { ArticleCard } from '@/components/cards/ArticleCard'
import { EmptyState } from '@/components/cards/EmptyState'
import { SeriesCard } from '@/components/cards/SeriesCard'
import { DomainIcon } from '@/components/ui/domain-icon'
import {
  getAllSeries,
  getArticles,
  getGlossaryTerms,
  getSeriesChapterCounts,
} from '@/lib/cms'
import { DOMAIN_LIST } from '@/lib/domains'

export const revalidate = 300

export default async function HomePage() {
  const [seriesList, articles, glossaryTerms, chapterCounts] = await Promise.all([
    getAllSeries({ limit: 6 }),
    getArticles({ limit: 8 }),
    getGlossaryTerms({ limit: 12 }),
    getSeriesChapterCounts(),
  ])

  return (
    <div className="lib-container space-y-16 py-12 sm:py-14">
      {/* Editorial Intro */}
      <section className="space-y-6 border-b border-border/80 pb-10">
        <div className="space-y-2.5">
          <div className="lib-eyebrow">LIBRARY</div>
          <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-foreground sm:text-[36px] sm:leading-[1.15]">
            Lib 文库
          </h1>
          <p className="max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
            收录计算机、AI、图形学与数理方向的中英双语教程与长文，方便对照原文慢读。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 text-[13.5px]">
          {DOMAIN_LIST.map((domain) => (
            <Link
              key={domain.value}
              href={`/topics/${domain.value}`}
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

      {/* Series */}
      <section className="space-y-5">
        <div className="flex items-baseline justify-between">
          <div className="space-y-0.5">
            <div className="lib-eyebrow">SERIES</div>
            <h2 className="text-lg font-semibold tracking-[-0.015em] text-foreground">
              专题系列
            </h2>
          </div>
          <Link
            href="/series"
            className="group inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>全部系列</span>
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
            title="暂无专题系列"
            description="发布新的专题系列后，会显示在这里。"
          />
        )}
      </section>

      {/* Latest Deep Articles */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between border-b border-border/80 pb-3.5">
          <div className="space-y-0.5">
            <div className="lib-eyebrow">ARTICLES</div>
            <h2 className="text-lg font-semibold tracking-[-0.015em] text-foreground">
              最新长文
            </h2>
          </div>
          <Link
            href="/articles"
            className="group inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>全部长文</span>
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
            description="发布新的长文后，会显示在这里。"
          />
        )}
      </section>

      {/* Glossary quick strip */}
      {glossaryTerms.length > 0 && (
        <section className="space-y-4 border-t border-border/80 pt-10">
          <div className="flex items-baseline justify-between">
            <div className="space-y-0.5">
              <div className="lib-eyebrow">GLOSSARY</div>
              <h2 className="text-base font-semibold tracking-[-0.015em] text-foreground">
                常用术语
              </h2>
            </div>
            <Link
              href="/glossary"
              className="group inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <span>全部术语</span>
              <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} />
            </Link>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2.5 text-[13px]">
            {glossaryTerms.map((term) => (
              <Link
                key={term.id}
                href={`/glossary?domain=${term.domain}&q=${encodeURIComponent(term.enTerm)}`}
                className="group inline-flex items-baseline gap-1.5 text-muted-foreground transition-colors hover:text-foreground"
              >
                <span className="font-mono font-medium text-foreground group-hover:text-primary">
                  {term.enTerm}
                </span>
                <span className="text-border">/</span>
                <span>{term.zhTerm}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
