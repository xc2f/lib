import { ChevronRight } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { ArticleCard } from '@/components/cards/ArticleCard'
import { EmptyState } from '@/components/cards/EmptyState'
import { SeriesCard } from '@/components/cards/SeriesCard'
import {
  getAllSeries,
  getArticles,
  getGlossaryTerms,
  getSeriesChapterCounts,
} from '@/lib/cms'
import { DOMAIN_LIST, getDomainMeta, isValidDomain } from '@/lib/domains'
import { stripInlineMarkdown } from '@/lib/markdown'
import { cn } from '@/lib/utils'

export const revalidate = 300

interface TopicDomainPageProps {
  params: Promise<{ domain: string }>
}

export async function generateStaticParams() {
  return DOMAIN_LIST.map((d) => ({ domain: d.value }))
}

export async function generateMetadata({
  params,
}: TopicDomainPageProps): Promise<Metadata> {
  const { domain } = await params
  if (!isValidDomain(domain)) return { title: '学科未找到' }
  const meta = getDomainMeta(domain)
  return {
    title: `${meta.label} (${meta.enLabel})`,
    description: meta.description,
    alternates: {
      types: {
        'application/rss+xml': [
          {
            url: `/topics/${meta.value}/rss.xml`,
            title: `Lib 文库 · ${meta.label} RSS`,
          },
        ],
      },
    },
  }
}

export default async function TopicDomainPage({ params }: TopicDomainPageProps) {
  const { domain: rawDomain } = await params
  if (!isValidDomain(rawDomain)) {
    notFound()
  }

  const domain = getDomainMeta(rawDomain)

  const [seriesList, articles, glossary, chapterCounts] = await Promise.all([
    getAllSeries({ domain: rawDomain, limit: 50 }),
    getArticles({ domain: rawDomain, limit: 50 }),
    getGlossaryTerms({ domain: rawDomain, limit: 16 }),
    getSeriesChapterCounts(),
  ])

  return (
    <div className="lib-container space-y-12 py-12">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-5 border-b border-border text-[13.5px]">
          {DOMAIN_LIST.map((d) => (
            <Link
              key={d.value}
              href={`/topics/${d.value}`}
              className={cn(
                '-mb-px border-b-[1.5px] pb-3 transition-colors',
                d.value === rawDomain
                  ? 'border-foreground font-medium text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {d.shortLabel}
            </Link>
          ))}
        </div>

        <div className="space-y-1.5">
          <div className="lib-eyebrow">{domain.enLabel}</div>
          <h1 className="lib-page-title">{domain.label}</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {domain.description}
          </p>
        </div>
      </div>

      {/* Series */}
      <section className="space-y-5">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-semibold tracking-[-0.015em] text-foreground">
            专题 <span className="text-sm font-normal text-muted-foreground">({seriesList.length})</span>
          </h2>
          <Link
            href={`/series?domain=${rawDomain}`}
            className="group inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>筛选查看</span>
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
            title={`${domain.label}暂无专题`}
            description="在后台创建属于该学科的专题后将自动展示在此处。"
          />
        )}
      </section>

      {/* Deep articles */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between border-b border-border/80 pb-3">
          <h2 className="text-lg font-semibold tracking-[-0.015em] text-foreground">
            文章 <span className="text-sm font-normal text-muted-foreground">({articles.length})</span>
          </h2>
          <Link
            href={`/articles?domain=${rawDomain}`}
            className="group inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>筛选查看</span>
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
            title={`${domain.label}暂无文章`}
            description="在后台发布属于该学科的文章后将自动展示在此处。"
          />
        )}
      </section>

      {/* Domain glossary preview */}
      {glossary.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between border-b border-border/80 pb-3">
            <h2 className="text-lg font-semibold tracking-[-0.015em] text-foreground">
              术语
            </h2>
            <Link
              href={`/glossary?domain=${rawDomain}`}
              prefetch={false}
              className="group inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <span>全部术语</span>
              <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} />
            </Link>
          </div>

          <div>
            <div className="hidden grid-cols-[minmax(180px,230px)_minmax(140px,190px)_minmax(0,1fr)] gap-6 border-b border-border/60 py-2 text-xs font-medium text-muted-foreground/75 md:grid">
              <span>英文术语</span>
              <span>中文译名</span>
              <span>释义</span>
            </div>

            <div className="divide-y divide-border/55">
              {glossary.map((term) => {
                const enTerm = stripInlineMarkdown(term.enTerm)
                const zhTerm = stripInlineMarkdown(term.zhTerm)
                const definition = term.shortDefinition?.trim()

                return (
                  <Link
                    key={term.id}
                    href={`/glossary?domain=${rawDomain}&q=${encodeURIComponent(enTerm)}`}
                    prefetch={false}
                    className="group -mx-3 grid grid-cols-1 gap-1.5 rounded-lg px-3 py-3.5 transition-colors hover:bg-muted/45 md:grid-cols-[minmax(180px,230px)_minmax(140px,190px)_minmax(0,1fr)] md:items-baseline md:gap-6"
                  >
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 md:block">
                      <div className="inline-flex flex-wrap items-baseline gap-1.5">
                        <span className="font-mono text-[14px] font-medium tracking-[-0.01em] text-foreground transition-colors group-hover:text-primary">
                          {enTerm}
                        </span>
                        {term.keepOriginal && (
                          <span className="rounded bg-muted/80 px-1.5 py-0.5 text-[10px] leading-none text-muted-foreground">
                            保留英文
                          </span>
                        )}
                      </div>
                      <span className="text-[13.5px] font-medium text-foreground/85 md:hidden">
                        {zhTerm}
                      </span>
                    </div>

                    <div className="hidden text-[14px] font-medium text-foreground/90 md:block">
                      {zhTerm}
                    </div>

                    <p className="line-clamp-2 text-[13px] leading-[1.65] text-muted-foreground">
                      {definition || '—'}
                    </p>
                  </Link>
                )
              })}
            </div>

            {glossary.length >= 16 && (
              <div className="mt-2 border-t border-border/55 pt-4 text-center">
                <Link
                  href={`/glossary?domain=${rawDomain}`}
                  prefetch={false}
                  className="group inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  <span>查看全部{domain.label}术语</span>
                  <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} />
                </Link>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
