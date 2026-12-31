import Link from 'next/link'

import { DifficultyIndicator } from '@/components/ui/difficulty-indicator'
import { getDomainMeta } from '@/lib/domains'
import { stripInlineMarkdown } from '@/lib/markdown'
import { cn, formatDate, isOriginalOnlyEntry } from '@/lib/utils'
import type { LibEntry } from '@/types/cms'

interface ArticleCardProps {
  article: LibEntry
  activeTag?: string
  getTagHref?: (tag: string) => string
}

export function ArticleCard({
  article,
  activeTag,
  getTagHref,
}: ArticleCardProps) {
  const domain = getDomainMeta(article.domain)
  const originalOnly = isOriginalOnlyEntry(article)
  const summaryText = article.aiSummary?.tldr
    ? stripInlineMarkdown(article.aiSummary.tldr)
    : null
  const tags = (article.tags ?? [])
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 5)

  return (
    <article>
      <div className="group relative -mx-3 grid grid-cols-1 gap-2 rounded-xl px-3 py-5 transition-colors hover:bg-card/85 md:grid-cols-[minmax(0,1fr)_184px] md:items-baseline md:gap-8 [&:has([data-tag-link]:hover)_h3]:text-foreground">
        <div className="min-w-0 space-y-1.5">
          <h3 className="font-serif text-[18px] font-semibold leading-snug tracking-[-0.015em] text-foreground transition-colors group-hover:text-primary">
            <Link
              href={`/articles/${article.slug}`}
              prefetch={false}
              className="rounded-sm after:absolute after:inset-0 after:z-0 after:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              {article.title}
            </Link>
            {originalOnly && (
              <span className="ml-2 inline-flex translate-y-[-1px] items-center rounded-[5px] bg-muted/85 px-1.5 py-[3px] align-middle font-sans text-[10.5px] font-medium leading-none tracking-normal text-muted-foreground ring-1 ring-inset ring-border/90 dark:bg-muted/70">
                原文
              </span>
            )}
          </h3>

          {article.sourceMeta?.originalTitle && (
            <p className="truncate text-xs text-muted-foreground/90">
              <span className="italic">{article.sourceMeta.originalTitle}</span>
              {article.sourceMeta.author ? ` — ${article.sourceMeta.author}` : ''}
            </p>
          )}

          {summaryText && (
            <p className="line-clamp-2 pt-0.5 text-[13.5px] leading-relaxed text-muted-foreground">
              {summaryText}
            </p>
          )}

          {tags.length > 0 && (
            <div className="flex flex-wrap gap-x-2.5 gap-y-1 pt-1 text-[11.5px]">
              {tags.map((tag) => {
                const active = Boolean(activeTag && tag === activeTag)
                const href = getTagHref
                  ? getTagHref(tag)
                  : `/articles?tag=${encodeURIComponent(tag)}`
                return (
                  <Link
                    key={tag}
                    href={href}
                    prefetch={false}
                    data-tag-link=""
                    className={cn(
                      'relative z-10 transition-colors',
                      active
                        ? 'font-medium text-primary'
                        : 'text-muted-foreground/75 hover:text-primary',
                    )}
                  >
                    #{tag}
                  </Link>
                )
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-muted-foreground md:flex-col md:items-end md:gap-1 md:text-right">
          <div className="flex items-center gap-2 text-foreground/80">
            <span className="font-medium">{domain.shortLabel}</span>
            {article.difficulty && (
              <>
                <span aria-hidden="true" className="text-muted-foreground/45">·</span>
                <DifficultyIndicator level={article.difficulty} />
              </>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
            {article.readingTime ? <span>{article.readingTime} 分钟</span> : null}
            {article.readingTime && article.publishedAt && (
              <span aria-hidden="true" className="text-muted-foreground/45">·</span>
            )}
            {article.publishedAt && <span>{formatDate(article.publishedAt)}</span>}
          </div>
        </div>
      </div>
    </article>
  )
}
