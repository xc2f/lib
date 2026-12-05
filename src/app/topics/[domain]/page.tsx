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
            专题系列 <span className="text-sm font-normal text-muted-foreground">({seriesList.length})</span>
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
            title={`${domain.label}暂无专题系列`}
            description="在后台创建属于该学科的专题系列后将自动展示在此处。"
          />
        )}
      </section>

      {/* Deep articles */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between border-b border-border/80 pb-3">
          <h2 className="text-lg font-semibold tracking-[-0.015em] text-foreground">
            深度长文 <span className="text-sm font-normal text-muted-foreground">({articles.length})</span>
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
            title={`${domain.label}暂无深度长文`}
            description="在后台发布属于该学科的深度长文后将自动展示在此处。"
          />
        )}
      </section>

      {/* Domain glossary preview */}
      {glossary.length > 0 && (
        <section className="space-y-4 border-t border-border/80 pt-10">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-semibold tracking-[-0.015em] text-foreground">
              {domain.label}术语表
            </h2>
            <Link
              href={`/glossary?domain=${rawDomain}`}
              className="group inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <span>全部术语</span>
              <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} />
            </Link>
          </div>

          <div className="divide-y divide-border/55">
            {glossary.map((term) => (
              <div
                key={term.id}
                className="flex flex-col justify-between gap-1 py-3 text-sm sm:flex-row sm:items-baseline"
              >
                <div className="flex items-baseline gap-3">
                  <span className="font-mono font-medium text-foreground">
                    {term.enTerm}
                  </span>
                  <span className="text-foreground/85">{term.zhTerm}</span>
                </div>
                {term.shortDefinition && (
                  <p className="line-clamp-1 text-xs text-muted-foreground sm:max-w-md sm:text-right">
                    {term.shortDefinition}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
