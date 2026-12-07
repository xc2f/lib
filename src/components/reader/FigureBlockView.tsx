'use client'

import { Maximize2, X } from 'lucide-react'
import * as React from 'react'

interface FigureBlockViewProps {
  src: string
  alt: string
  caption?: string | null
  width?: number | null
  height?: number | null
}

export function FigureBlockView({
  src,
  alt,
  caption,
  width,
  height,
}: FigureBlockViewProps) {
  const [zoomed, setZoomed] = React.useState(false)

  React.useEffect(() => {
    if (!zoomed) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomed(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [zoomed])

  return (
    <>
      <figure className="my-7 overflow-hidden rounded-xl border border-border bg-muted/20">
        <div className="group relative flex items-center justify-center bg-background/50 p-2 sm:p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt}
            width={width ?? undefined}
            height={height ?? undefined}
            loading="lazy"
            decoding="async"
            onClick={() => setZoomed(true)}
            className="max-h-[540px] w-auto cursor-zoom-in rounded-lg object-contain"
          />
          <button
            type="button"
            onClick={() => setZoomed(true)}
            aria-label="放大查看图片"
            className="absolute right-4 top-4 rounded-md border border-border/80 bg-background/90 p-1.5 text-muted-foreground opacity-0 shadow-sm transition-opacity hover:text-foreground group-hover:opacity-100"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
        {caption && (
          <figcaption className="border-t border-border/60 px-4 py-2.5 text-center text-xs text-muted-foreground">
            {caption}
          </figcaption>
        )}
      </figure>

      {zoomed && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomed(false)}
          className="animate-in fade-in-0 duration-150 fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/85 p-4 backdrop-blur-sm"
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
            onClick={(e) => e.stopPropagation()}
            className="max-h-[84vh] max-w-[92vw] rounded-lg object-contain shadow-2xl"
          />
          {caption && (
            <p
              onClick={(e) => e.stopPropagation()}
              className="max-w-2xl text-center text-xs leading-relaxed text-white/75"
            >
              {caption}
            </p>
          )}
        </div>
      )}
    </>
  )
}
