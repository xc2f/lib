'use client'

import { ImageIcon, Maximize2, Pin, X } from 'lucide-react'
import * as React from 'react'
import { createPortal } from 'react-dom'

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect

import { useBilingualMode } from '@/components/bilingual/BilingualProvider'
import { useOptionalBlockPin } from '@/components/reader/PinnedBlocksProvider'
import { cn } from '@/lib/utils'

interface FigureBlockViewProps {
  blockId?: string
  src: string
  alt: string
  caption?: React.ReactNode
  secondaryCaption?: React.ReactNode
  captionText?: string | null
  secondaryCaptionText?: string | null
  width?: number | null
  height?: number | null
}

export interface ImageLightboxProps {
  src: string
  alt: string
  caption?: React.ReactNode
  secondaryCaption?: React.ReactNode
  onClose: () => void
}

export function ImageLightbox({
  src,
  alt,
  caption,
  secondaryCaption,
  onClose,
}: ImageLightboxProps) {
  React.useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      data-annotation-ui="true"
      onClick={(e) => {
        e.stopPropagation()
        onClose()
      }}
      className="animate-in fade-in-0 fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/85 p-4 backdrop-blur-sm duration-150"
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onClose()
        }}
        aria-label="关闭预览"
        className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white transition-colors hover:bg-white/20"
      >
        <X className="h-5 w-5" />
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[84vh] max-w-[92vw] rounded-lg object-contain shadow-2xl"
      />
      {(caption || secondaryCaption) && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="max-w-2xl text-center text-xs font-normal leading-relaxed text-white/80"
        >
          {caption && <div>{caption}</div>}
          {secondaryCaption && (
            <div className="mt-0.5 text-white/60">{secondaryCaption}</div>
          )}
        </div>
      )}
    </div>,
    document.body,
  )
}

function FigureBlockViewInner({
  blockId,
  src,
  alt,
  caption,
  secondaryCaption,
  captionText,
  secondaryCaptionText,
  width,
  height,
}: FigureBlockViewProps) {
  const pinnedCtx = useOptionalBlockPin()
  const [zoomed, setZoomed] = React.useState(false)
  const [loadState, setLoadState] = React.useState<'loading' | 'loaded' | 'error'>('loading')
  const imgRef = React.useRef<HTMLImageElement | null>(null)
  const pinned = Boolean(blockId && pinnedCtx?.isPinned(blockId))
  const hasDimensions = Boolean(width && height)

  useIsomorphicLayoutEffect(() => {
    const img = imgRef.current
    if (img && img.complete) {
      setLoadState(img.naturalWidth > 0 ? 'loaded' : 'error')
    } else {
      setLoadState('loading')
    }
  }, [src])

  const isLoading = loadState === 'loading'
  const isError = loadState === 'error'

  const handleTogglePin = () => {
    if (!blockId || !pinnedCtx) return
    pinnedCtx.togglePin({
      blockId,
      kind: 'figure',
      label: '插图',
      payload: {
        kind: 'figure',
        src,
        alt,
        captionText:
          captionText ?? (typeof caption === 'string' ? caption : null),
        secondaryCaptionText:
          secondaryCaptionText ??
          (typeof secondaryCaption === 'string' ? secondaryCaption : null),
      },
    })
  }

  const handleCloseZoom = React.useCallback(() => setZoomed(false), [])

  return (
    <>
      <figure
        data-block-id={blockId}
        className="lib-surface not-prose my-5 scroll-mt-28 overflow-hidden rounded-xl sm:my-7"
      >
        <div
          className={cn(
            'group relative flex items-center justify-center bg-muted/35 p-2 sm:p-3 dark:bg-background/40',
            !hasDimensions && isLoading && 'min-h-[200px] sm:min-h-[260px]',
            isError && 'min-h-[140px]',
          )}
        >
          {isLoading && (
            <div
              aria-hidden="true"
              className="lib-print-hidden pointer-events-none absolute inset-2 flex items-center justify-center rounded-lg bg-muted/65 animate-pulse motion-reduce:animate-none sm:inset-3 dark:bg-muted/35"
            >
              <ImageIcon
                className="h-6 w-6 text-muted-foreground/30"
                strokeWidth={1.5}
              />
            </div>
          )}

          {isError ? (
            <div className="flex flex-col items-center justify-center gap-1.5 px-4 py-6 text-center text-xs text-muted-foreground/80">
              <ImageIcon className="h-5 w-5 opacity-55" strokeWidth={1.5} />
              <span>图片加载失败</span>
            </div>
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              ref={imgRef}
              src={src}
              alt={alt}
              width={width ?? undefined}
              height={height ?? undefined}
              style={hasDimensions ? { aspectRatio: `${width} / ${height}` } : undefined}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={() => setLoadState('loaded')}
              onError={() => setLoadState('error')}
              onClick={(e) => {
                if (isLoading) return
                e.stopPropagation()
                setZoomed(true)
              }}
              className={cn(
                'max-h-[540px] w-auto rounded-lg object-contain transition-opacity duration-200 print:static print:opacity-100',
                isLoading
                  ? hasDimensions
                    ? 'pointer-events-none opacity-0'
                    : 'pointer-events-none absolute inset-2 h-[calc(100%-1rem)] w-[calc(100%-1rem)] opacity-0 sm:inset-3 sm:h-[calc(100%-1.5rem)] sm:w-[calc(100%-1.5rem)]'
                  : 'relative cursor-zoom-in opacity-100',
              )}
            />
          )}

          {(!isLoading || pinned) && !isError && (
            <div className="lib-print-hidden absolute right-4 top-4 flex items-center gap-1.5 sm:right-5 sm:top-5">
              {!isLoading && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    setZoomed(true)
                  }}
                  aria-label="放大查看图片"
                  title="放大查看"
                  className="pointer-events-none hidden rounded-lg border border-border/85 bg-card p-1.5 text-muted-foreground opacity-0 shadow-sm transition-all hover:border-foreground/20 hover:text-foreground focus-visible:pointer-events-auto focus-visible:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 lg:inline-flex"
                >
                  <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              )}
              {blockId && pinnedCtx && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    handleTogglePin()
                  }}
                  aria-pressed={pinned}
                  aria-label={pinned ? '取消钉住插图' : '钉住插图以便对照'}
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
              )}
            </div>
          )}
        </div>
        {(caption || secondaryCaption) && (
          <figcaption className="border-t border-border/80 bg-card px-3.5 py-2.5 text-center text-[13px] font-normal leading-relaxed text-muted-foreground sm:px-4 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.9em] [&_em]:font-normal [&_em]:not-italic [&_em]:text-inherit">
            {caption && <div>{caption}</div>}
            {secondaryCaption && (
              <div className="mt-0.5 text-xs text-muted-foreground/75">
                {secondaryCaption}
              </div>
            )}
          </figcaption>
        )}
      </figure>

      {zoomed && (
        <ImageLightbox
          src={src}
          alt={alt}
          caption={caption}
          secondaryCaption={secondaryCaption}
          onClose={handleCloseZoom}
        />
      )}
    </>
  )
}

export const FigureBlockView = React.memo(FigureBlockViewInner)

interface BilingualFigureViewProps {
  blockId?: string
  src: string
  alt: string
  enAlt?: string
  zhCaptionNode?: React.ReactNode
  enCaptionNode?: React.ReactNode
  zhCaptionText?: string | null
  enCaptionText?: string | null
}

export function BilingualFigureView({
  blockId,
  src,
  alt,
  enAlt,
  zhCaptionNode,
  enCaptionNode,
  zhCaptionText,
  enCaptionText,
}: BilingualFigureViewProps) {
  const { mode } = useBilingualMode()
  const englishFirst = mode === 'en' || mode === 'en-zh'
  const showBoth = mode === 'zh-en' || mode === 'en-zh'

  const primaryCaption = englishFirst ? (enCaptionNode ?? zhCaptionNode) : zhCaptionNode
  const secondaryCaption = showBoth
    ? englishFirst
      ? zhCaptionNode
      : enCaptionNode
    : undefined

  const primaryCaptionText = englishFirst ? (enCaptionText ?? zhCaptionText) : zhCaptionText
  const secondaryCaptionText = showBoth
    ? englishFirst
      ? zhCaptionText
      : enCaptionText
    : undefined

  return (
    <FigureBlockView
      blockId={blockId}
      src={src}
      alt={englishFirst && enAlt ? enAlt : alt}
      caption={primaryCaption}
      secondaryCaption={secondaryCaption}
      captionText={primaryCaptionText}
      secondaryCaptionText={secondaryCaptionText}
    />
  )
}
