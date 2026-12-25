'use client'

import { Check, Copy, Pin, Sigma } from 'lucide-react'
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
  const [copied, setCopied] = React.useState(false)
  const copyTimerRef = React.useRef<number | null>(null)
  const figureRef = React.useRef<HTMLElement | null>(null)

  const pinned = Boolean(blockId && pinnedCtx?.isPinned(blockId))
  const mathMarkup = React.useMemo(
    () => (mathHtml ? { __html: mathHtml } : null),
    [mathHtml],
  )

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const handleCopyLatex = async () => {
    const text = latex.trim()
    if (!text) return
    let ok = false
    try {
      await navigator.clipboard.writeText(text)
      ok = true
    } catch {
      try {
        const textarea = document.createElement('textarea')
        textarea.value = text
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        ok = document.execCommand('copy')
        document.body.removeChild(textarea)
      } catch {
        ok = false
      }
    }
    if (ok) {
      setCopied(true)
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false)
        copyTimerRef.current = null
      }, 1800)
    }
  }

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
    const onPreparePrint = () => {
      setShouldRender(true)
      observer.disconnect()
    }
    window.addEventListener('beforeprint', onPreparePrint)
    window.addEventListener('lib:prepare-print', onPreparePrint)
    return () => {
      observer.disconnect()
      window.removeEventListener('beforeprint', onPreparePrint)
      window.removeEventListener('lib:prepare-print', onPreparePrint)
    }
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
      className="my-6 scroll-mt-28 overflow-hidden rounded-xl bg-card ring-1 ring-border/75"
    >
      <div className="lib-print-hidden flex items-center justify-between gap-2 border-b border-border/50 bg-muted/35 px-3.5 py-2 text-xs sm:px-4">
        <div className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
          <Sigma className="h-3.5 w-3.5 shrink-0 opacity-75" strokeWidth={1.65} />
          <span className="text-[11.5px] font-medium">公式</span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {blockId && pinnedCtx && (
            <button
              type="button"
              onClick={handleTogglePin}
              aria-pressed={pinned}
              aria-label={pinned ? '取消钉住公式' : '钉住公式以便对照'}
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

          <button
            type="button"
            onClick={() => void handleCopyLatex()}
            aria-label={copied ? '已复制 LaTeX 公式' : '复制 LaTeX 公式'}
            title={copied ? '已复制 LaTeX' : '复制 LaTeX'}
            className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.8} />
                <span className="text-emerald-600 dark:text-emerald-400">已复制</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" strokeWidth={1.65} />
                <span>复制</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="px-3 py-4 sm:px-4 sm:py-5">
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
      </div>

      {caption && (
        <figcaption className="border-t border-border/60 bg-muted/30 px-3.5 py-2 text-xs text-muted-foreground sm:px-4">
          {caption}
        </figcaption>
      )}
    </figure>
  )
}
