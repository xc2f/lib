'use client'

import { ArrowUp } from 'lucide-react'
import * as React from 'react'

import { cn } from '@/lib/utils'

const SHOW_AFTER_PX = 400

export function BackToTop() {
  const [visible, setVisible] = React.useState(false)
  const buttonRef = React.useRef<HTMLButtonElement>(null)

  React.useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > SHOW_AFTER_PX)
    }

    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  React.useEffect(() => {
    if (!visible && document.activeElement === buttonRef.current) {
      buttonRef.current?.blur()
    }
  }, [visible])

  const scrollToTop = () => {
    buttonRef.current?.blur()
    window.dispatchEvent(
      new CustomEvent('lib:record-jump-origin', { detail: { expectedNextY: 0 } }),
    )
    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' })
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={scrollToTop}
      aria-label="回到顶部"
      title="回到顶部"
      inert={!visible}
      tabIndex={visible ? 0 : -1}
      className={cn(
        'lib-back-to-top lib-surface-popover lib-print-hidden group fixed bottom-[calc(1.5rem+var(--lib-dock-offset,0px))] right-4 z-30 inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground transition-[bottom,opacity,transform,color,border-color,box-shadow] duration-200 hover:border-foreground/15 hover:text-foreground active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:right-8 lg:bottom-[calc(2rem+var(--lib-dock-offset,0px))]',
        visible
          ? 'translate-y-0 opacity-100'
          : 'pointer-events-none translate-y-2 opacity-0',
      )}
    >
      <ArrowUp
        className="h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5"
        strokeWidth={1.85}
      />
    </button>
  )
}
