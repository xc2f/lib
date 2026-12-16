'use client'

import * as React from 'react'

interface MathBlockViewProps {
  latex: string
  caption?: string | null
}

export function MathBlockView({ latex, caption }: MathBlockViewProps) {
  const [mathHtml, setMathHtml] = React.useState<string | null>(null)
  const [shouldRender, setShouldRender] = React.useState(false)
  const figureRef = React.useRef<HTMLElement | null>(null)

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
      className="my-5 overflow-hidden rounded-xl border border-border/80 bg-muted/25 px-3 py-4 sm:my-6 sm:px-4 sm:py-5"
    >
      {mathHtml ? (
        <div
          className="overflow-x-auto text-center"
          dangerouslySetInnerHTML={{ __html: mathHtml }}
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
