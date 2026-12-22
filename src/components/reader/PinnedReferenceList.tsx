'use client'

import {
  ArrowUpToLine,
  Check,
  Copy,
  GripVertical,
  LocateFixed,
  Maximize2,
  Minimize2,
  SquareDashedMousePointer,
  Trash2,
  X,
} from 'lucide-react'
import * as React from 'react'

import { useBilingualMode } from '@/components/bilingual/BilingualProvider'
import { InlineMarkdown } from '@/components/reader/InlineMarkdown'
import {
  type PinnedBlockItem,
  useOptionalPinnedBlocks,
} from '@/components/reader/PinnedBlocksProvider'
import { cn } from '@/lib/utils'

function PinnedMathPreview({
  latex,
  caption,
}: {
  latex: string
  caption?: string | null
}) {
  const [mathHtml, setMathHtml] = React.useState<string | null>(null)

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

  return (
    <div className="space-y-1.5">
      {mathHtml ? (
        <div
          className="lib-scrollbar overflow-x-auto py-1 text-center text-[0.92em]"
          dangerouslySetInnerHTML={{ __html: mathHtml }}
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
  caption,
  wide,
}: {
  rawCode: string
  language: string
  filename?: string | null
  caption?: string | null
  wide?: boolean
}) {
  const [highlightedHtml, setHighlightedHtml] = React.useState<string | null>(null)
  const [copied, setCopied] = React.useState(false)

  React.useEffect(() => {
    let cancelled = false
    void import('@/lib/shiki')
      .then(({ highlightCode }) => highlightCode(rawCode, language))
      .then((rendered) => {
        if (!cancelled) setHighlightedHtml(rendered)
      })
      .catch(() => {
        // Keep plain fallback
      })
    return () => {
      cancelled = true
    }
  }, [rawCode, language])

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
      <div className="relative overflow-hidden rounded-lg border border-border/65 bg-background/80">
        <div className="flex items-center justify-between gap-2 border-b border-border/50 bg-muted/30 px-2.5 py-1 text-[11px] text-muted-foreground">
          <span className="truncate font-mono">
            {filename || language || 'Code'}
          </span>
          <button
            type="button"
            onClick={handleCopy}
            aria-label="复制代码"
            className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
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

        <div className="lib-scrollbar overflow-x-auto">
          {highlightedHtml ? (
            <div
              className="shiki-wrapper [&_.shiki]:!px-3 [&_.shiki]:!py-2.5 [&_.shiki]:!text-[11.5px] [&_.shiki]:!leading-[1.6]"
              dangerouslySetInnerHTML={{ __html: highlightedHtml }}
            />
          ) : (
            <pre className="m-0 overflow-x-auto px-3 py-2.5 font-mono text-[11.5px] leading-[1.6] text-foreground/90">
              <code>{rawCode}</code>
            </pre>
          )}
        </div>
      </div>
      {caption && (
        <div className="text-[11px] leading-snug text-muted-foreground">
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

  return (
    <>
      <div className="space-y-1.5">
        <div className="group/fig relative flex items-center justify-center overflow-hidden rounded-lg border border-border/60 bg-background/60 p-1.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            onClick={() => setZoomed(true)}
            className={cn(
              'w-auto cursor-zoom-in rounded object-contain',
              wide ? 'max-h-[38vh]' : 'max-h-40',
            )}
          />
          <button
            type="button"
            onClick={() => setZoomed(true)}
            aria-label="放大查看图片"
            className="absolute right-2 top-2 rounded border border-border/75 bg-background/90 p-1 text-muted-foreground opacity-0 transition-opacity hover:text-foreground group-hover/fig:opacity-100"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
        </div>
        {(captionText || secondaryCaptionText) && (
          <div className="text-center text-[11px] leading-snug text-muted-foreground">
            {captionText && <div>{captionText}</div>}
            {secondaryCaptionText && (
              <div className="mt-0.5 text-muted-foreground/75">{secondaryCaptionText}</div>
            )}
          </div>
        )}
      </div>

      {zoomed && (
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
            className="max-h-[84vh] max-w-[92vw] rounded-lg object-contain shadow-2xl"
          />
          {captionText && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-2xl text-center text-xs leading-relaxed text-white/80"
            >
              {captionText}
            </div>
          )}
        </div>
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

  const primary = englishFirst && hasEn ? en! : zh
  const secondary = showBoth ? (englishFirst ? zh : en!) : null

  return (
    <div className="space-y-2">
      <InlineMarkdown
        content={primary}
        className="text-[12.5px] leading-[1.7] text-foreground/90 [&_.bi-prose]:text-[12.5px] [&_.bi-prose_p]:my-1 [&_.bi-prose_p:first-child]:mt-0 [&_.bi-prose_p:last-child]:mb-0"
      />
      {secondary && (
        <div className="border-t border-border/50 pt-1.5">
          <InlineMarkdown
            content={secondary}
            className="text-[11.5px] leading-[1.65] text-muted-foreground [&_.bi-prose]:text-[11.5px] [&_.bi-prose_p]:my-1 [&_.bi-prose_p:first-child]:mt-0 [&_.bi-prose_p:last-child]:mb-0"
          />
        </div>
      )}
      {translatorNote && translatorNote.trim() && (
        <div className="rounded-r border-l border-foreground/25 bg-muted/30 px-2.5 py-1.5 text-[11.5px] leading-[1.6] text-muted-foreground">
          <span className="mr-1 font-medium text-foreground/80">译者注：</span>
          <InlineMarkdown
            content={translatorNote}
            className="inline [&_.bi-prose]:inline [&_.bi-prose>p]:inline"
          />
        </div>
      )}
    </div>
  )
}

function PinnedExcerptPreview({ text }: { text: string }) {
  return (
    <div className="border-l-2 border-primary/35 pl-2.5 text-[12.5px] leading-[1.7] text-foreground/90 whitespace-pre-wrap break-words">
      {text}
    </div>
  )
}

function PinnedHeadingPreview({
  zh,
  en,
}: {
  zh: string
  en?: string | null
}) {
  const { mode } = useBilingualMode()
  const hasEn = Boolean(en && en.trim())
  const englishFirst = mode === 'en' || mode === 'en-zh'
  const showBoth = hasEn && (mode === 'en-zh' || mode === 'zh-en')
  const primary = englishFirst && hasEn ? en! : zh
  const secondary = showBoth ? (englishFirst ? zh : en!) : null

  return (
    <div className="space-y-0.5">
      <div className="text-[13px] font-semibold leading-snug text-foreground">
        <InlineMarkdown content={primary} inline />
      </div>
      {secondary && (
        <div className="text-[11px] leading-snug text-muted-foreground">
          <InlineMarkdown content={secondary} inline />
        </div>
      )}
    </div>
  )
}

function PinnedPayloadContent({
  payload,
  wide = false,
}: {
  payload: PinnedBlockItem['payload']
  wide?: boolean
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
        caption={payload.caption}
        wide={wide}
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
  if (payload.kind === 'callout' || payload.kind === 'paragraph') {
    return (
      <PinnedTextPreview
        zh={payload.zh}
        en={payload.en}
        translatorNote={payload.kind === 'paragraph' ? payload.translatorNote : undefined}
      />
    )
  }
  if (payload.kind === 'excerpt') {
    return <PinnedExcerptPreview text={payload.text} />
  }
  if (payload.kind === 'heading') {
    return <PinnedHeadingPreview zh={payload.zh} en={payload.en} />
  }
  if (payload.kind === 'group') {
    return (
      <div className="space-y-2.5">
        {payload.blocks.map((child, idx) => (
          <div key={`${child.blockId}-${idx}`}>
            <PinnedPayloadContent payload={child.payload} wide={wide} />
          </div>
        ))}
      </div>
    )
  }
  return null
}

function PinnedBlockCard({
  item,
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
  const canMoveTop = Boolean(onMoveToTop && index !== undefined && index > 0)
  const canDrag = Boolean(draggable && index !== undefined && (total ?? 1) > 1)

  const dragProps = canDrag && index !== undefined
    ? {
        draggable: true,
        onDragStart: (event: React.DragEvent) => {
          event.dataTransfer.effectAllowed = 'move'
          event.dataTransfer.setData('text/plain', item.blockId)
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
          'group/card transition-all',
          multiple
            ? 'rounded-lg bg-muted/35 px-3 py-2.5 dark:bg-muted/25'
            : 'py-0.5',
          isDragging && 'opacity-45',
          isDragOver && 'ring-1.5 ring-primary/60',
        )}
      >
        <div
          className={cn(
            'mb-2 flex items-center justify-between gap-2 text-[11px] text-muted-foreground/85',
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
            <span className="shrink-0 font-medium text-foreground/80">
              {item.label}
            </span>
            {item.sectionTitle && (
              <>
                <span className="text-border">·</span>
                <span title={item.sectionTitle} className="truncate">
                  {item.sectionTitle}
                </span>
              </>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover/card:opacity-100">
            {canMoveTop && onMoveToTop && (
              <button
                type="button"
                onClick={() => onMoveToTop(item.blockId)}
                aria-label="置顶"
                title="置顶"
                className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground"
              >
                <ArrowUpToLine className="h-3 w-3" strokeWidth={1.75} />
              </button>
            )}
            <button
              type="button"
              onClick={() => onLocate(item.blockId)}
              aria-label="定位到正文原处"
              title="定位到正文原处"
              className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground"
            >
              <LocateFixed className="h-3 w-3" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => onUnpin(item.blockId)}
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
        'group/card rounded-lg border border-border/75 bg-card/85 transition-all hover:border-border',
        isDragging && 'opacity-45',
        isDragOver && 'border-primary/60 ring-1 ring-primary/40',
      )}
    >
      <div
        className={cn(
          'flex items-center justify-between gap-2 border-b border-border/50 px-2.5 py-1.5',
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
          <span className="shrink-0 rounded bg-muted/80 px-1.5 py-0.5 text-[10.5px] font-medium leading-none text-foreground/80">
            {item.label}
          </span>
          {item.sectionTitle && (
            <span
              title={item.sectionTitle}
              className="truncate text-[11px] text-muted-foreground/85"
            >
              {item.sectionTitle}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          {canMoveTop && onMoveToTop && (
            <button
              type="button"
              onClick={() => onMoveToTop(item.blockId)}
              aria-label="置顶"
              title="置顶"
              className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
            >
              <ArrowUpToLine className="h-3 w-3" strokeWidth={1.75} />
            </button>
          )}
          <button
            type="button"
            onClick={() => onLocate(item.blockId)}
            aria-label="定位到正文原处"
            title="定位到正文原处"
            className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
          >
            <LocateFixed className="h-3 w-3" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => onUnpin(item.blockId)}
            aria-label="取消钉住"
            title="取消钉住"
            className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      <div className="p-2.5">
        <PinnedPayloadContent payload={payload} wide={wide} />
      </div>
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
  } = pinnedCtx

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
        <div
          className={cn(
            'lib-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5',
            isFloating ? 'space-y-3' : 'space-y-2.5',
          )}
        >
          {items.map((item, idx) => (
            <PinnedBlockCard
              key={item.blockId}
              item={item}
              index={idx}
              total={items.length}
              wide={isWide}
              frameless={isFloating}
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
      <div className="lib-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5">
        {items.length === 0 ? (
          <p className="py-3 text-xs leading-relaxed text-muted-foreground/80">
            点击正文图钉、划选文字，或按{' '}
            <kbd className="rounded border border-border/80 bg-muted/55 px-1 py-[1px] font-mono text-[10px] text-foreground/75">
              P
            </kbd>{' '}
            框选多个区块固定在此处。
          </p>
        ) : (
          <div className="space-y-2.5 pb-1">
            {items.map((item, idx) => (
              <PinnedBlockCard
                key={item.blockId}
                item={item}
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

      <div className="mt-2 flex h-6 shrink-0 items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground box-content">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMarqueeActive((active) => !active)}
            title="在正文上拖拽矩形框打包多个区块 (快捷键 P)"
            className={cn(
              'inline-flex h-6 items-center gap-1 transition-colors',
              marqueeActive
                ? 'font-medium text-primary'
                : 'hover:text-foreground',
            )}
          >
            <SquareDashedMousePointer className="h-3 w-3" strokeWidth={1.75} />
            <span>{marqueeActive ? '框选中' : '框选'}</span>
            <kbd className="rounded border border-border/75 bg-muted/55 px-1 py-[1px] font-mono text-[9.5px] leading-none text-muted-foreground">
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

        {items.length > 0 && (
          <button
            type="button"
            onClick={handleClearClick}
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
  )
}
