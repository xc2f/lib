'use client'

import * as React from 'react'

interface ChapterSummaryPreviewProps {
  text: string
}

const HOVER_DELAY_MS = 160

export function ChapterSummaryPreview({ text }: ChapterSummaryPreviewProps) {
  const pRef = React.useRef<HTMLParagraphElement>(null)
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const [open, setOpen] = React.useState(false)
  const [placeAbove, setPlaceAbove] = React.useState(false)

  const clearTimer = React.useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  React.useEffect(() => clearTimer, [clearTimer])

  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return
    const el = pRef.current
    if (!el) return

    const isTruncated =
      el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1
    if (!isTruncated) return

    clearTimer()
    timerRef.current = setTimeout(() => {
      const rect = el.getBoundingClientRect()
      setPlaceAbove(window.innerHeight - rect.bottom < 140)
      setOpen(true)
    }, HOVER_DELAY_MS)
  }

  const handlePointerLeave = () => {
    clearTimer()
    setOpen(false)
  }

  return (
    <div
      className="relative mt-1"
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
    >
      <p
        ref={pRef}
        className="line-clamp-1 text-[12.5px] leading-[1.6] text-muted-foreground/80"
      >
        {text}
      </p>

      {open && (
        <div
          role="tooltip"
          className={`pointer-events-none absolute left-0 z-30 w-full max-w-xl rounded-lg border border-border/80 bg-background/95 px-3.5 py-2.5 text-[13px] leading-[1.65] text-foreground/90 shadow-[0_10px_28px_-8px_rgba(0,0,0,0.14),0_2px_8px_-2px_rgba(0,0,0,0.06)] backdrop-blur-md animate-in fade-in-0 zoom-in-[0.98] duration-150 dark:bg-card/95 dark:shadow-[0_14px_34px_-8px_rgba(0,0,0,0.58)] ${
            placeAbove ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          {text}
        </div>
      )}
    </div>
  )
}
