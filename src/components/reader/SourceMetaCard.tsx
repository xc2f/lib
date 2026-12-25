import { ArrowUpRight } from 'lucide-react'

import { formatDate } from '@/lib/utils'
import type { SourceMeta } from '@/types/cms'

interface SourceMetaCardProps {
  sourceMeta?: SourceMeta | null
}

export function SourceMetaCard({ sourceMeta }: SourceMetaCardProps) {
  if (!sourceMeta) return null

  const details: string[] = []
  if (sourceMeta.author) details.push(sourceMeta.author)
  if (sourceMeta.publishedDate) details.push(formatDate(sourceMeta.publishedDate))
  if (sourceMeta.techVersion) details.push(sourceMeta.techVersion)
  if (sourceMeta.license) details.push(sourceMeta.license)

  const primaryUrl = sourceMeta.canonicalUrl?.trim() || sourceMeta.sourceUrl?.trim() || null

  if (!sourceMeta.originalTitle && !primaryUrl && details.length === 0) {
    return null
  }

  return (
    <section
      aria-label="原著溯源"
      className="pt-3 text-xs leading-relaxed text-muted-foreground"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {sourceMeta.originalTitle ? (
          <>
            <span className="text-xs text-muted-foreground/80">原文</span>
            <span aria-hidden="true" className="text-muted-foreground/45">·</span>
            {primaryUrl ? (
              <a
                href={primaryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex min-w-0 items-baseline gap-1 text-[13px] font-medium text-foreground/80 transition-colors hover:text-primary"
              >
                <span className="underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-primary/50">
                  {sourceMeta.originalTitle}
                </span>
                <ArrowUpRight
                  aria-hidden="true"
                  className="h-3 w-3 shrink-0 translate-y-[1px] text-muted-foreground transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary"
                  strokeWidth={1.75}
                />
              </a>
            ) : (
              <span className="text-[13px] font-medium text-foreground/80">
                {sourceMeta.originalTitle}
              </span>
            )}
          </>
        ) : (
          primaryUrl && (
            <a
              href={primaryUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-1 text-[13px] font-medium text-foreground/80 transition-colors hover:text-primary hover:underline underline-offset-4"
            >
              <span>查看原文</span>
              <ArrowUpRight aria-hidden="true" className="h-3 w-3 text-muted-foreground group-hover:text-primary" strokeWidth={1.75} />
            </a>
          )
        )}
      </div>

      {details.length > 0 && (
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums text-muted-foreground/80">
          {details.map((item, idx) => (
            <span key={`${item}-${idx}`} className="inline-flex items-center gap-2">
              {idx > 0 && <span aria-hidden="true" className="text-muted-foreground/45">·</span>}
              <span>{item}</span>
            </span>
          ))}
        </div>
      )}
    </section>
  )
}
