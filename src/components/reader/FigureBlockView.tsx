'use client'

import { ImageIcon, Maximize2, Minus, Pin, Plus, RotateCcw, X } from 'lucide-react'
import * as React from 'react'
import { createPortal } from 'react-dom'

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect

import { useBilingualMode } from '@/components/bilingual/BilingualProvider'
import { useTheme } from '@/components/layout/ThemeProvider'
import { useOptionalBlockPin } from '@/components/reader/PinnedBlocksProvider'
import {
  LIGHTBOX_MAX_ZOOM,
  LIGHTBOX_MIN_ZOOM,
  clampLightboxPan,
  clampLightboxZoom,
  computeLightboxBaseSize,
  getDoubleTapZoom,
  getNextLightboxZoom,
  zoomLightboxAtPoint,
} from '@/lib/lightbox'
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
  const hasCaption = Boolean(caption || secondaryCaption)
  const { lightboxImageClass } = getFigureBackdropClasses({
    isSvg,
    isDarkVariant,
  })

  const stageRef = React.useRef<HTMLDivElement | null>(null)
  const imgRef = React.useRef<HTMLImageElement | null>(null)

  const [viewport, setViewport] = React.useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }))
  const [naturalSize, setNaturalSize] = React.useState<{ width: number; height: number } | null>(
    null,
  )
  const [zoom, setZoom] = React.useState(1)
  const [pan, setPan] = React.useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = React.useState(false)

  // Keep latest zoom/pan/baseSize in refs for non-passive wheel & pointer handlers
  const zoomRef = React.useRef(zoom)
  const panRef = React.useRef(pan)
  zoomRef.current = zoom
  panRef.current = pan

  const baseSize = React.useMemo(() => {
    if (!naturalSize) return null
    return computeLightboxBaseSize({
      naturalWidth: naturalSize.width,
      naturalHeight: naturalSize.height,
      viewportWidth: viewport.width,
      viewportHeight: viewport.height,
      isSvg,
      hasCaption,
    })
  }, [naturalSize, viewport.width, viewport.height, isSvg, hasCaption])

  const baseSizeRef = React.useRef(baseSize)
  baseSizeRef.current = baseSize

  const getStageDimensions = React.useCallback(() => {
    const rect = stageRef.current?.getBoundingClientRect()
    return {
      width: rect?.width || viewport.width,
      height: rect?.height || viewport.height,
      left: rect?.left ?? 0,
      top: rect?.top ?? 0,
    }
  }, [viewport.width, viewport.height])

  const applyZoomAt = React.useCallback(
    (nextZoom: number, focalOffsetX = 0, focalOffsetY = 0) => {
      const base = baseSizeRef.current
      const clampedZoom = clampLightboxZoom(nextZoom)
      if (!base) {
        setZoom(clampedZoom)
        if (clampedZoom <= 1) setPan({ x: 0, y: 0 })
        return
      }
      const stage = getStageDimensions()
      const next = zoomLightboxAtPoint({
        currentZoom: zoomRef.current,
        nextZoom: clampedZoom,
        panX: panRef.current.x,
        panY: panRef.current.y,
        focalOffsetX,
        focalOffsetY,
        baseWidth: base.width,
        baseHeight: base.height,
        stageWidth: stage.width,
        stageHeight: stage.height,
      })
      setZoom(next.zoom)
      setPan({ x: next.x, y: next.y })
    },
    [getStageDimensions],
  )

  const handleZoomIn = React.useCallback(() => {
    applyZoomAt(getNextLightboxZoom(zoomRef.current, 'in'))
  }, [applyZoomAt])

  const handleZoomOut = React.useCallback(() => {
    applyZoomAt(getNextLightboxZoom(zoomRef.current, 'out'))
  }, [applyZoomAt])

  const handleResetZoom = React.useCallback(() => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }, [])

  // Read cached natural dimensions immediately if image is already loaded
  useIsomorphicLayoutEffect(() => {
    const img = imgRef.current
    if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight })
    }
  }, [src])

  // Lock body scroll, handle viewport resize, and bind keyboard shortcuts
  React.useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight })
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault()
        handleZoomIn()
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault()
        handleZoomOut()
      } else if (e.key === '0') {
        e.preventDefault()
        handleResetZoom()
      }
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('resize', onResize)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose, handleZoomIn, handleZoomOut, handleResetZoom])

  // Re-clamp pan when viewport or baseSize changes
  React.useEffect(() => {
    if (!baseSize) return
    const stage = getStageDimensions()
    setPan((prev) => {
      const clamped = clampLightboxPan({
        panX: prev.x,
        panY: prev.y,
        renderedWidth: baseSize.width * zoom,
        renderedHeight: baseSize.height * zoom,
        stageWidth: stage.width,
        stageHeight: stage.height,
      })
      if (clamped.x === prev.x && clamped.y === prev.y) return prev
      return clamped
    })
  }, [baseSize, zoom, getStageDimensions])

  // Non-passive wheel listener for smooth mouse-wheel & trackpad pinch zoom
  React.useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      const focalX = e.clientX - (rect.left + rect.width / 2)
      const focalY = e.clientY - (rect.top + rect.height / 2)
      const clampedDelta = Math.max(-120, Math.min(120, e.deltaY))
      const sensitivity = e.ctrlKey ? 0.01 : 0.0025
      const factor = Math.exp(-clampedDelta * sensitivity)
      applyZoomAt(zoomRef.current * factor, focalX, focalY)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [applyZoomAt])

  // Unified pointer pan & two-finger touch pinch
  const pointersRef = React.useRef<Map<number, { x: number; y: number }>>(new Map())
  const dragMovedRef = React.useRef(false)
  const pinchStateRef = React.useRef<{
    distance: number
    midX: number
    midY: number
  } | null>(null)
  const dragStartRef = React.useRef<{
    x: number
    y: number
    panX: number
    panY: number
  } | null>(null)
  const lastTouchTapRef = React.useRef<{
    time: number
    x: number
    y: number
  } | null>(null)

  const toggleDoubleZoomAt = React.useCallback(
    (clientX: number, clientY: number) => {
      if (zoomRef.current > 1.05) {
        handleResetZoom()
        return
      }
      const stage = getStageDimensions()
      const focalX = clientX - (stage.left + stage.width / 2)
      const focalY = clientY - (stage.top + stage.height / 2)
      const targetZoom = getDoubleTapZoom(baseSizeRef.current?.height ?? 240)
      applyZoomAt(targetZoom, focalX, focalY)
    },
    [applyZoomAt, getStageDimensions, handleResetZoom],
  )

  const canPan = React.useMemo(() => {
    if (!baseSize) return zoom > 1
    return (
      baseSize.width * zoom > viewport.width ||
      baseSize.height * zoom > viewport.height
    )
  }, [baseSize, zoom, viewport.width, viewport.height])

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    dragMovedRef.current = false

    if (pointersRef.current.size === 2) {
      const [p1, p2] = Array.from(pointersRef.current.values())
      pinchStateRef.current = {
        distance: Math.hypot(p2.x - p1.x, p2.y - p1.y),
        midX: (p1.x + p2.x) / 2,
        midY: (p1.y + p2.y) / 2,
      }
      dragStartRef.current = null
      setIsDragging(true)
    } else if (pointersRef.current.size === 1 && canPan) {
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        panX: panRef.current.x,
        panY: panRef.current.y,
      }
      e.currentTarget.setPointerCapture(e.pointerId)
      setIsDragging(true)
    }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (pointersRef.current.size === 2 && pinchStateRef.current) {
      const [p1, p2] = Array.from(pointersRef.current.values())
      const nextDist = Math.hypot(p2.x - p1.x, p2.y - p1.y)
      const nextMidX = (p1.x + p2.x) / 2
      const nextMidY = (p1.y + p2.y) / 2
      const prev = pinchStateRef.current
      if (prev.distance > 0) {
        const scaleFactor = nextDist / prev.distance
        const stage = getStageDimensions()
        const focalX = nextMidX - (stage.left + stage.width / 2)
        const focalY = nextMidY - (stage.top + stage.height / 2)
        const dx = nextMidX - prev.midX
        const dy = nextMidY - prev.midY
        const base = baseSizeRef.current
        if (base) {
          const next = zoomLightboxAtPoint({
            currentZoom: zoomRef.current,
            nextZoom: zoomRef.current * scaleFactor,
            panX: panRef.current.x + dx,
            panY: panRef.current.y + dy,
            focalOffsetX: focalX,
            focalOffsetY: focalY,
            baseWidth: base.width,
            baseHeight: base.height,
            stageWidth: stage.width,
            stageHeight: stage.height,
          })
          setZoom(next.zoom)
          setPan({ x: next.x, y: next.y })
        }
      }
      pinchStateRef.current = { distance: nextDist, midX: nextMidX, midY: nextMidY }
      dragMovedRef.current = true
      return
    }

    if (pointersRef.current.size === 1 && dragStartRef.current) {
      const dx = e.clientX - dragStartRef.current.x
      const dy = e.clientY - dragStartRef.current.y
      if (Math.hypot(dx, dy) > 4) {
        dragMovedRef.current = true
      }
      const base = baseSizeRef.current
      if (base) {
        const stage = getStageDimensions()
        const clamped = clampLightboxPan({
          panX: dragStartRef.current.panX + dx,
          panY: dragStartRef.current.panY + dy,
          renderedWidth: base.width * zoomRef.current,
          renderedHeight: base.height * zoomRef.current,
          stageWidth: stage.width,
          stageHeight: stage.height,
        })
        setPan(clamped)
      }
    }
  }

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const wasMultiTouch = pointersRef.current.size >= 2
    pointersRef.current.delete(e.pointerId)

    if (pointersRef.current.size < 2) {
      pinchStateRef.current = null
    }

    // Smoothly hand off from 2-finger pinch to 1-finger pan without lifting the remaining finger
    if (pointersRef.current.size === 1) {
      const [remaining] = Array.from(pointersRef.current.values())
      dragStartRef.current = {
        x: remaining.x,
        y: remaining.y,
        panX: panRef.current.x,
        panY: panRef.current.y,
      }
      return
    }

    if (pointersRef.current.size === 0) {
      dragStartRef.current = null
      setIsDragging(false)

      // Explicit touch double-tap detection (touch-action: none suppresses native dblclick on iOS/Android)
      if (
        e.pointerType === 'touch' &&
        !wasMultiTouch &&
        !dragMovedRef.current &&
        e.target === imgRef.current
      ) {
        const now = Date.now()
        const prevTap = lastTouchTapRef.current
        if (
          prevTap &&
          now - prevTap.time < 320 &&
          Math.hypot(e.clientX - prevTap.x, e.clientY - prevTap.y) < 32
        ) {
          lastTouchTapRef.current = null
          toggleDoubleZoomAt(e.clientX, e.clientY)
        } else {
          lastTouchTapRef.current = { time: now, x: e.clientX, y: e.clientY }
        }
      } else if (wasMultiTouch || dragMovedRef.current) {
        lastTouchTapRef.current = null
      }
    }
  }

  const handleImageDoubleClick = (e: React.MouseEvent<HTMLImageElement>) => {
    e.stopPropagation()
    toggleDoubleZoomAt(e.clientX, e.clientY)
  }

  if (typeof document === 'undefined') return null

  const zoomPercent = Math.round(zoom * 100)
  const isTransformed = zoom !== 1 || pan.x !== 0 || pan.y !== 0

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      data-annotation-ui="true"
      onClick={(e) => {
        e.stopPropagation()
        if (dragMovedRef.current) {
          dragMovedRef.current = false
          return
        }
        onClose()
      }}
      className="animate-in fade-in-0 fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 backdrop-blur-sm duration-150"
    >
      {/* Top-center floating zoom controls */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute left-1/2 top-[max(1rem,env(safe-area-inset-top))] z-20 flex -translate-x-1/2 items-center gap-0.5 rounded-xl border border-white/15 bg-black/60 p-1 text-white shadow-lg backdrop-blur-md"
      >
        <button
          type="button"
          onClick={handleZoomOut}
          disabled={zoom <= LIGHTBOX_MIN_ZOOM}
          aria-label="缩小"
          title="缩小 (-)"
          className="rounded-lg p-2 text-white/85 transition-colors hover:bg-white/15 hover:text-white disabled:pointer-events-none disabled:opacity-35 sm:p-1.5"
        >
          <Minus className="h-4 w-4" strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={handleResetZoom}
          aria-label="重置缩放"
          title="适应屏幕 (0)"
          className="min-w-[3.25rem] rounded-lg px-2 py-1.5 text-center text-xs font-medium tabular-nums text-white/90 transition-colors hover:bg-white/15 hover:text-white sm:py-1"
        >
          {zoomPercent}%
        </button>
        <button
          type="button"
          onClick={handleZoomIn}
          disabled={zoom >= LIGHTBOX_MAX_ZOOM}
          aria-label="放大"
          title="放大 (+)"
          className="rounded-lg p-2 text-white/85 transition-colors hover:bg-white/15 hover:text-white disabled:pointer-events-none disabled:opacity-35 sm:p-1.5"
        >
          <Plus className="h-4 w-4" strokeWidth={1.75} />
        </button>
        {isTransformed && (
          <button
            type="button"
            onClick={handleResetZoom}
            aria-label="适应屏幕"
            title="适应屏幕 (0)"
            className="ml-0.5 rounded-r-lg border-l border-white/15 px-2 py-2 text-white/80 transition-colors hover:bg-white/15 hover:text-white sm:px-1.5 sm:py-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        )}
      </div>

      {/* Top-right circular close button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onClose()
        }}
        aria-label="关闭预览"
        className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] z-20 rounded-full bg-white/10 p-2 text-white transition-colors hover:bg-white/20"
      >
        <X className="h-5 w-5" />
      </button>

      {/* Interactive zoom & pan stage */}
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className={cn(
          'relative flex h-full w-full touch-none select-none items-center justify-center overflow-hidden p-4',
          canPan && (isDragging ? 'cursor-grabbing' : 'cursor-grab'),
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={imgRef}
          src={src}
          alt={alt}
          draggable={false}
          referrerPolicy="no-referrer"
          onLoad={(e) => {
            const img = e.currentTarget
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight })
            }
          }}
          onClick={(e) => {
            e.stopPropagation()
            dragMovedRef.current = false
          }}
          onDoubleClick={handleImageDoubleClick}
          style={
            baseSize
              ? {
                  width: Math.round(baseSize.width * zoom),
                  height: Math.round(baseSize.height * zoom),
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0)`,
                }
              : undefined
          }
          className={cn(
            'shrink-0 rounded-lg object-contain shadow-2xl',
            baseSize
              ? 'max-h-none max-w-none'
              : isSvg
                ? 'w-[92vw] max-h-[84vh]'
                : 'max-h-[84vh] max-w-[92vw]',
            !canPan && 'cursor-zoom-in',
            lightboxImageClass,
          )}
        />
      </div>

      {(caption || secondaryCaption) && (
        <div
          onClick={(e) => {
            e.stopPropagation()
            dragMovedRef.current = false
          }}
          className={cn(
            'absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-20 max-w-[min(92vw,42rem)] -translate-x-1/2 text-xs font-normal leading-relaxed text-white/85',
            isTransformed && 'rounded-xl border border-white/10 bg-black/60 px-3.5 py-2 backdrop-blur-md',
          )}
        >
          {caption && (
            <div className="mx-auto w-fit max-w-full text-left">{caption}</div>
          )}
          {secondaryCaption && (
            <div className="mx-auto mt-0.5 w-fit max-w-full text-left text-white/65">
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
