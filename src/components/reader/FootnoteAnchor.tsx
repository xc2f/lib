'use client'

import { ArrowRight, X } from 'lucide-react'
import * as React from 'react'
import { createPortal } from 'react-dom'

import { useBilingualMode } from '@/components/bilingual/BilingualProvider'
import { cn } from '@/lib/utils'

export interface FootnotePreviewEntry {
  id: string
  number: number
  zh?: string
  en?: string
}

interface PopoverPosition {
  top: number
  left: number
  placement: 'bottom' | 'top'
}

interface ActiveFootnoteState {
  id: string
  number: number | string
  anchorEl: HTMLElement
  openedAt: number
  pos: PopoverPosition
}

function measureFootnotePosition(
  anchorEl: HTMLElement,
  estimatedHeight = 160,
): PopoverPosition | null {
  if (!anchorEl.isConnected) return null
  const rect = anchorEl.getBoundingClientRect()
  if (rect.width === 0 && rect.height === 0) return null
  if (rect.bottom < 56 || rect.top > window.innerHeight - 24) return null

  const margin = 12
  const popWidth = Math.min(352, window.innerWidth - margin * 2)
  const supEl = anchorEl.closest('sup')
  const hostEl = supEl?.parentElement
  const hostFontSize = hostEl
    ? parseFloat(window.getComputedStyle(hostEl).fontSize) || 16
    : 16
  const lineBottom = rect.bottom + Math.round(hostFontSize * 0.48)
  const spaceBelow = window.innerHeight - lineBottom - margin
  const spaceAbove = rect.top - 68
  const placement: 'bottom' | 'top' =
    spaceBelow >= estimatedHeight + 10 || spaceBelow >= spaceAbove
      ? 'bottom'
      : 'top'

  const idealLeft = rect.left + rect.width / 2 - popWidth / 2
  const left = Math.max(
    margin,
    Math.min(idealLeft, window.innerWidth - popWidth - margin),
  )
  const top = placement === 'bottom' ? lineBottom + 8 : Math.max(68, rect.top - 8)

  return { top, left, placement }
}

interface FootnotePreviewContextValue {
  activeId: string | null
  hasEntry: (id: string) => boolean
  toggleFootnote: (id: string, number: number | string, anchorEl: HTMLElement) => void
  closeFootnote: () => void
}

const FootnotePreviewContext =
  React.createContext<FootnotePreviewContextValue | null>(null)

const FootnoteSecondaryContext = React.createContext(false)

export function FootnoteSecondaryScope({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <FootnoteSecondaryContext.Provider value={true}>
      {children}
    </FootnoteSecondaryContext.Provider>
  )
}

function flashElement(
  el: HTMLElement,
  className: 'lib-term-locate-flash' | 'lib-fnref-locate-flash' = 'lib-term-locate-flash',
) {
  el.classList.remove(className)
  void el.offsetWidth
  el.classList.add(className)
  window.setTimeout(() => {
    el.classList.remove(className)
  }, 2900)
}

function jumpToElementWithOrigin(
  targetId: string,
  highlight: boolean | 'inline' = false,
) {
  const target = document.getElementById(targetId)
  if (!target) return

  const expectedNextY = Math.max(
    0,
    Math.round(target.getBoundingClientRect().top + window.scrollY - 96),
  )
  window.dispatchEvent(
    new CustomEvent('lib:record-jump-origin', {
      detail: { expectedNextY },
    }),
  )

  target.scrollIntoView({ behavior: 'instant', block: 'start' })
  if (highlight) {
    flashElement(
      target,
      highlight === 'inline' ? 'lib-fnref-locate-flash' : 'lib-term-locate-flash',
    )
  }
  try {
    window.history.replaceState(null, '', `#${targetId}`)
  } catch {
    // Ignore history errors
  }
}

interface FootnotePreviewProviderProps {
  entries: Record<string, FootnotePreviewEntry>
  renderBody: (content: string) => React.ReactNode
  children: React.ReactNode
}

export function FootnotePreviewProvider({
  entries,
  renderBody,
  children,
}: FootnotePreviewProviderProps) {
  const { mode } = useBilingualMode()
  const [active, setActive] = React.useState<ActiveFootnoteState | null>(null)
  const popoverRef = React.useRef<HTMLDivElement | null>(null)

  const closeFootnote = React.useCallback(() => {
    setActive(null)
  }, [])

  const hasEntry = React.useCallback(
    (id: string) => Boolean(entries[id]),
    [entries],
  )

  const toggleFootnote = React.useCallback(
    (id: string, number: number | string, anchorEl: HTMLElement) => {
      setActive((prev) => {
        if (prev && prev.id === id && prev.anchorEl === anchorEl) {
          return null
        }
        const pos = measureFootnotePosition(anchorEl)
        if (!pos) return null
        return { id, number, anchorEl, openedAt: Date.now(), pos }
      })
    },
    [],
  )

  // Keep popover anchored while scrolling/resizing or switching bilingual mode
  React.useEffect(() => {
    if (!active) return

    const syncPosition = () => {
      const measuredHeight = popoverRef.current?.offsetHeight || 160
      const nextPos = measureFootnotePosition(active.anchorEl, measuredHeight)
      if (!nextPos) {
        closeFootnote()
        return
      }
      setActive((prev) => {
        if (!prev || prev.openedAt !== active.openedAt) return prev
        if (
          prev.pos.top === nextPos.top &&
          prev.pos.left === nextPos.left &&
          prev.pos.placement === nextPos.placement
        ) {
          return prev
        }
        return { ...prev, pos: nextPos }
      })
    }

    const rafId = window.requestAnimationFrame(syncPosition)
    window.addEventListener('scroll', syncPosition, { passive: true })
    window.addEventListener('resize', syncPosition, { passive: true })

    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('scroll', syncPosition)
      window.removeEventListener('resize', syncPosition)
    }
  }, [active?.openedAt, active?.anchorEl, closeFootnote, mode])

  // Close on Escape or outside click
  React.useEffect(() => {
    if (!active) return

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeFootnote()
      }
    }

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null
      if (!target) return
      if (popoverRef.current?.contains(target)) return
      if (active.anchorEl.contains(target)) return
      closeFootnote()
    }

    window.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [active, closeFootnote])

  const contextValue = React.useMemo<FootnotePreviewContextValue>(
    () => ({
      activeId: active?.id ?? null,
      hasEntry,
      toggleFootnote,
      closeFootnote,
    }),
    [active?.id, hasEntry, toggleFootnote, closeFootnote],
  )

  const entry = active ? entries[active.id] : undefined
  const englishFirst = mode === 'en' || mode === 'en-zh'
  const showBoth = mode === 'zh-en' || mode === 'en-zh'
  const primaryText = entry
    ? englishFirst
      ? (entry.en ?? entry.zh)
      : (entry.zh ?? entry.en)
    : undefined
  const hasDistinctBilingual = Boolean(
    entry?.zh && entry?.en && entry.zh.trim() !== entry.en.trim(),
  )
  const secondaryText =
    entry && showBoth && hasDistinctBilingual
      ? englishFirst
        ? entry.zh
        : entry.en
      : undefined

  return (
    <FootnotePreviewContext.Provider value={contextValue}>
      {children}
      {active &&
        entry &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            data-annotation-ui="true"
            data-glossary-ui="true"
            style={{
              top: `${active.pos.top}px`,
              left: `${active.pos.left}px`,
              width: 'min(352px, calc(100vw - 24px))',
              transform:
                active.pos.placement === 'top' ? 'translateY(-100%)' : undefined,
            }}
            className="fixed z-50"
          >
            <div
              key={`${active.id}-${active.openedAt}`}
              role="dialog"
              aria-label={`注释 ${active.number}`}
              className="lib-surface-popover animate-in fade-in-0 zoom-in-[0.98] duration-150 rounded-xl bg-card px-3.5 py-3 text-card-foreground"
            >
              <div className="mb-2 flex items-center justify-between gap-2 border-b border-border/75 pb-2">
                <span className="text-[11.5px] font-medium tabular-nums text-muted-foreground">
                  注释 {active.number}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = `fn-${active.id}`
                      closeFootnote()
                      jumpToElementWithOrigin(targetId, true)
                    }}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <span>定位注释</span>
                    <ArrowRight className="h-3 w-3" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={closeFootnote}
                    aria-label="关闭注释预览"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:hidden"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              <div className="lib-rich-links lib-scrollbar max-h-[38vh] space-y-1.5 overflow-y-auto overscroll-contain text-[13px] leading-[1.7] text-foreground/90 [&_a]:text-primary [&_a]:underline [&_a]:decoration-primary/35 [&_a]:decoration-[1px] [&_a]:underline-offset-[3px] [&_a]:transition-colors hover:[&_a]:decoration-primary [&_a_code]:text-primary">
                {primaryText && <div>{renderBody(primaryText)}</div>}
                {secondaryText && (
                  <div className="border-t border-border/70 pt-1.5 text-[12px] leading-[1.65] text-muted-foreground">
                    {renderBody(secondaryText)}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </FootnotePreviewContext.Provider>
  )
}

interface FootnoteAnchorProps {
  id: string
  number: number | string
  className?: string
}

export function FootnoteRefLink({ id, number }: FootnoteAnchorProps) {
  const previewCtx = React.useContext(FootnotePreviewContext)
  const isSecondary = React.useContext(FootnoteSecondaryContext)
  const targetId = `fn-${id}`
  const isOpen = previewCtx?.activeId === id

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return

    if (previewCtx?.hasEntry(id)) {
      e.preventDefault()
      previewCtx.toggleFootnote(id, number, e.currentTarget)
      return
    }

    const target = document.getElementById(targetId)
    if (!target) return
    e.preventDefault()
    jumpToElementWithOrigin(targetId, true)
  }

  return (
    <sup className="not-prose ml-0.5 align-super">
      <a
        id={isSecondary ? undefined : `fnref-${id}`}
        href={`#${targetId}`}
        onClick={handleClick}
        aria-expanded={previewCtx?.hasEntry(id) ? isOpen : undefined}
        aria-haspopup={previewCtx?.hasEntry(id) ? 'dialog' : undefined}
        aria-label={`查看注释 ${number}`}
        title={`查看注释 ${number}`}
        className={cn(
          'inline-block scroll-mt-24 cursor-pointer rounded px-0.5 font-sans text-[0.75em] font-medium leading-none tabular-nums text-primary no-underline transition-colors hover:underline hover:underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
          isOpen && 'bg-primary/10 underline underline-offset-2',
        )}
      >
        [{number}]
      </a>
    </sup>
  )
}

export function FootnoteBackLink({ id, number, className }: FootnoteAnchorProps) {
  const targetId = `fnref-${id}`

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
    const target = document.getElementById(targetId)
    if (!target) return
    e.preventDefault()
    jumpToElementWithOrigin(targetId, 'inline')
  }

  return (
    <a
      href={`#${targetId}`}
      onClick={handleClick}
      aria-label={`返回正文注释 ${number}`}
      title="返回正文"
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center font-sans text-xs font-medium leading-none tabular-nums text-primary no-underline transition-colors hover:underline hover:underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
        className,
      )}
    >
      [{number}]
    </a>
  )
}
