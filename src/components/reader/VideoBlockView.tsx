'use client'

import { ArrowUpRight, Film } from 'lucide-react'
import * as React from 'react'

import { useTheme } from '@/components/layout/ThemeProvider'

interface VideoBlockViewProps {
  blockId?: string
  src: string
  darkSrc?: string
  poster?: string
  darkPoster?: string
  ariaLabel?: string
  autoPlay?: boolean
  loop?: boolean
  muted?: boolean
  playsInline?: boolean
  controls?: boolean
  isCorruptedSrc?: boolean
}

function VideoBlockViewInner({
  blockId,
  src,
  darkSrc,
  poster,
  darkPoster,
  ariaLabel,
  autoPlay = true,
  loop = true,
  muted = true,
  playsInline = true,
  controls = true,
  isCorruptedSrc = false,
}: VideoBlockViewProps) {
  const { resolvedTheme } = useTheme()
  const activeSrc = resolvedTheme === 'dark' && darkSrc ? darkSrc : src
  const activePoster =
    resolvedTheme === 'dark' && darkPoster ? darkPoster : poster
  const [hasError, setHasError] = React.useState(false)

  React.useEffect(() => {
    setHasError(false)
  }, [activeSrc])

  return (
    <figure
      data-block-id={blockId}
      className="not-prose my-6 scroll-mt-28 sm:my-8"
    >
      {isCorruptedSrc || !activeSrc || hasError ? (
        <div className="flex min-h-[160px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/80 bg-muted/25 px-4 py-6 text-center text-xs text-muted-foreground">
          <Film className="h-5 w-5 opacity-55" strokeWidth={1.5} />
          <span>{isCorruptedSrc || !activeSrc ? '视频链接无效' : '动画视频加载失败'}</span>
          {activeSrc && !isCorruptedSrc && (
            <a
              href={activeSrc}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-primary underline decoration-primary/55 underline-offset-[3px] hover:decoration-primary"
            >
              <span>在新窗口查看视频</span>
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </a>
          )}
        </div>
      ) : (
        <div className="mx-auto w-full overflow-hidden rounded-xl bg-card ring-1 ring-border/75 shadow-[0_1px_2px_rgba(28,24,18,0.04)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.3)]">
          <video
            key={activeSrc}
            src={activeSrc}
            poster={activePoster}
            aria-label={ariaLabel}
            autoPlay={autoPlay}
            loop={loop}
            muted={muted}
            playsInline={playsInline}
            controls={controls}
            preload="metadata"
            onError={() => setHasError(true)}
            className="block h-auto w-full max-w-full bg-transparent"
          />
        </div>
      )}
    </figure>
  )
}

export const VideoBlockView = React.memo(VideoBlockViewInner)
