'use client'

import { ArrowUpRight, Film, Pin } from 'lucide-react'
import * as React from 'react'

import { useTheme } from '@/components/layout/ThemeProvider'
import { useOptionalBlockPin } from '@/components/reader/PinnedBlocksProvider'
import { cn } from '@/lib/utils'

interface VideoBlockViewProps {
  blockId?: string
  src: string
  darkSrc?: string
  poster?: string
  darkPoster?: string
  width?: number
  height?: number
  ariaLabel?: string
  caption?: React.ReactNode
  secondaryCaption?: React.ReactNode
  captionText?: string | null
  secondaryCaptionText?: string | null
  autoPlay?: boolean
  loop?: boolean
  muted?: boolean
  playsInline?: boolean
  controls?: boolean
  isCorruptedSrc?: boolean
  compact?: boolean
}

function VideoBlockViewInner({
  blockId,
  src,
  darkSrc,
  poster,
  darkPoster,
  width,
  height,
  ariaLabel,
  caption,
  secondaryCaption,
  captionText,
  secondaryCaptionText,
  autoPlay = true,
  loop = true,
  muted = true,
  playsInline = true,
  controls = true,
  isCorruptedSrc = false,
  compact = false,
}: VideoBlockViewProps) {
  const { resolvedTheme } = useTheme()
  const pinnedCtx = useOptionalBlockPin()
  const activeSrc = resolvedTheme === 'dark' && darkSrc ? darkSrc : src
  const activePoster =
    resolvedTheme === 'dark' && darkPoster ? darkPoster : poster
  const [hasError, setHasError] = React.useState(false)
  const [prefersReducedMotion, setPrefersReducedMotion] = React.useState(false)
  const explicitSize =
    width && height && width > 0 && height > 0 ? { width, height } : null
  const [intrinsicSize, setIntrinsicSize] = React.useState<{
    width: number
    height: number
  } | null>(explicitSize)
  const videoRef = React.useRef<HTMLVideoElement | null>(null)
  const userPausedRef = React.useRef(false)
  const isIntersectingRef = React.useRef(false)
  const programmaticActionRef = React.useRef<'play' | 'pause' | null>(null)
  const pinned = Boolean(blockId && pinnedCtx?.isPinned(blockId))

  React.useEffect(() => {
    setHasError(false)
    userPausedRef.current = false
    setIntrinsicSize(
      width && height && width > 0 && height > 0 ? { width, height } : null,
    )
  }, [activeSrc, width, height])

  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setPrefersReducedMotion(mq.matches)
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const shouldAutoPlay = autoPlay && !prefersReducedMotion

  React.useEffect(() => {
    const video = videoRef.current
    if (!video || !shouldAutoPlay || isCorruptedSrc || !activeSrc || hasError) {
      return
    }

    const playProgrammatically = () => {
      if (!video.paused) return
      programmaticActionRef.current = 'play'
      const promise = video.play()
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {
          if (programmaticActionRef.current === 'play') {
            programmaticActionRef.current = null
          }
        })
      }
    }

    const pauseProgrammatically = () => {
      if (video.paused) return
      programmaticActionRef.current = 'pause'
      video.pause()
    }

    if (typeof IntersectionObserver === 'undefined') {
      if (!userPausedRef.current) playProgrammatically()
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) return
        isIntersectingRef.current = entry.isIntersecting
        if (entry.isIntersecting) {
          if (!document.hidden && !userPausedRef.current) {
            playProgrammatically()
          }
        } else {
          pauseProgrammatically()
        }
      },
      { threshold: 0.2 },
    )

    observer.observe(video)

    const onVisibilityChange = () => {
      if (document.hidden) {
        pauseProgrammatically()
      } else if (isIntersectingRef.current && !userPausedRef.current) {
        playProgrammatically()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [shouldAutoPlay, activeSrc, isCorruptedSrc, hasError])

  const handleTogglePin = () => {
    if (!blockId || !pinnedCtx) return
    pinnedCtx.togglePin({
      blockId,
      kind: 'video',
      label: '视频',
      payload: {
        kind: 'video',
        src,
        darkSrc: darkSrc ?? null,
        poster: poster ?? null,
        darkPoster: darkPoster ?? null,
        ariaLabel: ariaLabel ?? null,
        captionText: captionText ?? null,
        secondaryCaptionText: secondaryCaptionText ?? null,
        autoPlay,
        loop,
        muted,
        playsInline,
        controls,
        isCorruptedSrc,
      },
    })
  }

  return (
    <figure
      data-block-id={blockId}
      className={cn(
        'not-prose scroll-mt-28',
        compact ? 'my-0' : 'my-6 sm:my-8',
      )}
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
              className="inline-flex items-center gap-1 text-primary underline decoration-primary/35 underline-offset-[3px] hover:decoration-primary"
            >
              <span>在新窗口查看视频</span>
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </a>
          )}
        </div>
      ) : (
        <div
          className={cn(
            'group relative mx-auto overflow-hidden rounded-xl bg-card ring-1 ring-border/75 shadow-[0_1px_2px_rgba(28,24,18,0.04)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.3)]',
            !intrinsicSize
              ? 'w-full aspect-video max-h-[min(72vh,640px)] bg-muted/25'
              : intrinsicSize.height > intrinsicSize.width
                ? 'w-fit max-w-full'
                : 'w-full',
          )}
        >
          <video
            ref={videoRef}
            key={activeSrc}
            src={activeSrc}
            poster={activePoster}
            width={intrinsicSize?.width}
            height={intrinsicSize?.height}
            aria-label={ariaLabel}
            loop={loop}
            muted={muted || shouldAutoPlay}
            playsInline={playsInline}
            controls={controls}
            preload="metadata"
            onLoadedMetadata={(e) => {
              const vw = e.currentTarget.videoWidth
              const vh = e.currentTarget.videoHeight
              if (vw > 0 && vh > 0) {
                setIntrinsicSize((prev) =>
                  prev && prev.width === vw && prev.height === vh
                    ? prev
                    : { width: vw, height: vh },
                )
              }
            }}
            onPlay={() => {
              if (programmaticActionRef.current === 'play') {
                programmaticActionRef.current = null
                return
              }
              userPausedRef.current = false
            }}
            onPause={() => {
              if (programmaticActionRef.current === 'pause') {
                programmaticActionRef.current = null
                return
              }
              if (videoRef.current?.ended) return
              userPausedRef.current = true
            }}
            onError={() => setHasError(true)}
            className={cn(
              'block bg-transparent',
              !intrinsicSize
                ? 'h-full w-full object-contain'
                : intrinsicSize.height > intrinsicSize.width
                  ? 'h-auto max-h-[min(72vh,640px)] w-auto max-w-full'
                  : 'h-auto max-h-[min(72vh,640px)] w-full object-contain',
            )}
          />
          {blockId && pinnedCtx && (
            <div className="lib-print-hidden absolute right-2.5 top-2.5 z-10 flex items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  handleTogglePin()
                }}
                aria-pressed={pinned}
                aria-label={pinned ? '取消钉住视频' : '钉住视频以便对照'}
                title={pinned ? '取消钉住' : '钉住对照'}
                className={cn(
                  'inline-flex rounded-lg border p-1.5 shadow-sm transition-all active:scale-95',
                  pinned
                    ? 'border-primary/40 bg-card text-primary opacity-100'
                    : 'border-border/85 bg-card text-muted-foreground opacity-90 hover:border-primary/40 hover:text-primary focus-visible:pointer-events-auto focus-visible:opacity-100 lg:pointer-events-none lg:opacity-0 lg:group-hover:pointer-events-auto lg:group-hover:opacity-100',
                )}
              >
                <Pin className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          )}
        </div>
      )}
      {(caption || secondaryCaption) && (
        <figcaption className="mt-2.5 px-2 text-[13px] font-normal leading-relaxed text-muted-foreground [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.9em] [&_em]:font-normal [&_em]:not-italic [&_em]:text-inherit">
          {caption && (
            <div className="mx-auto w-fit max-w-full text-left">{caption}</div>
          )}
          {secondaryCaption && (
            <div className="mx-auto mt-0.5 w-fit max-w-full text-left text-xs text-muted-foreground/75">
              {secondaryCaption}
            </div>
          )}
        </figcaption>
      )}
    </figure>
  )
}

export const VideoBlockView = React.memo(VideoBlockViewInner)
