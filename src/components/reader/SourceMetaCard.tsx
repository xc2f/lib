import { ArrowUpRight } from 'lucide-react'

import { formatDate } from '@/lib/utils'
import type { SourceMeta } from '@/types/cms'

interface SourceMetaCardProps {
  sourceMeta?: SourceMeta | null
}

function extractHostLabel(rawUrl?: string | null): string | null {
  if (!rawUrl) return null
  try {
    const parsed = new URL(rawUrl)
    return parsed.hostname.replace(/^www\./i, '') || null
  } catch {
    return null
  }
}

function formatAuthors(rawAuthor?: string | null): { display: string; full: string } | null {
  if (!rawAuthor?.trim()) return null
  const parts = rawAuthor
    .split(/[,，、;；]+/)
    .map((item) => item.trim())
    .filter(Boolean)
  if (parts.length === 0) return null
  const full = parts.join(', ')
  if (parts.length <= 3) {
    return { display: full, full }
  }
  return {
    display: `${parts.slice(0, 3).join(', ')} 等 ${parts.length} 位作者`,
    full,
  }
}

export function SourceMetaCard({ sourceMeta }: SourceMetaCardProps) {
  if (!sourceMeta) return null

  const primaryUrl = sourceMeta.canonicalUrl?.trim() || sourceMeta.sourceUrl?.trim() || null
  const hostLabel = extractHostLabel(primaryUrl)
  const authorInfo = formatAuthors(sourceMeta.author)
  const formattedDate = sourceMeta.publishedDate ? formatDate(sourceMeta.publishedDate) : null
  const techVersion = sourceMeta.techVersion?.trim() || null
  const license = sourceMeta.license?.trim() || null

  const metaItems: {
    key: string
    text: string
    title?: string
    mono?: boolean
    mobileOnly?: boolean
  }[] = []

  if (authorInfo) {
    metaItems.push({
      key: 'author',
      text: authorInfo.display,
      title: authorInfo.display !== authorInfo.full ? authorInfo.full : undefined,
    })
  }
  if (formattedDate) {
    metaItems.push({ key: 'date', text: formattedDate })
  }
  if (techVersion) {
    metaItems.push({ key: 'version', text: techVersion, mono: true })
  }
  if (license) {
    metaItems.push({ key: 'license', text: license, mono: true })
  }
  if (hostLabel) {
    metaItems.push({ key: 'host', text: hostLabel, mono: true, mobileOnly: true })
  }

  if (!sourceMeta.originalTitle && !primaryUrl && metaItems.length === 0) {
    return null
  }

  const hasDesktopMeta = metaItems.some((item) => !item.mobileOnly)

  return (
    <section
      aria-label="原著溯源"
      className="mb-4 mt-3.5 space-y-1 text-xs leading-relaxed text-muted-foreground"
    >
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="shrink-0 text-[11.5px] text-muted-foreground/70">原文</span>

          {sourceMeta.originalTitle ? (
            primaryUrl ? (
              <a
                href={primaryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group min-w-0 text-[13px] font-medium leading-[1.55] tracking-[-0.008em] text-foreground/80 transition-colors hover:text-primary"
              >
                <span className="underline decoration-border underline-offset-[3px] transition-colors group-hover:decoration-primary/60">
                  {sourceMeta.originalTitle}
                </span>
                <ArrowUpRight
                  aria-hidden="true"
                  className="ml-1 inline-block h-3.5 w-3.5 shrink-0 align-[-2px] text-muted-foreground/65 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary"
                  strokeWidth={1.75}
                />
              </a>
            ) : (
              <span className="min-w-0 text-[13px] font-medium leading-[1.55] tracking-[-0.008em] text-foreground/80">
                {sourceMeta.originalTitle}
              </span>
            )
          ) : (
            primaryUrl && (
              <a
                href={primaryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex items-center gap-1 text-[13px] font-medium leading-[1.55] text-foreground/80 transition-colors hover:text-primary"
              >
                <span className="underline decoration-border underline-offset-[3px] transition-colors group-hover:decoration-primary/60">
                  查看原文
                </span>
                <ArrowUpRight
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0 text-muted-foreground/65 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary"
                  strokeWidth={1.75}
                />
              </a>
            )
          )}
        </div>

        {hostLabel && (
          <span className="hidden shrink-0 font-mono text-[11px] text-muted-foreground/60 sm:inline-block">
            {hostLabel}
          </span>
        )}
      </div>

      {metaItems.length > 0 && (
        <div
          className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] tabular-nums text-muted-foreground/75${hasDesktopMeta ? '' : ' sm:hidden'}`}
        >
          {metaItems.map((item, idx) => (
            <span
              key={item.key}
              className={
                item.mobileOnly
                  ? 'inline-flex items-center gap-2 sm:hidden'
                  : 'inline-flex items-center gap-2'
              }
            >
              {idx > 0 && (
                <span aria-hidden="true" className="text-muted-foreground/45">
                  ·
                </span>
              )}
              <span
                title={item.title}
                className={
                  item.mono ? 'font-mono text-[11px] text-muted-foreground/70' : undefined
                }
              >
                {item.text}
              </span>
            </span>
          ))}
        </div>
      )}
    </section>
  )
}
