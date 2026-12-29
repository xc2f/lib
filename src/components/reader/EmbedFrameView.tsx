'use client'

import { AppWindow, ArrowUpRight, Globe, Maximize2, Pin, RotateCcw, X } from 'lucide-react'
import * as React from 'react'
import { createPortal } from 'react-dom'

import { useTheme } from '@/components/layout/ThemeProvider'
import { useOptionalBlockPin } from '@/components/reader/PinnedBlocksProvider'
import {
  DEFAULT_EMBED_FRAME_HEIGHT,
  MAX_EMBED_FRAME_HEIGHT,
  MIN_EMBED_FRAME_HEIGHT,
  resolveInitialEmbedHeight,
} from '@/lib/markdown'
import { cn } from '@/lib/utils'

interface EmbedFrameViewProps {
  blockId?: string
  src: string
  darkSrc?: string
  hostname?: string
  title?: string
  zhTitle?: string
  enTitle?: string
  height?: number
  isAllowedHost: boolean
  isCorruptedSrc: boolean
}

const DEFAULT_FRAME_HEIGHT = DEFAULT_EMBED_FRAME_HEIGHT
const MIN_FRAME_HEIGHT = MIN_EMBED_FRAME_HEIGHT
const MAX_FRAME_HEIGHT = MAX_EMBED_FRAME_HEIGHT
const DESKTOP_REF_WIDTH = 680
const MIN_SCALED_HEIGHT = 160

function clampFrameHeight(height?: number): number {
  if (!height || !Number.isFinite(height)) return DEFAULT_FRAME_HEIGHT
  return Math.min(MAX_FRAME_HEIGHT, Math.max(MIN_FRAME_HEIGHT, Math.round(height)))
}

function extractPostMessageHeight(data: unknown): number | null {
  if (typeof data === 'number' && Number.isFinite(data)) {
    return data
  }
  if (typeof data === 'string') {
    const trimmed = data.trim()
    if (!trimmed) return null
    if (trimmed.startsWith('{')) {
      try {
        return extractPostMessageHeight(JSON.parse(trimmed))
      } catch {
        return null
      }
    }
    const match = trimmed.match(/^(?:resize|height|setHeight|frameHeight)[:=\s]+(\d+(?:\.\d+)?)$/i)
    if (match) {
      const value = Number.parseFloat(match[1]!)
      return Number.isFinite(value) ? value : null
    }
    return null
  }
  if (!data || typeof data !== 'object') return null

  const record = data as Record<string, unknown>
  // Datawrapper style: { 'datawrapper-height': { '<id>': 640 } }
  const dw = record['datawrapper-height']
  if (dw && typeof dw === 'object') {
    const values = Object.values(dw as Record<string, unknown>)
      .map((v) => (typeof v === 'number' ? v : Number.parseFloat(String(v))))
      .filter((v) => Number.isFinite(v) && v > 0)
    if (values.length > 0) return values[0]!
  }

  const candidateKeys = ['height', 'frameHeight', 'iframeHeight', 'scrollHeight', 'docHeight'] as const
  for (const key of candidateKeys) {
    const raw = record[key]
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
      return raw
    }
    if (typeof raw === 'string') {
      const match = raw.trim().match(/^(\d+(?:\.\d+)?)(?:px)?$/i)
      if (match) {
        const value = Number.parseFloat(match[1]!)
        if (Number.isFinite(value) && value > 0) return value
      }
    }
  }

  return null
}

interface EmbedLightboxModalProps {
  src: string
  title: string
  onClose: () => void
}

export function EmbedLightboxModal({ src, title, onClose }: EmbedLightboxModalProps) {
  React.useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey, true)
    }
  }, [onClose])

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-annotation-ui="true"
      onClick={(e) => {
        e.stopPropagation()
        onClose()
      }}
      className="animate-in fade-in-0 fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm duration-150 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="lib-surface-popover flex h-[88vh] w-full max-w-[94vw] flex-col overflow-hidden rounded-xl border border-border/80 bg-card shadow-2xl xl:max-w-[1320px]"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border/80 bg-muted/55 px-4 py-2.5 dark:bg-muted/45">
          <div className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
            <AppWindow className="h-3.5 w-3.5 shrink-0 opacity-75" strokeWidth={1.65} />
            <span className="truncate text-[13px] font-medium text-foreground">
              {title}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <a
              href={src}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
            >
              <span>新窗口打开</span>
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭全屏预览"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 bg-card">
          <iframe
            src={src}
            title={title}
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            allowFullScreen
            className="block h-full w-full border-0"
          />
        </div>
      </div>
    </div>,
    document.body,
  )
}

function EmbedFrameViewInner({
  blockId,
  src,
  darkSrc,
  hostname,
  title,
  zhTitle,
  enTitle,
  height,
  isAllowedHost,
  isCorruptedSrc,
}: EmbedFrameViewProps) {
  const { resolvedTheme } = useTheme()
  const activeSrc = resolvedTheme === 'dark' && darkSrc ? darkSrc : src
  const pinnedCtx = useOptionalBlockPin()
  const initialHeight = resolveInitialEmbedHeight(height)
  const [autoHeight, setAutoHeight] = React.useState<number | null>(null)
  const [manualHeight, setManualHeight] = React.useState<number | null>(null)
  const [containerWidth, setContainerWidth] = React.useState<number | null>(null)
  const [isDragging, setIsDragging] = React.useState(false)
  const [fullscreen, setFullscreen] = React.useState(false)
  const canRenderIframe = Boolean(activeSrc && !isCorruptedSrc && isAllowedHost)
  const frameWrapRef = React.useRef<HTMLDivElement | null>(null)
  const iframeRef = React.useRef<HTMLIFrameElement | null>(null)
  const dragStateRef = React.useRef<{ startY: number; startHeight: number } | null>(null)

  React.useEffect(() => {
    const el = frameWrapRef.current
    if (!el || !canRenderIframe) return

    const updateWidth = (width: number) => {
      const next = Math.round(width)
      setContainerWidth((prev) => (prev === next ? prev : next))
    }

    updateWidth(el.getBoundingClientRect().width)

    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry) updateWidth(entry.contentRect.width)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [canRenderIframe])

  const responsiveInitialHeight = React.useMemo(() => {
    if (!containerWidth || containerWidth >= DESKTOP_REF_WIDTH) return initialHeight
    const scaled = Math.round(initialHeight * (containerWidth / DESKTOP_REF_WIDTH))
    return Math.min(initialHeight, Math.max(MIN_SCALED_HEIGHT, scaled))
  }, [containerWidth, initialHeight])

  const displayTitle = title || hostname || '交互式内容'
  const effectiveHeight = manualHeight ?? autoHeight ?? responsiveInitialHeight
  const pinned = Boolean(blockId && pinnedCtx?.isPinned(blockId))

  const handleTogglePin = () => {
    if (!blockId || !pinnedCtx) return
    pinnedCtx.togglePin({
      blockId,
      kind: 'embed',
      label: '交互',
      payload: {
        kind: 'embed',
        src: activeSrc,
        hostname: hostname ?? null,
        title: zhTitle ?? title ?? null,
        enTitle: enTitle ?? null,
        height: manualHeight ?? autoHeight ?? height ?? null,
        isAllowedHost,
        isCorruptedSrc,
      },
    })
  }

  // Listen for standard postMessage height updates emitted specifically by this iframe
  React.useEffect(() => {
    if (!canRenderIframe) return
    const onMessage = (event: MessageEvent) => {
      const contentWindow = iframeRef.current?.contentWindow
      if (!contentWindow || event.source !== contentWindow) return
      const reported = extractPostMessageHeight(event.data)
      if (reported && reported >= MIN_FRAME_HEIGHT) {
        setAutoHeight(clampFrameHeight(reported + 16))
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [canRenderIframe, activeSrc])

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragStateRef.current = {
      startY: e.clientY,
      startHeight: effectiveHeight,
    }
    setIsDragging(true)
  }

  const handleResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current
    if (!state) return
    e.preventDefault()
    const deltaY = e.clientY - state.startY
    setManualHeight(clampFrameHeight(state.startHeight + deltaY))
  }

  const handleResizePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current) return
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    dragStateRef.current = null
    setIsDragging(false)
  }

  const handleResizeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setManualHeight(clampFrameHeight(effectiveHeight + 80))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setManualHeight(clampFrameHeight(effectiveHeight - 80))
    } else if (e.key === 'Home') {
      e.preventDefault()
      setManualHeight(null)
    }
  }

  const handleCloseFullscreen = React.useCallback(() => setFullscreen(false), [])

  return (
    <>
      <figure
        data-block-id={blockId}
        className="lib-surface not-prose my-5 scroll-mt-28 overflow-hidden rounded-xl sm:my-7"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border/80 bg-muted/55 px-3.5 py-2 text-xs sm:px-4 dark:bg-muted/45">
          <div className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
            <AppWindow className="h-3.5 w-3.5 shrink-0 opacity-75" strokeWidth={1.65} />
            <span
              title={displayTitle}
              className="truncate text-[12px] font-medium text-foreground/90"
            >
              {displayTitle}
            </span>
          </div>
          {activeSrc && !isCorruptedSrc && (canRenderIframe || Boolean(blockId && pinnedCtx)) && (
            <div className="lib-print-hidden flex shrink-0 items-center gap-1">
              {manualHeight !== null && canRenderIframe && (
                <button
                  type="button"
                  onClick={() => setManualHeight(null)}
                  title="重置高度"
                  aria-label="重置交互图表高度"
                  className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.7} />
                  <span className="hidden sm:inline">重置</span>
                </button>
              )}
              {blockId && pinnedCtx && (
                <button
                  type="button"
                  onClick={handleTogglePin}
                  aria-pressed={pinned}
                  aria-label={pinned ? '取消钉住交互内容' : '钉住交互内容以便对照'}
                  title={pinned ? '取消钉住' : '钉住对照'}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors',
                    pinned
                      ? 'bg-primary/[0.09] text-primary'
                      : 'text-muted-foreground hover:bg-background hover:text-foreground',
                  )}
                >
                  <Pin className="h-3.5 w-3.5" strokeWidth={1.7} />
                  <span>{pinned ? '已钉' : '钉住'}</span>
                </button>
              )}
              {canRenderIframe && (
                <button
                  type="button"
                  onClick={() => setFullscreen(true)}
                  title="放大查看"
                  aria-label="放大查看交互图表"
                  className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                >
                  <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.7} />
                  <span className="hidden sm:inline">全屏</span>
                </button>
              )}
            </div>
          )}
        </div>

        {isCorruptedSrc || !activeSrc ? (
          <div className="flex flex-col items-center justify-center gap-1.5 bg-muted/25 px-4 py-8 text-center text-xs text-muted-foreground">
            <Globe className="h-5 w-5 opacity-55" strokeWidth={1.5} />
            <span>交互图表链接在导入时受损，请查看原文或重新导入该文章。</span>
          </div>
        ) : isAllowedHost ? (
          <>
            <div ref={frameWrapRef} className="relative w-full bg-card print:hidden">
              <iframe
                key={activeSrc}
                ref={iframeRef}
                src={activeSrc}
                title={displayTitle}
                loading="lazy"
                referrerPolicy="no-referrer"
                sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                allowFullScreen
                style={{ height: `${effectiveHeight}px` }}
                className={cn('block w-full border-0', isDragging && 'pointer-events-none select-none')}
              />
              {isDragging && (
                <div className="pointer-events-none absolute bottom-2.5 right-3 rounded-md border border-border/80 bg-card px-2 py-0.5 font-mono text-[11px] tabular-nums text-foreground/85 shadow-sm">
                  {effectiveHeight}px
                </div>
              )}
            </div>
            <div className="hidden flex-col gap-1 bg-muted/20 px-4 py-3.5 text-xs text-muted-foreground print:flex">
              <span>此交互式内容无法在打印版中呈现，请在网页版查看：</span>
              <a
                href={activeSrc}
                className="break-all text-[11px] leading-relaxed text-foreground/80 underline decoration-foreground/30 underline-offset-2"
              >
                {activeSrc}
              </a>
            </div>
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label="上下拖动调整图表高度，双击重置"
              aria-valuemin={MIN_FRAME_HEIGHT}
              aria-valuemax={MAX_FRAME_HEIGHT}
              aria-valuenow={effectiveHeight}
              tabIndex={0}
              title="上下拖动调整高度（双击重置）"
              onPointerDown={handleResizePointerDown}
              onPointerMove={handleResizePointerMove}
              onPointerUp={handleResizePointerEnd}
              onPointerCancel={handleResizePointerEnd}
              onDoubleClick={() => setManualHeight(null)}
              onKeyDown={handleResizeKeyDown}
              className={cn(
                'lib-print-hidden group/resize flex h-6 cursor-ns-resize touch-none select-none items-center justify-center border-t border-border/80 bg-muted/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50',
                isDragging ? 'bg-muted/70' : 'hover:bg-muted/60',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'h-1 w-9 rounded-full transition-colors',
                  isDragging
                    ? 'bg-primary/65'
                    : 'bg-foreground/20 group-hover/resize:bg-foreground/40',
                )}
              />
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center gap-2.5 bg-muted/25 px-4 py-8 text-center">
            <div className="text-xs text-muted-foreground">
              该交互内容托管于外部站点（{hostname || activeSrc}），点击下方按钮在新窗口查看。
            </div>
            <a
              href={activeSrc}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-card px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:border-foreground/15 hover:bg-muted/40"
            >
              <span>在新窗口打开交互内容</span>
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </a>
          </div>
        )}
      </figure>

      {fullscreen && canRenderIframe && (
        <EmbedLightboxModal
          src={activeSrc}
          title={displayTitle}
          onClose={handleCloseFullscreen}
        />
      )}
    </>
  )
}

export const EmbedFrameView = React.memo(EmbedFrameViewInner)
