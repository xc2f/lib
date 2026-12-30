'use client'

import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  ArrowUpToLine,
  Check,
  Copy,
  Film,
  Globe,
  GripVertical,
  HardDrive,
  LocateFixed,
  Maximize2,
  Minimize2,
  RotateCcw,
  SquareDashedMousePointer,
  Trash2,
  WrapText,
  X,
} from 'lucide-react'
import * as React from 'react'
import { createPortal } from 'react-dom'

import { useBilingualMode } from '@/components/bilingual/BilingualProvider'
import { useTheme } from '@/components/layout/ThemeProvider'
import { CALLOUT_VARIANT_META } from '@/components/reader/BiCalloutView'
import { EmbedLightboxModal } from '@/components/reader/EmbedFrameView'
import { InlineMarkdown } from '@/components/reader/InlineMarkdown'
import {
  type PinnedBlockItem,
  useOptionalPinnedBlocks,
} from '@/components/reader/PinnedBlocksProvider'
import { resolveDistinctSecondaryMarkdown, stripInlineMarkdown } from '@/lib/markdown'
import { formatStorageBytes } from '@/lib/pinned-storage'
import { cn } from '@/lib/utils'
import type { CalloutVariant, HeadingLevel } from '@/types/cms'

/** Remove raw `[^id]` footnote tokens outside inline code spans in pinned previews. */
function cleanPinnedFootnoteRefs(markdown: string): string {
  if (!markdown.includes('[^')) return markdown
  return markdown.replace(
    /(`+)([^`]+?)\1|\[\^([^\s\]]+)\](?!:)/g,
    (full, ticks) => (ticks ? full : ''),
  )
}

function PinnedMathPreview({
  latex,
  caption,
}: {
  latex: string
  caption?: string | null
}) {
  const [mathHtml, setMathHtml] = React.useState<string | null>(null)
  const [copied, setCopied] = React.useState(false)
  const mathMarkup = React.useMemo(
    () => (mathHtml ? { __html: mathHtml } : null),
    [mathHtml],
  )

  React.useEffect(() => {
    let cancelled = false
    void import('@/lib/katex')
      .then(({ renderMathBlock }) => {
        if (!cancelled) setMathHtml(renderMathBlock(latex))
      })
      .catch(() => {
        // Fallback to raw LaTeX
      })
    return () => {
      cancelled = true
    }
  }, [latex])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(latex.trim())
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <div className="group/math relative space-y-2 py-1">
      <button
        type="button"
        onClick={handleCopy}
        aria-label={copied ? '已复制 LaTeX' : '复制 LaTeX'}
        title={copied ? '已复制 LaTeX' : '复制 LaTeX'}
        className={cn(
          'absolute right-0 top-0 z-10 inline-flex items-center gap-1 rounded-md bg-muted/85 px-1.5 py-0.5 text-[10.5px] font-medium transition-all',
          copied
            ? 'text-emerald-600 opacity-100 dark:text-emerald-400'
            : 'text-muted-foreground opacity-0 hover:bg-muted hover:text-foreground group-hover/math:opacity-100 focus-visible:opacity-100',
        )}
      >
        {copied ? (
          <>
            <Check className="h-3 w-3" strokeWidth={1.85} />
            <span>已复制</span>
          </>
        ) : (
          <>
            <Copy className="h-3 w-3" strokeWidth={1.65} />
            <span>复制</span>
          </>
        )}
      </button>

      {mathMarkup ? (
        <div
          className="lib-scrollbar overflow-x-auto py-1 text-center text-[0.95em]"
          dangerouslySetInnerHTML={mathMarkup}
        />
      ) : (
        <div className="lib-scrollbar overflow-x-auto py-1 text-center font-mono text-xs text-muted-foreground">
          {latex.trim()}
        </div>
      )}

      {caption && (
        <div className="text-center text-[11px] leading-snug text-muted-foreground">
          {caption}
        </div>
      )}
    </div>
  )
}

function PinnedCodePreview({
  rawCode,
  language,
  filename,
  highlightLines,
  caption,
}: {
  rawCode: string
  language: string
  filename?: string | null
  highlightLines?: string | null
  caption?: string | null
}) {
  const [highlightedHtml, setHighlightedHtml] = React.useState<string | null>(null)
  const [copied, setCopied] = React.useState(false)
  const [wrapped, setWrapped] = React.useState(false)
  const highlightedMarkup = React.useMemo(
    () => (highlightedHtml ? { __html: highlightedHtml } : null),
    [highlightedHtml],
  )

  React.useEffect(() => {
    let cancelled = false
    void import('@/lib/shiki')
      .then(({ highlightCode }) => highlightCode(rawCode, language, highlightLines))
      .then((rendered) => {
        if (!cancelled) setHighlightedHtml(rendered)
      })
      .catch(() => {
        // Keep plain fallback
      })
    return () => {
      cancelled = true
    }
  }, [rawCode, language, highlightLines])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawCode)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="relative overflow-hidden rounded-lg bg-muted/45 dark:bg-background/55">
        <div className="flex items-center justify-between gap-2 px-3 pb-0 pt-2 text-[11px] text-muted-foreground">
          <span className="truncate font-mono text-[11px] text-muted-foreground">
            {filename || language || 'Code'}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setWrapped((prev) => !prev)}
              aria-pressed={wrapped}
              aria-label={wrapped ? '关闭自动换行' : '开启自动换行'}
              title={wrapped ? '关闭自动换行' : '开启自动换行'}
              className={cn(
                'inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-medium transition-colors',
                wrapped
                  ? 'bg-primary/[0.1] text-primary'
                  : 'text-muted-foreground hover:bg-card/80 hover:text-foreground',
              )}
            >
              <WrapText className="h-3 w-3" strokeWidth={1.7} />
              <span>{wrapped ? '已换行' : '换行'}</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              aria-label="复制代码"
              className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground transition-colors hover:bg-card/80 hover:text-foreground"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" strokeWidth={1.8} />
                  <span className="text-emerald-600 dark:text-emerald-400">已复制</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" strokeWidth={1.65} />
                  <span>复制</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="lib-scrollbar overflow-x-auto">
          {highlightedMarkup ? (
            <div
              className={cn(
                'shiki-wrapper [&_.shiki]:!px-3 [&_.shiki]:!pb-2.5 [&_.shiki]:!pt-2 [&_.shiki]:!text-[11.5px] [&_.shiki]:!leading-[1.65] [&_.shiki.has-highlighted-lines]:!px-0 [&_.shiki.has-highlighted-lines_.line]:!px-3',
                wrapped && 'shiki-wrapper--wrap',
              )}
              dangerouslySetInnerHTML={highlightedMarkup}
            />
          ) : (
            <pre
              className={cn(
                'm-0 overflow-x-auto px-3 pb-2.5 pt-2 font-mono text-[11.5px] leading-[1.65] text-foreground/90',
                wrapped && 'whitespace-pre-wrap break-words',
              )}
            >
              <code>{rawCode}</code>
            </pre>
          )}
        </div>
      </div>

      {caption && (
        <div className="px-0.5 text-[11px] leading-snug text-muted-foreground">
          {caption}
        </div>
      )}
    </div>
  )
}

function PinnedFigurePreview({
  src,
  alt,
  captionText,
  secondaryCaptionText,
  wide,
}: {
  src: string
  alt: string
  captionText?: string | null
  secondaryCaptionText?: string | null
  wide?: boolean
}) {
  const [zoomed, setZoomed] = React.useState(false)

  React.useEffect(() => {
    if (!zoomed) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setZoomed(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [zoomed])

  const isSvg = /(?:^data:image\/svg\+xml\b|\.svg(?:$|[?#]))/i.test(src.trim())

  return (
    <>
      <div className="space-y-1.5">
        <div
          className={cn(
            'group/fig relative mx-auto w-fit max-w-full overflow-hidden rounded-lg ring-1 ring-border/70',
            isSvg && 'dark:bg-[#f4f1ea] dark:p-2',
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onClick={() => setZoomed(true)}
            className={cn(
              'block h-auto w-auto max-w-full cursor-zoom-in object-contain',
              !isSvg && 'dark:bg-[#f4f1ea]',
              wide ? 'max-h-[38vh]' : 'max-h-40',
            )}
          />
          <button
            type="button"
            onClick={() => setZoomed(true)}
            aria-label="放大查看图片"
            className="absolute right-1.5 top-1.5 rounded border border-border bg-card/95 p-1 text-muted-foreground opacity-0 shadow-sm transition-opacity hover:text-foreground group-hover/fig:opacity-100"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
        </div>
        {(captionText || secondaryCaptionText) && (
          <div className="text-[11px] leading-snug text-muted-foreground">
            {captionText && (
              <div className="mx-auto w-fit max-w-full text-left">{captionText}</div>
            )}
            {secondaryCaptionText && (
              <div className="mx-auto mt-0.5 w-fit max-w-full text-left text-muted-foreground/75">
                {secondaryCaptionText}
              </div>
            )}
          </div>
        )}
      </div>

      {zoomed &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setZoomed(false)}
            className="animate-in fade-in-0 fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/85 p-4 backdrop-blur-sm duration-150"
          >
            <button
              type="button"
              onClick={() => setZoomed(false)}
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
                'max-h-[84vh] max-w-[92vw] rounded-lg bg-[#f4f1ea] object-contain shadow-2xl',
                isSvg && 'p-4',
              )}
            />
            {captionText && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="max-w-2xl text-xs leading-relaxed text-white/80"
              >
                <div className="mx-auto w-fit max-w-full text-left">{captionText}</div>
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  )
}

function PinnedVideoPreview({
  src,
  darkSrc,
  poster,
  darkPoster,
  ariaLabel,
  loop = true,
  muted = true,
  playsInline = true,
  controls = true,
  isCorruptedSrc = false,
  wide,
}: {
  src: string
  darkSrc?: string | null
  poster?: string | null
  darkPoster?: string | null
  ariaLabel?: string | null
  loop?: boolean
  muted?: boolean
  playsInline?: boolean
  controls?: boolean
  isCorruptedSrc?: boolean
  wide?: boolean
}) {
  const { resolvedTheme } = useTheme()
  const activeSrc = resolvedTheme === 'dark' && darkSrc ? darkSrc : src
  const activePoster =
    resolvedTheme === 'dark' && darkPoster
      ? darkPoster
      : (poster ?? undefined)
  const [hasError, setHasError] = React.useState(false)

  React.useEffect(() => {
    setHasError(false)
  }, [activeSrc])

  if (isCorruptedSrc || !activeSrc || hasError) {
    return (
      <div className="flex min-h-[110px] flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border/80 bg-muted/25 px-3 py-4 text-center text-[11px] text-muted-foreground">
        <Film className="h-4 w-4 opacity-55" strokeWidth={1.5} />
        <span>{isCorruptedSrc || !activeSrc ? '视频链接无效' : '动画视频加载失败'}</span>
        {activeSrc && !isCorruptedSrc && (
          <a
            href={activeSrc}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-primary underline decoration-primary/35 underline-offset-[3px] hover:decoration-primary"
          >
            <span>在新窗口查看视频</span>
            <ArrowUpRight className="h-3 w-3" strokeWidth={1.75} />
          </a>
        )}
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-lg bg-card ring-1 ring-border/70">
      <video
        key={activeSrc}
        src={activeSrc}
        poster={activePoster}
        aria-label={ariaLabel ?? undefined}
        autoPlay={false}
        loop={loop}
        muted={muted}
        playsInline={playsInline}
        controls={controls}
        preload="metadata"
        onError={() => setHasError(true)}
        className={cn(
          'block h-auto w-full max-w-full bg-transparent object-contain',
          wide ? 'max-h-[42vh]' : 'max-h-52',
        )}
      />
    </div>
  )
}

const PINNED_EMBED_MIN_HEIGHT = 160
const PINNED_EMBED_MAX_HEIGHT = 900

function clampPinnedEmbedHeight(height: number): number {
  return Math.min(PINNED_EMBED_MAX_HEIGHT, Math.max(PINNED_EMBED_MIN_HEIGHT, Math.round(height)))
}

function PinnedEmbedPreview({
  src,
  hostname,
  title,
  enTitle,
  height,
  isAllowedHost,
  isCorruptedSrc,
  wide,
}: {
  src: string
  hostname?: string | null
  title?: string | null
  enTitle?: string | null
  height?: number | null
  isAllowedHost: boolean
  isCorruptedSrc?: boolean
  wide?: boolean
}) {
  const { mode } = useBilingualMode()
  const [fullscreen, setFullscreen] = React.useState(false)
  const [manualHeight, setManualHeight] = React.useState<number | null>(null)
  const [isResizing, setIsResizing] = React.useState(false)
  const dragStateRef = React.useRef<{ startY: number; startHeight: number } | null>(null)

  const englishFirst = mode === 'en' || mode === 'en-zh'
  const resolvedTitle = englishFirst ? (enTitle || title) : (title || enTitle)
  const displayTitle = resolvedTitle || hostname || '交互式内容'
  const canRenderIframe = Boolean(src && !isCorruptedSrc && isAllowedHost)
  const defaultHeight = wide
    ? height && Number.isFinite(height)
      ? Math.min(420, Math.max(240, Math.round(height)))
      : 320
    : 220
  const effectiveHeight = manualHeight ?? defaultHeight

  const handleCloseFullscreen = React.useCallback(() => setFullscreen(false), [])

  const handleResizePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragStateRef.current = {
      startY: event.clientY,
      startHeight: effectiveHeight,
    }
    setIsResizing(true)
  }

  const handleResizePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current
    if (!state) return
    event.preventDefault()
    setManualHeight(clampPinnedEmbedHeight(state.startHeight + (event.clientY - state.startY)))
  }

  const handleResizePointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    dragStateRef.current = null
    setIsResizing(false)
  }

  const handleResizeKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setManualHeight(clampPinnedEmbedHeight(effectiveHeight + 60))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setManualHeight(clampPinnedEmbedHeight(effectiveHeight - 60))
    } else if (event.key === 'Home') {
      event.preventDefault()
      setManualHeight(null)
    }
  }

  return (
    <>
      <div className="overflow-hidden rounded-lg bg-muted/45 dark:bg-background/55">
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] text-muted-foreground">
          <span
            title={displayTitle}
            className="truncate text-[11.5px] font-medium text-foreground/85"
          >
            {displayTitle}
          </span>
          {canRenderIframe && (
            <div className="flex shrink-0 items-center gap-0.5">
              {manualHeight !== null && (
                <button
                  type="button"
                  onClick={() => setManualHeight(null)}
                  aria-label="重置交互内容高度"
                  title="重置高度"
                  className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-card/80 hover:text-foreground"
                >
                  <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setFullscreen(true)}
                aria-label="放大查看交互内容"
                title="放大查看"
                className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-card/80 hover:text-foreground"
              >
                <Maximize2 className="h-3 w-3" strokeWidth={1.75} />
              </button>
            </div>
          )}
        </div>

        {isCorruptedSrc || !src ? (
          <div className="flex flex-col items-center justify-center gap-1 px-3 py-5 text-center text-[11.5px] text-muted-foreground">
            <Globe className="h-4 w-4 opacity-55" strokeWidth={1.5} />
            <span>交互内容链接异常，请前往原文查看。</span>
          </div>
        ) : isAllowedHost ? (
          <>
            <div className="relative w-full bg-card">
              <iframe
                src={src}
                title={displayTitle}
                loading="lazy"
                referrerPolicy="no-referrer"
                sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                allowFullScreen
                style={{ height: `${effectiveHeight}px` }}
                className={cn(
                  'block w-full border-0',
                  isResizing && 'pointer-events-none select-none',
                )}
              />
              {isResizing && (
                <div className="pointer-events-none absolute bottom-2 right-2 rounded border border-border/80 bg-card px-1.5 py-0.5 font-mono text-[10.5px] tabular-nums text-foreground/85 shadow-sm">
                  {effectiveHeight}px
                </div>
              )}
            </div>
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label="上下拖动调整交互预览高度，双击重置"
              aria-valuemin={PINNED_EMBED_MIN_HEIGHT}
              aria-valuemax={PINNED_EMBED_MAX_HEIGHT}
              aria-valuenow={effectiveHeight}
              tabIndex={0}
              draggable={false}
              title="上下拖动调整高度（双击重置）"
              onDragStart={(event) => {
                event.preventDefault()
                event.stopPropagation()
              }}
              onPointerDown={handleResizePointerDown}
              onPointerMove={handleResizePointerMove}
              onPointerUp={handleResizePointerEnd}
              onPointerCancel={handleResizePointerEnd}
              onDoubleClick={() => setManualHeight(null)}
              onKeyDown={handleResizeKeyDown}
              className={cn(
                'group/resize flex h-4 cursor-ns-resize touch-none select-none items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50',
                isResizing ? 'bg-muted/70' : 'hover:bg-muted/60',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'h-0.5 w-7 rounded-full transition-colors',
                  isResizing
                    ? 'bg-primary/65'
                    : 'bg-foreground/20 group-hover/resize:bg-foreground/40',
                )}
              />
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 px-3 py-5 text-center">
            <div className="text-[11.5px] leading-relaxed text-muted-foreground">
              外部交互内容（{hostname || src}）
            </div>
            <a
              href={src}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md bg-card px-2.5 py-1 text-[11.5px] font-medium text-primary transition-colors hover:bg-muted/70"
            >
              <span>新窗口打开</span>
              <ArrowUpRight className="h-3 w-3" strokeWidth={1.75} />
            </a>
          </div>
        )}
      </div>

      {fullscreen && canRenderIframe && (
        <EmbedLightboxModal
          src={src}
          title={displayTitle}
          onClose={handleCloseFullscreen}
        />
      )}
    </>
  )
}

function PinnedTextPreview({
  zh,
  en,
  translatorNote,
}: {
  zh: string
  en?: string | null
  translatorNote?: string | null
}) {
  const { mode } = useBilingualMode()
  const hasEn = Boolean(en && en.trim())
  const englishFirst = mode === 'en' || mode === 'en-zh'
  const showBoth = hasEn && (mode === 'en-zh' || mode === 'zh-en')

  const primary = cleanPinnedFootnoteRefs(englishFirst && hasEn ? en! : zh)
  const rawSecondary = showBoth
    ? cleanPinnedFootnoteRefs(englishFirst ? zh : en!)
    : null
  const secondary = rawSecondary
    ? resolveDistinctSecondaryMarkdown(rawSecondary, primary) || null
    : null

  return (
    <div className="min-w-0 space-y-2">
      <InlineMarkdown
        content={primary}
        className="text-[13px] leading-[1.75] text-foreground/90 [&_p]:my-1.5 [&_p]:leading-[1.75] [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_table]:text-xs [&_table]:leading-[1.55] [&_td]:min-w-[6.5rem] [&_td]:px-2 [&_td]:py-1.5 [&_td]:align-top [&_th]:min-w-[6.5rem] [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-[11.5px] [&_th]:align-top"
      />
      {secondary && (
        <div className="min-w-0 border-t border-border/70 pt-1.5">
          <InlineMarkdown
            content={secondary}
            className="text-[12px] leading-[1.68] text-muted-foreground [&_p]:my-1 [&_p]:leading-[1.68] [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_table]:text-xs [&_table]:leading-[1.55] [&_td]:min-w-[6.5rem] [&_td]:px-2 [&_td]:py-1.5 [&_td]:align-top [&_th]:min-w-[6.5rem] [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-[11.5px] [&_th]:align-top"
          />
        </div>
      )}
      {translatorNote && translatorNote.trim() && (
        <div className="rounded-md bg-muted/35 px-2.5 py-1.5 text-[11.5px] leading-[1.6] text-muted-foreground">
          <span className="mr-1 font-medium text-foreground/80">译者注：</span>
          <InlineMarkdown
            content={cleanPinnedFootnoteRefs(translatorNote)}
            inline
            className="text-[11.5px] leading-[1.6] text-muted-foreground [&_code]:text-[0.88em]"
          />
        </div>
      )}
    </div>
  )
}

function PinnedCalloutPreview({
  variant,
  zh,
  en,
  nested = false,
}: {
  variant: CalloutVariant
  zh: string
  en?: string | null
  nested?: boolean
}) {
  if (!nested) {
    return <PinnedTextPreview zh={zh} en={en} />
  }
  const meta = CALLOUT_VARIANT_META[variant] ?? CALLOUT_VARIANT_META.note
  const VariantIcon = meta.Icon
  return (
    <div className="min-w-0 rounded-md bg-muted/35 px-3 py-2 dark:bg-background/45">
      <div className={cn('mb-1 inline-flex items-center gap-1 text-[11px] font-semibold', meta.labelClass)}>
        <VariantIcon aria-hidden="true" className="h-3 w-3 shrink-0 opacity-80" strokeWidth={1.75} />
        <span>{meta.label}</span>
      </div>
      <PinnedTextPreview zh={zh} en={en} />
    </div>
  )
}

function PinnedExcerptPreview({ text }: { text: string }) {
  return (
    <div className="border-l-2 border-primary/45 pl-3 text-[13px] leading-[1.75] text-foreground/90 whitespace-pre-wrap break-words">
      {text}
    </div>
  )
}

function PinnedHeadingPreview({
  level,
  zh,
  en,
}: {
  level?: HeadingLevel
  zh: string
  en?: string | null
}) {
  const { mode } = useBilingualMode()
  const hasEn = Boolean(en && en.trim())
  const englishFirst = mode === 'en' || mode === 'en-zh'
  const showBoth = hasEn && (mode === 'en-zh' || mode === 'zh-en')
  const primary = englishFirst && hasEn ? en! : zh
  const rawSecondary = showBoth ? (englishFirst ? zh : en!) : null
  const secondary =
    rawSecondary && rawSecondary.trim() !== primary.trim() ? rawSecondary : null

  return (
    <div className="space-y-0.5">
      <div
        className={cn(
          'leading-snug text-foreground',
          level === 'h2'
            ? 'font-serif text-[15.5px] font-semibold tracking-[-0.015em]'
            : 'text-[13.5px] font-semibold tracking-[-0.01em]',
        )}
      >
        <InlineMarkdown content={primary} inline />
      </div>
      {secondary && (
        <div className="text-[11.5px] leading-snug text-muted-foreground">
          <InlineMarkdown content={secondary} inline />
        </div>
      )}
    </div>
  )
}

function PinnedPayloadContent({
  payload,
  wide = false,
  nested = false,
}: {
  payload: PinnedBlockItem['payload']
  wide?: boolean
  nested?: boolean
}) {
  if (payload.kind === 'math') {
    return <PinnedMathPreview latex={payload.latex} caption={payload.caption} />
  }
  if (payload.kind === 'code') {
    return (
      <PinnedCodePreview
        rawCode={payload.rawCode}
        language={payload.language}
        filename={payload.filename}
        highlightLines={payload.highlightLines}
        caption={payload.caption}
      />
    )
  }
  if (payload.kind === 'figure') {
    return (
      <PinnedFigurePreview
        src={payload.src}
        alt={payload.alt}
        captionText={payload.captionText}
        secondaryCaptionText={payload.secondaryCaptionText}
        wide={wide}
      />
    )
  }
  if (payload.kind === 'video') {
    return (
      <PinnedVideoPreview
        src={payload.src}
        darkSrc={payload.darkSrc}
        poster={payload.poster}
        darkPoster={payload.darkPoster}
        ariaLabel={payload.ariaLabel}
        loop={payload.loop}
        muted={payload.muted}
        playsInline={payload.playsInline}
        controls={payload.controls}
        isCorruptedSrc={payload.isCorruptedSrc}
        wide={wide}
      />
    )
  }
  if (payload.kind === 'embed') {
    return (
      <PinnedEmbedPreview
        src={payload.src}
        hostname={payload.hostname}
        title={payload.title}
        enTitle={payload.enTitle}
        height={payload.height}
        isAllowedHost={payload.isAllowedHost}
        isCorruptedSrc={payload.isCorruptedSrc}
        wide={wide}
      />
    )
  }
  if (payload.kind === 'callout') {
    return (
      <PinnedCalloutPreview
        variant={payload.variant}
        zh={payload.zh}
        en={payload.en}
        nested={nested}
      />
    )
  }
  if (payload.kind === 'paragraph') {
    return (
      <PinnedTextPreview
        zh={payload.zh}
        en={payload.en}
        translatorNote={payload.translatorNote}
      />
    )
  }
  if (payload.kind === 'excerpt') {
    return <PinnedExcerptPreview text={payload.text} />
  }
  if (payload.kind === 'heading') {
    return (
      <PinnedHeadingPreview
        level={payload.level}
        zh={payload.zh}
        en={payload.en}
      />
    )
  }
  if (payload.kind === 'group') {
    return (
      <div className="space-y-3">
        {payload.blocks.map((child, idx) => (
          <div key={`${child.blockId}-${idx}`}>
            <PinnedPayloadContent payload={child.payload} wide={wide} nested />
          </div>
        ))}
      </div>
    )
  }
  return null
}

function PinnedBlockCard({
  item,
  currentEntrySlug,
  index,
  total,
  wide = false,
  frameless = false,
  draggable = false,
  isDragging = false,
  isDragOver = false,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onMoveToTop,
  onLocate,
  onUnpin,
}: {
  item: PinnedBlockItem
  currentEntrySlug: string
  index?: number
  total?: number
  wide?: boolean
  frameless?: boolean
  draggable?: boolean
  isDragging?: boolean
  isDragOver?: boolean
  onDragStart?: (index: number) => void
  onDragOver?: (event: React.DragEvent, index: number) => void
  onDrop?: (index: number) => void
  onDragEnd?: () => void
  onMoveToTop?: (blockId: string) => void
  onLocate: (blockId: string) => void
  onUnpin: (blockId: string) => void
}) {
  const { payload } = item
  const calloutMeta =
    payload.kind === 'callout'
      ? (CALLOUT_VARIANT_META[payload.variant] ?? CALLOUT_VARIANT_META.note)
      : null
  const cardLabel = calloutMeta ? (
    <span className={cn('shrink-0 font-medium', calloutMeta.labelClass)}>
      {calloutMeta.label}
    </span>
  ) : (
    <span className="shrink-0 font-medium text-foreground/80">
      {item.kind === 'group' ? '组合' : item.label}
    </span>
  )
  const isCrossEntry = item.entrySlug !== currentEntrySlug
  const canLocate = Boolean(item.blockId)
  const isRedundantHeadingSection =
    !isCrossEntry &&
    payload.kind === 'heading' &&
    Boolean(item.sectionTitle) &&
    (item.sectionTitle?.trim() === stripInlineMarkdown(payload.zh).trim() ||
      (payload.en ? item.sectionTitle?.trim() === stripInlineMarkdown(payload.en).trim() : false))
  const locateLabel = isCrossEntry
    ? wide && item.sectionTitle
      ? `${item.entryTitle} · ${item.sectionTitle}`
      : item.entryTitle || item.sectionTitle || '原处'
    : isRedundantHeadingSection
      ? '定位原处'
      : item.sectionTitle || '原处'
  const locateTitle = isCrossEntry
    ? `前往「${item.entryTitle}」${item.sectionTitle ? ` · ${item.sectionTitle}` : ''} 定位原处`
    : item.sectionTitle
      ? `定位到「${item.sectionTitle}」`
      : '定位到正文原处'
  const canMoveTop = Boolean(onMoveToTop && index !== undefined && index > 0)
  const canDrag = Boolean(draggable && index !== undefined && (total ?? 1) > 1)
  const showIndexBadge = Boolean(wide && (total ?? 1) > 1 && index !== undefined)

  const dragProps = canDrag && index !== undefined
    ? {
        draggable: true,
        onDragStart: (event: React.DragEvent) => {
          event.dataTransfer.effectAllowed = 'move'
          event.dataTransfer.setData('text/plain', item.id)
          onDragStart?.(index)
        },
        onDragOver: (event: React.DragEvent) => {
          event.preventDefault()
          event.dataTransfer.dropEffect = 'move'
          onDragOver?.(event, index)
        },
        onDrop: (event: React.DragEvent) => {
          event.preventDefault()
          onDrop?.(index)
        },
        onDragEnd: () => onDragEnd?.(),
      }
    : {}

  if (frameless) {
    const multiple = (total ?? 1) > 1
    return (
      <div
        {...dragProps}
        className={cn(
          'group/card relative transition-all',
          multiple ? 'py-2.5 first:pt-0.5 last:pb-0.5' : 'py-0.5',
          isDragging && 'opacity-45',
          isDragOver && 'z-10 rounded-md bg-primary/[0.035]',
        )}
      >
        {isDragOver && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 rounded-md ring-1 ring-inset ring-primary/60"
          />
        )}
        <div
          className={cn(
            'mb-1.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground/85',
            canDrag && 'cursor-grab active:cursor-grabbing',
          )}
        >
          <div className="flex min-w-0 items-center gap-1.5">
            {canDrag && (
              <GripVertical
                className="h-3 w-3 shrink-0 text-muted-foreground/50 transition-colors group-hover/card:text-muted-foreground"
                strokeWidth={1.75}
              />
            )}
            {multiple && index !== undefined && (
              <span className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded bg-foreground/[0.08] px-1 font-mono text-[10px] font-medium tabular-nums text-foreground/75">
                {index + 1}
              </span>
            )}
            {cardLabel}
            {canLocate ? (
              <>
                <span aria-hidden="true" className="shrink-0 text-muted-foreground/45">·</span>
                <button
                  type="button"
                  onClick={() => onLocate(item.id)}
                  title={locateTitle}
                  aria-label={locateTitle}
                  className="group/locate -mx-1 inline-flex min-w-0 cursor-pointer items-center gap-1 rounded px-1 py-0.5 text-left text-[11px] text-muted-foreground/85 transition-colors hover:bg-background/75 hover:text-foreground"
                >
                  {isCrossEntry ? (
                    <ArrowRight
                      className="h-3 w-3 shrink-0 opacity-75 transition-opacity group-hover/locate:opacity-100"
                      strokeWidth={1.75}
                    />
                  ) : (
                    <LocateFixed
                      className="h-2.5 w-2.5 shrink-0 opacity-70 transition-opacity group-hover/locate:opacity-100"
                      strokeWidth={1.75}
                    />
                  )}
                  <span className="truncate">{locateLabel}</span>
                </button>
              </>
            ) : (
              item.sectionTitle && (
                <>
                  <span aria-hidden="true" className="shrink-0 text-muted-foreground/45">·</span>
                  <span title={item.sectionTitle} className="truncate">
                    {item.sectionTitle}
                  </span>
                </>
              )
            )}
          </div>

          <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover/card:opacity-100">
            {canMoveTop && onMoveToTop && (
              <button
                type="button"
                onClick={() => onMoveToTop(item.id)}
                aria-label="置顶"
                title="置顶"
                className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground"
              >
                <ArrowUpToLine className="h-3 w-3" strokeWidth={1.75} />
              </button>
            )}
            <button
              type="button"
              onClick={() => onUnpin(item.id)}
              aria-label="取消钉住"
              title="取消钉住"
              className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground"
            >
              <X className="h-3 w-3" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <PinnedPayloadContent payload={payload} wide={wide} />
      </div>
    )
  }

  return (
    <div
      {...dragProps}
      className={cn(
        'lib-surface group/card overflow-hidden transition-all hover:border-foreground/15',
        wide ? 'rounded-xl px-3.5 pb-3 pt-2.5' : 'rounded-lg px-2.5 pb-2.5 pt-2',
        isDragging && 'opacity-45',
        isDragOver && 'border-primary/60 ring-1 ring-inset ring-primary/45',
      )}
    >
      <div
        className={cn(
          'mb-2 flex items-center justify-between gap-2 text-[11px] text-muted-foreground',
          canDrag && 'cursor-grab active:cursor-grabbing',
        )}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          {canDrag && (
            <GripVertical
              className="h-3 w-3 shrink-0 text-muted-foreground/45 transition-colors group-hover/card:text-muted-foreground"
              strokeWidth={1.75}
            />
          )}
          {showIndexBadge && index !== undefined && (
            <span className="font-mono text-[10.5px] font-medium tabular-nums text-muted-foreground/80">
              {String(index + 1).padStart(2, '0')}
            </span>
          )}
          {cardLabel}
          {canLocate ? (
            <>
              <span aria-hidden="true" className="shrink-0 text-muted-foreground/45">·</span>
              <button
                type="button"
                onClick={() => onLocate(item.id)}
                title={locateTitle}
                aria-label={locateTitle}
                className="group/locate -mx-1 inline-flex min-w-0 cursor-pointer items-center gap-1 rounded px-1 py-0.5 text-left text-[11px] text-muted-foreground/90 transition-colors hover:bg-muted/70 hover:text-foreground"
              >
                {isCrossEntry ? (
                  <ArrowRight
                    className="h-3 w-3 shrink-0 opacity-75 transition-opacity group-hover/locate:opacity-100"
                    strokeWidth={1.75}
                  />
                ) : (
                  <LocateFixed
                    className="h-2.5 w-2.5 shrink-0 opacity-65 transition-opacity group-hover/locate:opacity-100"
                    strokeWidth={1.75}
                  />
                )}
                <span className="truncate">{locateLabel}</span>
              </button>
            </>
          ) : (
            item.sectionTitle && !isRedundantHeadingSection && (
              <>
                <span aria-hidden="true" className="shrink-0 text-muted-foreground/45">·</span>
                <span
                  title={item.sectionTitle}
                  className="truncate text-[11px] text-muted-foreground/85"
                >
                  {item.sectionTitle}
                </span>
              </>
            )
          )}
        </div>

        <div
          className={cn(
            'flex shrink-0 items-center gap-0.5',
            wide && 'opacity-75 transition-opacity duration-150 sm:opacity-50 sm:group-hover/card:opacity-100',
          )}
        >
          {canMoveTop && onMoveToTop && (
            <button
              type="button"
              onClick={() => onMoveToTop(item.id)}
              aria-label="置顶"
              title="置顶"
              className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted/75 hover:text-foreground"
            >
              <ArrowUpToLine className="h-3 w-3" strokeWidth={1.75} />
            </button>
          )}
          <button
            type="button"
            onClick={() => onUnpin(item.id)}
            aria-label="取消钉住"
            title="取消钉住"
            className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted/75 hover:text-foreground"
          >
            <X className="h-3 w-3" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      <PinnedPayloadContent payload={payload} wide={wide} />
    </div>
  )
}

interface PinnedReferenceListProps {
  variant?: 'sidebar' | 'floating' | 'mobile'
  className?: string
}

export function PinnedReferenceList({
  variant = 'sidebar',
  className,
}: PinnedReferenceListProps) {
  const pinnedCtx = useOptionalPinnedBlocks()
  const [confirmClear, setConfirmClear] = React.useState(false)
  const [dragIndex, setDragIndex] = React.useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = React.useState<number | null>(null)
  const confirmTimerRef = React.useRef<number | null>(null)

  React.useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current)
      }
    }
  }, [])

  React.useEffect(() => {
    if ((pinnedCtx?.items.length ?? 0) === 0) {
      setConfirmClear(false)
    }
  }, [pinnedCtx?.items.length])

  if (!pinnedCtx) return null

  const {
    scope,
    currentEntrySlug,
    items,
    unpin,
    moveToTop,
    reorderItems,
    clearAll,
    locateBlock,
    marqueeActive,
    setMarqueeActive,
    floatingOpen,
    setFloatingOpen,
    storageStats,
    storageFull,
    setManagerOpen,
  } = pinnedCtx

  const showStorageAlert = storageFull || storageStats.isNearLimit
  const storageAlertBanner = showStorageAlert ? (
    <div
      className={cn(
        'mb-2.5 flex shrink-0 items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug',
        storageFull
          ? 'border-red-500/25 bg-red-500/[0.06] text-red-700 dark:text-red-300'
          : 'border-amber-500/25 bg-amber-500/[0.06] text-amber-800 dark:text-amber-300',
      )}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <AlertTriangle className="h-3 w-3 shrink-0" strokeWidth={1.8} />
        <span className="truncate">
          {storageFull
            ? '本地存储已满，当前未保存'
            : `本地钉住占用较高 (${formatStorageBytes(storageStats.pinnedBytes)})`}
        </span>
      </span>
      <button
        type="button"
        onClick={() => setManagerOpen(true)}
        className="shrink-0 font-medium underline underline-offset-2 transition-opacity hover:opacity-80"
      >
        去清理
      </button>
    </div>
  ) : null

  const handleDragStart = (idx: number) => {
    setDragIndex(idx)
    setDragOverIndex(idx)
  }

  const handleDragOver = (_event: React.DragEvent, idx: number) => {
    if (dragIndex === null) return
    if (dragOverIndex !== idx) {
      setDragOverIndex(idx)
    }
  }

  const handleDrop = (targetIdx: number) => {
    if (dragIndex !== null && dragIndex !== targetIdx) {
      reorderItems(dragIndex, targetIdx)
    }
    setDragIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDragIndex(null)
    setDragOverIndex(null)
  }

  const handleClearClick = () => {
    if (!confirmClear) {
      setConfirmClear(true)
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current)
      }
      confirmTimerRef.current = window.setTimeout(() => {
        setConfirmClear(false)
        confirmTimerRef.current = null
      }, 3000)
      return
    }
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current)
      confirmTimerRef.current = null
    }
    setConfirmClear(false)
    clearAll()
  }

  const isWide = variant === 'floating' || variant === 'mobile'

  if (variant !== 'sidebar') {
    if (items.length === 0) return null
    const isFloating = variant === 'floating'
    return (
      <div className={cn('flex min-h-0 flex-col', className)}>
        {storageAlertBanner}
        <div
          className={cn(
            'lib-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain',
            isFloating ? 'space-y-3 pb-1 pr-0.5' : 'space-y-2.5 px-3 py-2.5 sm:px-6',
            dragIndex !== null && '[&_iframe]:pointer-events-none',
          )}
        >
          {items.map((item, idx) => (
            <PinnedBlockCard
              key={item.id}
              item={item}
              currentEntrySlug={currentEntrySlug}
              index={idx}
              total={items.length}
              wide={isWide}
              frameless={false}
              draggable={isFloating}
              isDragging={dragIndex === idx}
              isDragOver={dragOverIndex === idx && dragIndex !== idx}
              onDragStart={handleDragStart}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              onDragEnd={handleDragEnd}
              onMoveToTop={moveToTop}
              onLocate={locateBlock}
              onUnpin={unpin}
            />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      {storageAlertBanner}
      <div className="lib-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5">
        {items.length === 0 ? (
          <p className="py-3 text-xs leading-relaxed text-muted-foreground/80">
            点击图钉、划选文字，或按{' '}
            <kbd className="rounded border border-border/80 bg-muted/55 px-1 py-[1px] font-mono text-[10px] text-foreground/75">
              P
            </kbd>{' '}
            框选区块固定在此对照。
          </p>
        ) : (
          <div className={cn('space-y-2.5 pb-1', dragIndex !== null && '[&_iframe]:pointer-events-none')}>
            {items.map((item, idx) => (
              <PinnedBlockCard
                key={item.id}
                item={item}
                currentEntrySlug={currentEntrySlug}
                index={idx}
                total={items.length}
                wide={false}
                draggable
                isDragging={dragIndex === idx}
                isDragOver={dragOverIndex === idx && dragIndex !== idx}
                onDragStart={handleDragStart}
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                onDragEnd={handleDragEnd}
                onMoveToTop={moveToTop}
                onLocate={locateBlock}
                onUnpin={unpin}
              />
            ))}
          </div>
        )}
      </div>

      <div className="mt-2 flex h-6 shrink-0 items-center justify-between gap-2 border-t border-border/80 pt-2.5 text-[11px] text-muted-foreground box-content">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMarqueeActive((active) => !active)}
            title="在正文上拖拽矩形框钉住多个区块 (快捷键 P)"
            className={cn(
              'inline-flex h-6 items-center gap-1 transition-colors',
              marqueeActive
                ? 'font-medium text-primary'
                : 'hover:text-foreground',
            )}
          >
            <SquareDashedMousePointer className="h-3 w-3" strokeWidth={1.75} />
            <span>{marqueeActive ? '框选中' : '框选'}</span>
            <kbd className="rounded border border-border bg-muted/70 px-1 py-[1px] font-mono text-[9.5px] leading-none text-muted-foreground shadow-[0_1px_0_hsl(var(--border))]">
              P
            </kbd>
          </button>

          {items.length > 0 && (
            <button
              type="button"
              onClick={() => setFloatingOpen((open) => !open)}
              className="inline-flex h-6 items-center gap-1 transition-colors hover:text-foreground"
            >
              {floatingOpen ? (
                <Minimize2 className="h-3 w-3" strokeWidth={1.75} />
              ) : (
                <Maximize2 className="h-3 w-3" strokeWidth={1.75} />
              )}
              <span>{floatingOpen ? '收起' : '浮窗'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {(storageStats.scopeCount > 0 || storageFull) && (
            <button
              type="button"
              onClick={() => setManagerOpen(true)}
              title={`管理本地钉住记录（${storageStats.scopeCount} 个专题/文章，${formatStorageBytes(storageStats.pinnedBytes)}）`}
              aria-label="管理本地钉住存储"
              className={cn(
                'inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors',
                storageFull
                  ? 'text-red-600 hover:bg-red-500/10 dark:text-red-400'
                  : storageStats.isNearLimit
                    ? 'text-amber-600 hover:bg-amber-500/10 dark:text-amber-400'
                    : 'hover:bg-muted/70 hover:text-foreground',
              )}
            >
              <HardDrive className="h-3 w-3" strokeWidth={1.75} />
            </button>
          )}

          {items.length > 0 && (
            <button
              type="button"
              onClick={handleClearClick}
              title={
                scope === 'series'
                  ? confirmClear
                    ? '再次点击确认清空本专题全部钉住内容'
                    : '清空本专题全部钉住内容'
                  : confirmClear
                    ? '再次点击确认清空全部'
                    : '清空全部'
              }
              className={cn(
                'inline-flex h-6 items-center gap-1 rounded-md transition-colors',
                confirmClear
                  ? 'bg-red-500/10 px-1.5 font-medium text-red-600 dark:text-red-400'
                  : 'hover:text-foreground',
              )}
            >
              <Trash2 className="h-3 w-3" strokeWidth={1.75} />
              <span>{confirmClear ? '确认清空' : '清空'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
