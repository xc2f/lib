'use client'

import { Pin } from 'lucide-react'
import * as React from 'react'

import { useOptionalPinnedBlocks } from '@/components/reader/PinnedBlocksProvider'
import { cn } from '@/lib/utils'

interface MathBlockViewProps {
  blockId?: string
  latex: string
  caption?: string | null
}

export function MathBlockView({ blockId, latex, caption }: MathBlockViewProps) {
  const pinnedCtx = useOptionalPinnedBlocks()
  const [mathHtml, setMathHtml] = React.useState<string | null>(null)
  const [shouldRender, setShouldRender] = React.useState(false)
  const figureRef = React.useRef<HTMLElement | null>(null)

  const pinned = Boolean(blockId && pinnedCtx?.isPinned(blockId))
  const mathMarkup = React.useMemo(
    () => (mathHtml ? { __html: mathHtml } : null),
    [mathHtml],
  )

  const handleTogglePin = () => {
    if (!blockId || !pinnedCtx) return
    pinnedCtx.togglePin({
      blockId,
      kind: 'math',
      label: '公式',
      payload: {
        kind: 'math',
        latex,
        caption,
      },
    })
  }

  React.useEffect(() => {
    if (shouldRender || !latex) return
    const el = figureRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldRender(true)
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShouldRender(true)
          observer.disconnect()
        }
      },
      { rootMargin: '400px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [shouldRender, latex])

  React.useEffect(() => {
    if (!shouldRender || !latex) return

    let cancelled = false
    void import('@/lib/katex')
      .then(({ renderMathBlock }) => {
        if (!cancelled) {
          setMathHtml(renderMathBlock(latex))
        }
      })
      .catch(() => {
        // Keep raw LaTeX fallback on error
      })

    return () => {
      cancelled = true
    }
  }, [shouldRender, latex])

  return (
    <figure
      ref={figureRef}
      data-block-id={blockId}
      className="group relative my-5 scroll-mt-28 overflow-hidden rounded-xl border border-border/80 bg-muted/25 px-3 py-4 sm:my-6 sm:px-4 sm:py-5"
    >
      {blockId && pinnedCtx && (
        <button
          type="button"
          onClick={handleTogglePin}
          aria-pressed={pinned}
          aria-label={pinned ? '取消钉住公式' : '钉住公式以便对照'}
          title={pinned ? '取消钉住' : '钉住对照'}
          className={cn(
            'absolute right-2.5 top-2.5 inline-flex h-7 w-7 items-center justify-center rounded-md border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
            pinned
              ? 'border-primary/35 bg-primary/[0.08] text-primary opacity-100'
              : 'border-border/60 bg-background/80 text-muted-foreground/80 opacity-75 hover:border-primary/35 hover:bg-primary/[0.05] hover:text-primary focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100',
          )}
        >
          <Pin aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.7} />
        </button>
      )}
      {mathMarkup ? (
        <div
          className="overflow-x-auto text-center"
          dangerouslySetInnerHTML={mathMarkup}
        />
      ) : (
        <div className="overflow-x-auto py-1 text-center font-mono text-sm text-muted-foreground">
          {latex.trim()}
        </div>
      )}
      {caption && (
        <figcaption className="mt-3 text-center text-xs text-muted-foreground">
          {caption}
        </figcaption>
      )}
    </figure>
  )
}
