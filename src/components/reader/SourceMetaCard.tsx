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

  if (!sourceMeta.originalTitle && !sourceMeta.sourceUrl && details.length === 0) {
    return null
  }

  return (
    <section
      aria-label="原著溯源"
      className="border-b border-border/60 py-3.5 text-xs leading-relaxed text-muted-foreground"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        {sourceMeta.originalTitle ? (
          <div className="text-[13px] font-medium text-foreground/85">
            {sourceMeta.sourceUrl ? (
              <a
                href={sourceMeta.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex items-baseline gap-1 transition-colors hover:text-primary"
              >
                <span className="underline decoration-border underline-offset-4 transition-colors group-hover:decoration-primary/50">
                  {sourceMeta.originalTitle}
                </span>
                <ArrowUpRight
                  className="h-3 w-3 shrink-0 translate-y-[1px] text-muted-foreground transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary"
                  strokeWidth={1.75}
                />
              </a>
            ) : (
              sourceMeta.originalTitle
            )}
          </div>
        ) : (
          sourceMeta.sourceUrl && (
            <a
              href={sourceMeta.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-1 font-medium text-primary hover:underline underline-offset-4"
            >
              <span>查看英文原文</span>
              <ArrowUpRight className="h-3 w-3" strokeWidth={1.75} />
            </a>
          )
        )}

        <span className="lib-meta-tag shrink-0">Source</span>
      </div>

      {details.length > 0 && (
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] tabular-nums text-muted-foreground/85">
          {details.map((item, idx) => (
            <span key={`${item}-${idx}`} className="inline-flex items-center gap-2">
              {idx > 0 && <span className="text-border">·</span>}
              <span>{item}</span>
            </span>
          ))}
        </div>
      )}
    </section>
  )
}
