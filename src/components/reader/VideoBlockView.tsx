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
  const pinnedCtx = useOptionalBlockPin()
  const activeSrc = resolvedTheme === 'dark' && darkSrc ? darkSrc : src
  const activePoster =
    resolvedTheme === 'dark' && darkPoster ? darkPoster : poster
  const [hasError, setHasError] = React.useState(false)
  const [prefersReducedMotion, setPrefersReducedMotion] = React.useState(false)
  const videoRef = React.useRef<HTMLVideoElement | null>(null)
  const userPausedRef = React.useRef(false)
  const isIntersectingRef = React.useRef(false)
  const programmaticActionRef = React.useRef<'play' | 'pause' | null>(null)
  const pinned = Boolean(blockId && pinnedCtx?.isPinned(blockId))

  React.useEffect(() => {
    setHasError(false)
    userPausedRef.current = false
  }, [activeSrc])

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
        <div className="group relative mx-auto w-full overflow-hidden rounded-xl bg-card ring-1 ring-border/75 shadow-[0_1px_2px_rgba(28,24,18,0.04)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.3)]">
          <video
            ref={videoRef}
            key={activeSrc}
            src={activeSrc}
            poster={activePoster}
            aria-label={ariaLabel}
            loop={loop}
            muted={muted || shouldAutoPlay}
            playsInline={playsInline}
            controls={controls}
            preload="metadata"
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
            className="block h-auto w-full max-w-full bg-transparent"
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
    </figure>
  )
}

export const VideoBlockView = React.memo(VideoBlockViewInner)
