import Link from 'next/link'

import { DifficultyIndicator } from '@/components/ui/difficulty-indicator'
import { getDomainMeta } from '@/lib/domains'
import { formatDate } from '@/lib/utils'
import type { LibEntry } from '@/types/cms'

interface ArticleCardProps {
  article: LibEntry
}

export function ArticleCard({ article }: ArticleCardProps) {
  const domain = getDomainMeta(article.domain)

  return (
    <article>
      <Link
        href={`/articles/${article.slug}`}
        prefetch={false}
        className="group -mx-3 grid grid-cols-1 gap-2 rounded-lg px-3 py-5 transition-colors hover:bg-muted/45 md:grid-cols-[minmax(0,1fr)_180px] md:items-baseline md:gap-8"
      >
        <div className="min-w-0 space-y-1.5">
          <h3 className="text-[16.5px] font-semibold leading-snug tracking-[-0.015em] text-foreground transition-colors group-hover:text-primary">
            {article.title}
          </h3>

          {article.sourceMeta?.originalTitle && (
            <p className="truncate text-xs text-muted-foreground/90">
              {article.sourceMeta.originalTitle}
              {article.sourceMeta.author ? ` — ${article.sourceMeta.author}` : ''}
            </p>
          )}

          {article.aiSummary?.tldr && (
            <p className="line-clamp-2 pt-0.5 text-[13.5px] leading-relaxed text-muted-foreground">
              {article.aiSummary.tldr}
            </p>
          )}

          {article.tags && article.tags.length > 0 && (
            <div className="flex flex-wrap gap-x-2.5 gap-y-1 pt-1 text-[11.5px] text-muted-foreground/75">
              {article.tags.slice(0, 5).map((tag) => (
                <span key={tag}>#{tag}</span>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-muted-foreground md:flex-col md:items-end md:gap-1 md:text-right">
          <div className="flex items-center gap-2 text-foreground/80">
            <span className="font-medium">{domain.shortLabel}</span>
            {article.difficulty && (
              <>
                <span className="text-border">·</span>
                <DifficultyIndicator level={article.difficulty} />
              </>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
            {article.readingTime ? <span>{article.readingTime} min</span> : null}
            {article.readingTime && article.publishedAt && (
              <span className="text-border">·</span>
            )}
            {article.publishedAt && <span>{formatDate(article.publishedAt)}</span>}
          </div>
        </div>
      </Link>
    </article>
  )
}
