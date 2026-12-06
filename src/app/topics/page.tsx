import type { Metadata } from 'next'
import Link from 'next/link'

import { DomainIcon } from '@/components/ui/domain-icon'
import { getAllSeries, getArticles, getGlossaryTerms } from '@/lib/cms'
import { DOMAIN_LIST } from '@/lib/domains'

export const revalidate = 300

export const metadata: Metadata = {
  title: '学科',
  description: '按一级学科横向聚合专题、文章与双语术语。',
}

export default async function TopicsIndexPage() {
  const [seriesList, articles, glossary] = await Promise.all([
    getAllSeries({ limit: 200 }),
    getArticles({ limit: 200 }),
    getGlossaryTerms({ limit: 500 }),
  ])

  return (
    <div className="lib-container space-y-8 py-12">
      <div className="space-y-1.5">
        <div className="lib-eyebrow">TOPICS</div>
        <h1 className="lib-page-title">学科</h1>
        <p className="text-sm text-muted-foreground">
          按学科查看对应的专题、文章和术语。
        </p>
      </div>

      <div className="divide-y divide-border/70 border-t border-border/80">
        {DOMAIN_LIST.map((domain) => {
          const sCount = seriesList.filter((s) => s.domain === domain.value).length
          const aCount = articles.filter((a) => a.domain === domain.value).length
          const gCount = glossary.filter((g) => g.domain === domain.value).length

          return (
            <Link
              key={domain.value}
              href={`/topics/${domain.value}`}
              className="group -mx-3 grid grid-cols-1 gap-3 rounded-lg px-3 py-6 transition-colors hover:bg-muted/45 md:grid-cols-[44px_minmax(0,1fr)_220px] md:items-center md:gap-6"
            >
              <span className="hidden h-9 w-9 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground transition-colors group-hover:bg-muted group-hover:text-foreground md:flex">
                <DomainIcon domain={domain.value} className="h-4 w-4" />
              </span>

              <div className="space-y-1">
                <div className="flex items-baseline gap-2.5">
                  <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-foreground transition-colors group-hover:text-primary">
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

              <div className="flex shrink-0 items-center gap-2.5 text-xs tabular-nums text-muted-foreground md:grid md:grid-cols-[56px_auto_56px_auto_64px] md:items-center md:gap-2 md:text-right">
                <span>{sCount} 专题</span>
                <span className="text-center text-border">·</span>
                <span>{aCount} 文章</span>
                <span className="text-center text-border">·</span>
                <span>{gCount} 术语</span>
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
