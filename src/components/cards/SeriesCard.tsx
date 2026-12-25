import { ChevronRight } from 'lucide-react'
import Link from 'next/link'

import { DomainIcon } from '@/components/ui/domain-icon'
import { resolveMediaObjectPosition, resolveMediaUrl } from '@/lib/cms'
import {
  getDomainMeta,
  SERIES_STATUS_LABELS,
  SERIES_TYPE_LABELS,
} from '@/lib/domains'
import type { LibDomain, LibSeries } from '@/types/cms'

interface SeriesCardProps {
  series: LibSeries
  chapterCount?: number
}

function DefaultCoverPattern({ domain }: { domain: LibDomain }) {
  switch (domain) {
    case 'math':
      return (
        <svg
          viewBox="0 0 320 180"
          fill="none"
          aria-hidden="true"
          className="absolute inset-0 h-full w-full text-foreground"
        >
          <path
            d="M0 90H320M160 0V180"
            stroke="currentColor"
            strokeOpacity="0.11"
            strokeWidth="1"
          />
          <path
            d="M0 132C48 132 72 48 128 48C184 48 208 132 264 132C288 132 306 116 320 100"
            stroke="currentColor"
            strokeOpacity="0.22"
            strokeWidth="1.3"
          />
          <path
            d="M160 90L248 42M160 90L224 136"
            stroke="currentColor"
            strokeOpacity="0.22"
            strokeWidth="1.25"
            strokeDasharray="3 3"
          />
          <circle cx="248" cy="42" r="2.75" fill="currentColor" fillOpacity="0.3" />
          <circle cx="224" cy="136" r="2.75" fill="currentColor" fillOpacity="0.3" />
        </svg>
      )
    case 'ai':
      return (
        <svg
          viewBox="0 0 320 180"
          fill="none"
          aria-hidden="true"
          className="absolute inset-0 h-full w-full text-foreground"
        >
          <path
            d="M84 52L168 38L244 74L188 136L104 124Z"
            stroke="currentColor"
            strokeOpacity="0.17"
            strokeWidth="1.1"
          />
          <path
            d="M84 52L188 136M168 38L104 124M168 38L188 136M84 52L244 74"
            stroke="currentColor"
            strokeOpacity="0.12"
            strokeWidth="1"
          />
          {[
            [84, 52],
            [168, 38],
            [244, 74],
            [188, 136],
            [104, 124],
          ].map(([cx, cy]) => (
            <circle
              key={`${cx}-${cy}`}
              cx={cx}
              cy={cy}
              r="3"
              fill="currentColor"
              fillOpacity="0.28"
            />
          ))}
        </svg>
      )
    case 'graphics':
      return (
        <svg
          viewBox="0 0 320 180"
          fill="none"
          aria-hidden="true"
          className="absolute inset-0 h-full w-full text-foreground"
        >
          <path
            d="M210 34L266 64V124L210 154L154 124V64L210 34Z"
            stroke="currentColor"
            strokeOpacity="0.21"
            strokeWidth="1.25"
          />
          <path
            d="M210 34V94M210 94L266 64M210 94L154 64M210 94V154"
            stroke="currentColor"
            strokeOpacity="0.15"
            strokeWidth="1"
          />
          <path
            d="M0 154H320M40 180L110 110M280 180L210 110"
            stroke="currentColor"
            strokeOpacity="0.09"
            strokeWidth="1"
          />
        </svg>
      )
    case 'physics':
      return (
        <svg
          viewBox="0 0 320 180"
          fill="none"
          aria-hidden="true"
          className="absolute inset-0 h-full w-full text-foreground"
        >
          <circle cx="215" cy="90" r="24" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1.1" />
          <circle cx="215" cy="90" r="48" stroke="currentColor" strokeOpacity="0.14" strokeWidth="1" />
          <circle cx="215" cy="90" r="76" stroke="currentColor" strokeOpacity="0.1" strokeWidth="1" />
          <ellipse
            cx="215"
            cy="90"
            rx="84"
            ry="28"
            transform="rotate(-20 215 90)"
            stroke="currentColor"
            strokeOpacity="0.19"
            strokeWidth="1.1"
          />
          <circle cx="215" cy="90" r="3" fill="currentColor" fillOpacity="0.3" />
        </svg>
      )
    case 'cs':
    default:
      return (
        <svg
          viewBox="0 0 320 180"
          fill="none"
          aria-hidden="true"
          className="absolute inset-0 h-full w-full text-foreground"
        >
          <path
            d="M40 0V180M100 0V180M160 0V180M220 0V180M280 0V180M0 45H320M0 90H320M0 135H320"
            stroke="currentColor"
            strokeOpacity="0.08"
            strokeWidth="1"
          />
          <rect
            x="160"
            y="45"
            width="60"
            height="45"
            stroke="currentColor"
            strokeOpacity="0.23"
            strokeWidth="1.25"
          />
          <rect
            x="220"
            y="90"
            width="60"
            height="45"
            stroke="currentColor"
            strokeOpacity="0.17"
            strokeWidth="1.2"
          />
        </svg>
      )
  }
}

export function SeriesCard({ series, chapterCount }: SeriesCardProps) {
  const domain = getDomainMeta(series.domain)
  const coverUrl = resolveMediaUrl(series.coverImage, 'medium')
  const coverPosition = resolveMediaObjectPosition(series.coverImage)

  return (
    <Link
      href={`/series/${series.slug}`}
      prefetch={false}
      className="lib-surface lib-surface-interactive group flex flex-col overflow-hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-border/80 bg-muted/65 dark:bg-muted/45">
        {coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={coverUrl}
            alt={series.title}
            loading="lazy"
            decoding="async"
            style={coverPosition ? { objectPosition: coverPosition } : undefined}
            className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
        ) : (
          <div className="relative flex h-full w-full flex-col justify-end p-4">
            <div className="pointer-events-none absolute inset-0 opacity-85 transition-opacity duration-300 ease-out group-hover:opacity-100">
              <DefaultCoverPattern domain={series.domain} />
            </div>
            <div className="relative z-10 inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground/85 transition-colors duration-200 ease-out group-hover:text-foreground/80">
              <DomainIcon domain={series.domain} className="h-3.5 w-3.5 shrink-0 opacity-80" />
              <span>{domain.enLabel}</span>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col px-5 pb-4 pt-4">
        <div className="mb-4">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <span className="font-medium text-foreground/80">{domain.label}</span>
              <span aria-hidden="true" className="text-muted-foreground/45">·</span>
              <span>{SERIES_TYPE_LABELS[series.seriesType]}</span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11.5px] tabular-nums">
              <span
                aria-hidden="true"
                className={
                  series.status === 'ongoing'
                    ? 'h-1.5 w-1.5 rounded-full bg-[#6B9E7D] dark:bg-[#78AE8B]'
                    : 'h-1.5 w-1.5 rounded-full bg-muted-foreground/40'
                }
              />
              {SERIES_STATUS_LABELS[series.status]}
            </span>
          </div>

          <h3 className="mt-2 font-serif text-[17.5px] font-semibold leading-[1.35] tracking-[-0.015em] text-foreground transition-colors duration-200 ease-out group-hover:text-primary">
            {series.title}
          </h3>

          {series.description && (
            <p className="mt-1.5 line-clamp-2 text-[13px] leading-[1.68] text-muted-foreground">
              {series.description}
            </p>
          )}
        </div>

        <div className="mt-auto flex items-center justify-between border-t border-border/75 pt-3 text-xs text-muted-foreground">
          <span className="tabular-nums">
            {chapterCount && chapterCount > 0 ? `共 ${chapterCount} 篇` : '筹备中'}
          </span>
          <span className="inline-flex items-center gap-0.5 font-medium text-muted-foreground/80 transition-colors duration-200 ease-out group-hover:text-primary">
            <span>阅读</span>
            <ChevronRight
              className="h-3.5 w-3.5 transition-transform duration-200 ease-out group-hover:translate-x-0.5"
              strokeWidth={1.75}
            />
          </span>
        </div>
      </div>
    </Link>
  )
}
