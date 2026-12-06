'use client'

import * as React from 'react'

interface MathBlockViewProps {
  latex: string
  caption?: string | null
}

export function MathBlockView({ latex, caption }: MathBlockViewProps) {
  const [mathHtml, setMathHtml] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!latex) return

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
  }, [latex])

  return (
    <figure className="my-6 overflow-hidden rounded-xl border border-border/80 bg-muted/25 px-4 py-5">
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
