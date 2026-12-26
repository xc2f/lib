import { ChevronRight } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'

import { DomainIcon } from '@/components/ui/domain-icon'
import {
  getArticleFacets,
  getGlossaryDomainCounts,
  getSeriesFacets,
} from '@/lib/cms'
import { DOMAIN_LIST } from '@/lib/domains'

export const revalidate = 300

export const metadata: Metadata = {
  title: '学科',
  description: '按学科浏览对应的专题、文章与双语术语。',
}

export default async function TopicsIndexPage() {
  const [seriesList, articles, glossaryCounts] = await Promise.all([
    getSeriesFacets(200),
    getArticleFacets(200),
    getGlossaryDomainCounts(500),
  ])

  const seriesCounts: Record<string, number> = {}
  for (const s of seriesList) {
    seriesCounts[s.domain] = (seriesCounts[s.domain] ?? 0) + 1
  }
  const articleCounts: Record<string, number> = {}
  for (const a of articles) {
    articleCounts[a.domain] = (articleCounts[a.domain] ?? 0) + 1
  }

  return (
    <div className="lib-container space-y-8 pb-4 pt-10 sm:pb-6 sm:pt-12">
      <div className="space-y-1.5">
        <div className="lib-eyebrow">TOPICS</div>
        <h1 className="lib-page-title">学科</h1>
        <p className="text-sm text-muted-foreground">
          按学科查看对应的专题、文章和术语。
        </p>
      </div>

      <div className="divide-y divide-border/80 border-t border-border">
        {DOMAIN_LIST.map((domain) => {
          const sCount = seriesCounts[domain.value] ?? 0
          const aCount = articleCounts[domain.value] ?? 0
          const gCount = glossaryCounts[domain.value] ?? 0

          return (
            <div key={domain.value}>
              <Link
                href={`/topics/${domain.value}`}
                className="group -mx-3 grid grid-cols-1 gap-3 rounded-xl px-3 py-6 transition-colors hover:bg-card/85 md:grid-cols-[44px_minmax(0,1fr)_auto] md:items-center md:gap-6"
              >
                <span className="lib-surface hidden h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors group-hover:border-foreground/15 group-hover:text-primary md:flex">
                  <DomainIcon domain={domain.value} className="h-4 w-4" />
                </span>

                <div className="space-y-1">
                  <div className="flex items-baseline gap-2.5">
                    <h2 className="font-serif text-[19px] font-semibold tracking-[-0.015em] text-foreground transition-colors group-hover:text-primary">
                      {domain.label}
                    </h2>
                    <span className="font-mono text-xs text-muted-foreground/80">
                      {domain.enLabel}
                    </span>
                  </div>
                  <p className="max-w-2xl text-[13.5px] leading-relaxed text-muted-foreground">
                    {domain.description}
                  </p>
                </div>

                <div className="flex shrink-0 items-center justify-between gap-4 text-xs tabular-nums text-muted-foreground md:justify-end">
                  <div className="flex items-center gap-2.5 md:grid md:grid-cols-[56px_auto_56px_auto_64px] md:items-center md:gap-2 md:text-right">
                    <span>{sCount} 专题</span>
                    <span aria-hidden="true" className="text-center text-muted-foreground/45">·</span>
                    <span>{aCount} 文章</span>
                    <span aria-hidden="true" className="text-center text-muted-foreground/45">·</span>
                    <span>{gCount} 术语</span>
                  </div>
                  <ChevronRight
                    aria-hidden="true"
                    className="hidden h-4 w-4 shrink-0 text-muted-foreground/50 transition-all group-hover:translate-x-0.5 group-hover:text-primary md:block"
                    strokeWidth={1.75}
                  />
                </div>
              </Link>
            </div>
          )
        })}
      </div>
    </div>
  )
}
