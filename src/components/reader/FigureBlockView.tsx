'use client'

import { ImageIcon, Maximize2, Pin, X } from 'lucide-react'
import * as React from 'react'
import { createPortal } from 'react-dom'

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect

import { useBilingualMode } from '@/components/bilingual/BilingualProvider'
import { useTheme } from '@/components/layout/ThemeProvider'
import { useOptionalBlockPin } from '@/components/reader/PinnedBlocksProvider'
import {
  getFigureBackdropClasses,
  getFigureDisplayProfile,
  getFigureSizingClasses,
  parseFigureWidthPercentHint,
} from '@/lib/markdown'
import { cn } from '@/lib/utils'

interface FigureBlockViewProps {
  blockId?: string
  src: string
  darkSrc?: string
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
  isDarkVariant?: boolean
  caption?: React.ReactNode
  secondaryCaption?: React.ReactNode
  onClose: () => void
}

const SVG_SRC_RE = /(?:^data:image\/svg\+xml\b|\.svg(?:$|[?#]))/i

const isSvgImageSrc = (src: string): boolean => SVG_SRC_RE.test(src.trim())

export function ImageLightbox({
  src,
  alt,
  isDarkVariant = false,
  caption,
  secondaryCaption,
  onClose,
}: ImageLightboxProps) {
  const isSvg = isSvgImageSrc(src)
  const { lightboxImageClass } = getFigureBackdropClasses({
    isSvg,
    isDarkVariant,
  })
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
        className={cn(
          'max-h-[84vh] max-w-[92vw] rounded-lg object-contain shadow-2xl',
          lightboxImageClass,
        )}
      />
      {(caption || secondaryCaption) && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="max-w-2xl text-xs font-normal leading-relaxed text-white/80"
        >
          {caption && (
            <div className="mx-auto w-fit max-w-full text-left">{caption}</div>
          )}
          {secondaryCaption && (
            <div className="mx-auto mt-0.5 w-fit max-w-full text-left text-white/60">
              {secondaryCaption}
            </div>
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
  darkSrc,
  alt,
  caption,
  secondaryCaption,
  captionText,
  secondaryCaptionText,
  width,
  height,
}: FigureBlockViewProps) {
  const { resolvedTheme } = useTheme()
  const isDarkVariant = resolvedTheme === 'dark' && Boolean(darkSrc)
  const activeSrc = isDarkVariant && darkSrc ? darkSrc : src
  const pinnedCtx = useOptionalBlockPin()
  const [zoomed, setZoomed] = React.useState(false)
  const [loadState, setLoadState] = React.useState<'loading' | 'loaded' | 'error'>('loading')
  const [naturalSize, setNaturalSize] = React.useState<{ width: number; height: number } | null>(
    null,
  )
  const imgRef = React.useRef<HTMLImageElement | null>(null)
  const pinned = Boolean(blockId && pinnedCtx?.isPinned(blockId))
  const hasDimensions = Boolean(width && height)
  const hasCaption = Boolean(caption || secondaryCaption || captionText || secondaryCaptionText)
  const isSvg = isSvgImageSrc(activeSrc)

  useIsomorphicLayoutEffect(() => {
    const img = imgRef.current
    if (img && img.complete) {
      if (img.naturalWidth > 0) {
        setLoadState('loaded')
        setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight })
      } else {
        setLoadState('error')
        setNaturalSize(null)
      }
    } else {
      setLoadState('loading')
      setNaturalSize(null)
    }
  }, [activeSrc])

  const isLoading = loadState === 'loading'
  const isError = loadState === 'error'
  const maxWidthPercent = parseFigureWidthPercentHint(activeSrc)
  const { wrapperWidthClass, imageWidthClass } = getFigureSizingClasses({
    isSvg,
    hasDimensions,
    isLoading,
  })
  const displayProfile = getFigureDisplayProfile({
    naturalWidth: naturalSize?.width ?? width,
    naturalHeight: naturalSize?.height ?? height,
    isSvg,
    hasCaption,
  })
  const backdrop = getFigureBackdropClasses({
    isSvg,
    isDarkVariant,
    isLoading,
  })

  const handleTogglePin = () => {
    if (!blockId || !pinnedCtx) return
    pinnedCtx.togglePin({
      blockId,
      kind: 'figure',
      label: '插图',
      payload: {
        kind: 'figure',
        src: activeSrc,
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
        className="not-prose my-6 scroll-mt-28 sm:my-8"
      >
        {isError ? (
          <div className="flex min-h-[140px] flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border/80 bg-muted/25 px-4 py-6 text-center text-xs text-muted-foreground/80">
            <ImageIcon className="h-5 w-5 opacity-55" strokeWidth={1.5} />
            <span>图片加载失败</span>
          </div>
        ) : (
          <div
            style={
              maxWidthPercent !== null
                ? { maxWidth: `max(${maxWidthPercent}%, min(100%, 280px))` }
                : undefined
            }
            className={cn(
              'group relative mx-auto overflow-hidden rounded-xl',
              wrapperWidthClass,
              displayProfile.wrapperExtraClass,
              !isLoading &&
                !displayProfile.borderless &&
                'ring-1 ring-border/75 shadow-[0_1px_2px_rgba(28,24,18,0.04)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.3)]',
              backdrop.wrapperClass,
            )}
          >
            {isLoading && (
              <div
                aria-hidden="true"
                className="lib-print-hidden pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-muted/65 animate-pulse motion-reduce:animate-none dark:bg-muted/35"
              >
                <ImageIcon
                  className="h-6 w-6 text-muted-foreground/30"
                  strokeWidth={1.5}
                />
              </div>
            )}

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={imgRef}
              src={activeSrc}
              alt={alt}
              width={width ?? undefined}
              height={height ?? undefined}
              style={hasDimensions ? { aspectRatio: `${width} / ${height}` } : undefined}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={(e) => {
                setLoadState('loaded')
                const img = e.currentTarget
                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                  setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight })
                }
              }}
              onError={() => setLoadState('error')}
              onClick={(e) => {
                if (isLoading) return
                e.stopPropagation()
                setZoomed(true)
              }}
              className={cn(
                'block h-auto max-w-full object-contain transition-opacity duration-200 print:static print:opacity-100',
                displayProfile.imageMaxHeightClass,
                imageWidthClass,
                isLoading
                  ? hasDimensions
                    ? 'pointer-events-none opacity-0'
                    : 'pointer-events-none absolute inset-0 h-full w-full opacity-0'
                  : 'relative cursor-zoom-in opacity-100',
                backdrop.imageClass,
              )}
            />

            {(!isLoading || pinned) && (
              <div className="lib-print-hidden absolute right-2.5 top-2.5 flex items-center gap-1.5">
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

      {zoomed && (
        <ImageLightbox
          src={activeSrc}
          alt={alt}
          isDarkVariant={isDarkVariant}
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
  darkSrc?: string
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
  darkSrc,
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

  const hasDistinctCaptions = Boolean(
    zhCaptionText && enCaptionText && zhCaptionText.trim() !== enCaptionText.trim(),
  )
  const showDistinctBoth = showBoth && (!zhCaptionText || !enCaptionText || hasDistinctCaptions)

  const primaryCaption = englishFirst ? (enCaptionNode ?? zhCaptionNode) : zhCaptionNode
  const secondaryCaption = showDistinctBoth
    ? englishFirst
      ? zhCaptionNode
      : enCaptionNode
    : undefined

  const primaryCaptionText = englishFirst ? (enCaptionText ?? zhCaptionText) : zhCaptionText
  const secondaryCaptionText = showDistinctBoth
    ? englishFirst
      ? zhCaptionText
      : enCaptionText
    : undefined

  return (
    <FigureBlockView
      blockId={blockId}
      src={src}
      darkSrc={darkSrc}
      alt={englishFirst && enAlt ? enAlt : alt}
      caption={primaryCaption}
      secondaryCaption={secondaryCaption}
      captionText={primaryCaptionText}
      secondaryCaptionText={secondaryCaptionText}
    />
  )
}
