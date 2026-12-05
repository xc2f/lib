import { ExternalLink } from 'lucide-react'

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
      className="my-5 rounded-lg bg-muted/35 px-4 py-3 text-xs leading-relaxed text-muted-foreground"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        {sourceMeta.originalTitle ? (
          <div className="text-[13.5px] font-medium text-foreground/90">
            {sourceMeta.sourceUrl ? (
              <a
                href={sourceMeta.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 transition-colors hover:text-primary hover:underline underline-offset-4"
              >
                <span>{sourceMeta.originalTitle}</span>
                <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground" />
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
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              <span>查看英文原文</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )
        )}
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/70">
          SOURCE
        </span>
      </div>

      {details.length > 0 && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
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
