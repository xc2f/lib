'use client'

import { ArrowRight, X } from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'
import { createPortal } from 'react-dom'

import { useBilingualMode } from '@/components/bilingual/BilingualProvider'
import { useOptionalAnnotationTapGuard } from '@/components/reader/AnnotationProvider'
import {
  compileGlossaryMatcher,
  type ReaderGlossaryTerm,
} from '@/lib/glossaryHighlight'
import { clamp, cn } from '@/lib/utils'

interface HighlightApiWindow extends Window {
  Highlight?: new (...ranges: AbstractRange[]) => Set<AbstractRange>
}

interface HighlightApiCSS {
  highlights?: Map<string, Set<AbstractRange>>
}

const GLOSSARY_HIGHLIGHT_NAME = 'lib-glossary-term'
const SKIP_ANCESTOR_SELECTOR =
  'a, code, pre, .katex, .katex-mathml, .katex-html, sup, button, h1, h2, h3, h4, h5, h6, [data-rich-markdown-pending="1"], [data-annotation-ui="true"], [data-glossary-ui="true"]'
const INTERACTIVE_CLICK_SELECTOR =
  'a, button, input, textarea, select, summary, [role="button"], [data-annotation-ui="true"], [data-glossary-ui="true"]'

function shouldUseOverlayHighlights(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false
  const win = window as HighlightApiWindow
  const cssApi = CSS as unknown as HighlightApiCSS
  if (typeof win.Highlight !== 'function' || !cssApi.highlights) return true

  const ua = navigator.userAgent
  const isSafariOrWebKit =
    (/AppleWebKit/i.test(ua) && !/Chrome|Chromium|Edg|OPR|Android/i.test(ua)) ||
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return isSafariOrWebKit
}

interface OverlayRect {
  top: number
  left: number
  width: number
  height: number
}

interface GlossaryMatchEntry {
  term: ReaderGlossaryTerm
  range: Range
  blockId: string | null
  rects: OverlayRect[]
}

interface ActiveGlossaryPopover {
  term: ReaderGlossaryTerm
  rect: DOMRect
}

interface GlossaryHighlightContextValue {
  hasGlossaryTermAtPoint: (clientX: number, clientY: number) => boolean
}

const GlossaryHighlightContext =
  React.createContext<GlossaryHighlightContextValue | null>(null)

export function useOptionalGlossary(): GlossaryHighlightContextValue | null {
  return React.useContext(GlossaryHighlightContext)
}

function isContainerCollapsed(el: HTMLElement): boolean {
  if (el.closest('[data-ann-collapsed="true"]')) return true
  const rect = el.getBoundingClientRect()
  return rect.width === 0 || rect.height === 0
}

function collectNormalizedRects(range: Range, rootRect: DOMRect): OverlayRect[] {
  const raw: OverlayRect[] = []
  const rects = range.getClientRects()
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i]
    if (r.width < 1 || r.height < 1) continue
    raw.push({
      top: r.top - rootRect.top,
      left: r.left - rootRect.left,
      width: r.width,
      height: r.height,
    })
  }
  if (raw.length <= 1) return raw

  const merged: OverlayRect[] = []
  for (const curr of raw) {
    const prev = merged[merged.length - 1]
    if (
      prev &&
      Math.abs(prev.top - curr.top) < 3 &&
      Math.abs(prev.height - curr.height) < 4 &&
      curr.left <= prev.left + prev.width + 1.5 &&
      curr.left + curr.width >= prev.left - 1.5
    ) {
      const minLeft = Math.min(prev.left, curr.left)
      const maxRight = Math.max(prev.left + prev.width, curr.left + curr.width)
      const minTop = Math.min(prev.top, curr.top)
      const maxBottom = Math.max(prev.top + prev.height, curr.top + curr.height)
      prev.left = minLeft
      prev.width = maxRight - minLeft
      prev.top = minTop
      prev.height = maxBottom - minTop
    } else {
      merged.push({ ...curr })
    }
  }
  return merged
}

interface GlossaryHighlightProviderProps {
  terms?: ReaderGlossaryTerm[]
  containerRef: React.RefObject<HTMLDivElement | null>
  mounted: boolean
  children: React.ReactNode
}

export function GlossaryHighlightProvider({
  terms = [],
  containerRef,
  mounted,
  children,
}: GlossaryHighlightProviderProps) {
  const { mode } = useBilingualMode()
  const annotationTapGuard = useOptionalAnnotationTapGuard()
  const matchesRef = React.useRef<GlossaryMatchEntry[]>([])
  const matchesByBlockRef = React.useRef<Map<string, GlossaryMatchEntry[]>>(new Map())
  const [overlayRects, setOverlayRects] = React.useState<OverlayRect[]>([])
  const [activePopover, setActivePopover] =
    React.useState<ActiveGlossaryPopover | null>(null)

  const matcher = React.useMemo(() => compileGlossaryMatcher(terms), [terms])

  const findMatchAtPoint = React.useCallback(
    (
      clientX: number,
      clientY: number,
      targetBlockId?: string | null,
    ): ActiveGlossaryPopover | null => {
      const root = containerRef.current
      if (!root) return null
      const candidates =
        targetBlockId !== undefined
          ? targetBlockId
            ? matchesByBlockRef.current.get(targetBlockId)
            : undefined
          : matchesRef.current
      if (!candidates || candidates.length === 0) return null

      const rootRect = root.getBoundingClientRect()
      const padX = 2
      const padY = 3
      for (const entry of candidates) {
        for (const r of entry.rects) {
          const left = rootRect.left + r.left
          const top = rootRect.top + r.top
          const right = left + r.width
          const bottom = top + r.height
          if (
            clientX >= left - padX &&
            clientX <= right + padX &&
            clientY >= top - padY &&
            clientY <= bottom + padY
          ) {
            return {
              term: entry.term,
              rect: new DOMRect(left, top, r.width, r.height),
            }
          }
        }
      }
      return null
    },
    [containerRef],
  )

  const hasGlossaryTermAtPoint = React.useCallback(
    (clientX: number, clientY: number): boolean => {
      return findMatchAtPoint(clientX, clientY) !== null
    },
    [findMatchAtPoint],
  )

  const clearHighlights = React.useCallback(() => {
    matchesRef.current = []
    matchesByBlockRef.current.clear()
    setOverlayRects((prev) => (prev.length === 0 ? prev : []))
    if (typeof window !== 'undefined' && typeof CSS !== 'undefined') {
      const cssApi = CSS as unknown as HighlightApiCSS
      cssApi.highlights?.delete(GLOSSARY_HIGHLIGHT_NAME)
    }
  }, [])

  const syncHighlights = React.useCallback(() => {
    const root = containerRef.current
    if (!root || !matcher) {
      clearHighlights()
      return
    }

    const rootRect = root.getBoundingClientRect()
    const containers = root.querySelectorAll<HTMLElement>('[data-ann-lang="en"]')
    const seenTermIds = new Set<string>()
    const nextMatches: GlossaryMatchEntry[] = []
    const nextByBlock = new Map<string, GlossaryMatchEntry[]>()

    for (let c = 0; c < containers.length; c++) {
      const container = containers[c]!
      if (isContainerCollapsed(container)) continue
      const blockId =
        container.getAttribute('data-ann-block') ??
        container.closest<HTMLElement>('[data-block-id]')?.getAttribute('data-block-id') ??
        null

      const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
      let currentNode = walker.nextNode()
      while (currentNode) {
        const textNode = currentNode as Text
        const text = textNode.nodeValue
        const parentEl = textNode.parentElement

        if (
          text &&
          text.trim().length > 0 &&
          parentEl &&
          !parentEl.closest(SKIP_ANCESTOR_SELECTOR)
        ) {
          matcher.scanRegex.lastIndex = 0
          let match: RegExpExecArray | null
          while ((match = matcher.scanRegex.exec(text)) !== null) {
            const matchedText = match[0]
            const term = matcher.resolveMatch(matchedText)
            if (!term || seenTermIds.has(term.id)) continue

            const range = document.createRange()
            range.setStart(textNode, match.index)
            range.setEnd(textNode, match.index + matchedText.length)
            const rects = collectNormalizedRects(range, rootRect)
            if (rects.length === 0) continue

            seenTermIds.add(term.id)
            const entry: GlossaryMatchEntry = { term, range, blockId, rects }
            nextMatches.push(entry)
            if (blockId) {
              const bucket = nextByBlock.get(blockId)
              if (bucket) bucket.push(entry)
              else nextByBlock.set(blockId, [entry])
            }

            if (seenTermIds.size >= matcher.termCount) {
              break
            }
          }
        }

        if (seenTermIds.size >= matcher.termCount) {
          break
        }
        currentNode = walker.nextNode()
      }

      if (seenTermIds.size >= matcher.termCount) {
        break
      }
    }

    matchesRef.current = nextMatches
    matchesByBlockRef.current = nextByBlock

    const useOverlay = shouldUseOverlayHighlights()
    if (useOverlay) {
      if (nextMatches.length === 0) {
        setOverlayRects((prev) => (prev.length === 0 ? prev : []))
      } else {
        const rects: OverlayRect[] = []
        for (const entry of nextMatches) {
          rects.push(...entry.rects)
        }
        setOverlayRects(rects)
      }
      const cssApi = CSS as unknown as HighlightApiCSS
      cssApi.highlights?.delete(GLOSSARY_HIGHLIGHT_NAME)
    } else {
      setOverlayRects((prev) => (prev.length === 0 ? prev : []))
      const win = window as HighlightApiWindow
      const cssApi = CSS as unknown as HighlightApiCSS
      if (cssApi.highlights && typeof win.Highlight === 'function') {
        if (nextMatches.length > 0) {
          cssApi.highlights.set(
            GLOSSARY_HIGHLIGHT_NAME,
            new win.Highlight(...nextMatches.map((m) => m.range)),
          )
        } else {
          cssApi.highlights.delete(GLOSSARY_HIGHLIGHT_NAME)
        }
      }
    }
  }, [clearHighlights, containerRef, matcher])

  // Sync on mount, bilingual mode change, and term changes (with settle sync for grid-rows transition)
  React.useEffect(() => {
    setActivePopover(null)
    if (!matcher) {
      clearHighlights()
      return
    }
    const rafId = window.requestAnimationFrame(() => {
      syncHighlights()
    })
    const settleTimerId = window.setTimeout(() => {
      syncHighlights()
    }, 240)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.clearTimeout(settleTimerId)
    }
  }, [mounted, mode, matcher, syncHighlights, clearHighlights])

  // Clean up CSS Highlight API entry on unmount
  React.useEffect(() => {
    return () => {
      clearHighlights()
    }
  }, [clearHighlights])

  // Re-sync when a bilingual block expands/collapses or viewport resizes
  React.useEffect(() => {
    if (!matcher) return
    let rafId: number | undefined
    let settleTimerId: number | undefined
    let debounceTimerId: number | undefined

    const scheduleSync = (withSettleDelay: boolean) => {
      if (rafId !== undefined) window.cancelAnimationFrame(rafId)
      rafId = window.requestAnimationFrame(() => {
        syncHighlights()
      })
      if (withSettleDelay) {
        if (settleTimerId !== undefined) window.clearTimeout(settleTimerId)
        settleTimerId = window.setTimeout(() => {
          syncHighlights()
        }, 240)
      }
    }

    const scheduleDebouncedSync = () => {
      if (debounceTimerId !== undefined) window.clearTimeout(debounceTimerId)
      debounceTimerId = window.setTimeout(() => {
        debounceTimerId = undefined
        scheduleSync(false)
      }, 150)
    }

    const onBlockExpanded = () => scheduleSync(true)
    const onResize = () => scheduleDebouncedSync()
    const onContentReady = () => scheduleSync(false)

    let resizeObserver: ResizeObserver | null = null
    if (containerRef.current && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(scheduleDebouncedSync)
      resizeObserver.observe(containerRef.current)
      if (document.fonts?.ready) {
        void document.fonts.ready.then(() => scheduleSync(false))
      }
    }

    // Re-sync only when English prose containers change (ignore code/math/Chinese-only mutations)
    let mutationObserver: MutationObserver | null = null
    if (containerRef.current && typeof MutationObserver !== 'undefined') {
      const affectsEnglishProse = (node: Node): boolean => {
        if (node.nodeType !== Node.ELEMENT_NODE) return false
        const el = node as HTMLElement
        if (
          el.matches(
            '.lib-glossary-overlay, [data-ann-overlay="true"], [data-annotation-ui="true"], [data-glossary-ui="true"]',
          )
        ) {
          return false
        }
        return Boolean(
          el.matches('[data-ann-lang="en"]') ||
            el.closest('[data-ann-lang="en"]') ||
            el.querySelector('[data-ann-lang="en"]'),
        )
      }
      mutationObserver = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
          const targetEl =
            mutation.target.nodeType === Node.ELEMENT_NODE
              ? (mutation.target as HTMLElement)
              : mutation.target.parentElement
          if (
            targetEl?.closest(
              '.lib-glossary-overlay, [data-ann-overlay="true"], [data-annotation-ui="true"], [data-glossary-ui="true"]',
            )
          ) {
            continue
          }
          if (targetEl?.closest('[data-ann-lang="en"]')) {
            scheduleDebouncedSync()
            return
          }
          for (let i = 0; i < mutation.addedNodes.length; i++) {
            if (affectsEnglishProse(mutation.addedNodes[i]!)) {
              scheduleDebouncedSync()
              return
            }
          }
          for (let i = 0; i < mutation.removedNodes.length; i++) {
            if (affectsEnglishProse(mutation.removedNodes[i]!)) {
              scheduleDebouncedSync()
              return
            }
          }
        }
      })
      mutationObserver.observe(containerRef.current, {
        childList: true,
        subtree: true,
      })
    }

    window.addEventListener('lib:block-expanded', onBlockExpanded)
    window.addEventListener('lib:content-ready', onContentReady)
    window.addEventListener('resize', onResize, { passive: true })
    return () => {
      if (rafId !== undefined) window.cancelAnimationFrame(rafId)
      if (settleTimerId !== undefined) window.clearTimeout(settleTimerId)
      if (debounceTimerId !== undefined) window.clearTimeout(debounceTimerId)
      resizeObserver?.disconnect()
      mutationObserver?.disconnect()
      window.removeEventListener('lib:block-expanded', onBlockExpanded)
      window.removeEventListener('lib:content-ready', onContentReady)
      window.removeEventListener('resize', onResize)
    }
  }, [containerRef, matcher, syncHighlights])

  // Handle click & hover pointer feedback on underlined glossary terms
  React.useEffect(() => {
    const root = containerRef.current
    if (!root || !matcher) return

    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.closest(INTERACTIVE_CLICK_SELECTOR)) return

      const selection = window.getSelection()
      if (selection && !selection.isCollapsed && selection.toString().trim().length > 0) {
        return
      }
      if (annotationTapGuard?.hasPendingSelection()) return
      if (annotationTapGuard?.hasClickableHighlightAtPoint(event.clientX, event.clientY)) {
        return
      }

      const targetBlockId =
        target?.closest<HTMLElement>('[data-block-id]')?.getAttribute('data-block-id') ??
        undefined
      const hit = findMatchAtPoint(event.clientX, event.clientY, targetBlockId)
      if (hit) {
        setActivePopover((prev) =>
          prev?.term.id === hit.term.id ? null : hit,
        )
      }
    }

    let hoverRafId: number | undefined
    let isGlossaryPointer = false
    let lastClientX = 0
    let lastClientY = 0
    let lastBlockId: string | null = null

    const setGlossaryCursor = (next: boolean) => {
      if (isGlossaryPointer === next) return
      isGlossaryPointer = next
      if (containerRef.current) {
        containerRef.current.style.cursor = next ? 'pointer' : ''
      }
    }

    const onMouseMove = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      if (!target || target.closest(INTERACTIVE_CLICK_SELECTOR)) {
        if (hoverRafId !== undefined) {
          window.cancelAnimationFrame(hoverRafId)
          hoverRafId = undefined
        }
        setGlossaryCursor(false)
        return
      }
      const enContainer = target.closest<HTMLElement>('[data-ann-lang="en"]')
      if (!enContainer) {
        if (hoverRafId !== undefined) {
          window.cancelAnimationFrame(hoverRafId)
          hoverRafId = undefined
        }
        setGlossaryCursor(false)
        return
      }
      lastClientX = event.clientX
      lastClientY = event.clientY
      lastBlockId =
        enContainer.getAttribute('data-ann-block') ??
        enContainer.closest<HTMLElement>('[data-block-id]')?.getAttribute('data-block-id') ??
        null
      if (hoverRafId !== undefined) return
      hoverRafId = window.requestAnimationFrame(() => {
        hoverRafId = undefined
        if (!containerRef.current) return
        const isHit =
          !annotationTapGuard?.hasClickableHighlightAtPoint(lastClientX, lastClientY) &&
          findMatchAtPoint(lastClientX, lastClientY, lastBlockId) !== null
        setGlossaryCursor(isHit)
      })
    }

    const onMouseLeave = () => {
      if (hoverRafId !== undefined) {
        window.cancelAnimationFrame(hoverRafId)
        hoverRafId = undefined
      }
      setGlossaryCursor(false)
    }

    root.addEventListener('click', onClick)
    root.addEventListener('mousemove', onMouseMove, { passive: true })
    root.addEventListener('mouseleave', onMouseLeave)
    return () => {
      if (hoverRafId !== undefined) window.cancelAnimationFrame(hoverRafId)
      setGlossaryCursor(false)
      root.removeEventListener('click', onClick)
      root.removeEventListener('mousemove', onMouseMove)
      root.removeEventListener('mouseleave', onMouseLeave)
    }
  }, [annotationTapGuard, containerRef, findMatchAtPoint, matcher])

  // Close popover on outside pointerdown
  React.useEffect(() => {
    if (!activePopover) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.closest('[data-glossary-ui="true"]')) return
      if (findMatchAtPoint(event.clientX, event.clientY)) return
      setActivePopover(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [activePopover, findMatchAtPoint])

  const contextValue = React.useMemo<GlossaryHighlightContextValue>(
    () => ({ hasGlossaryTermAtPoint }),
    [hasGlossaryTermAtPoint],
  )

  return (
    <GlossaryHighlightContext.Provider value={contextValue}>
      {children}

      {overlayRects.length > 0 && (
        <div className="lib-glossary-overlay" aria-hidden="true">
          {overlayRects.map((rect, idx) => (
            <span
              key={idx}
              className="lib-glossary-rect"
              style={{
                top: rect.top,
                left: rect.left,
                width: rect.width,
                height: rect.height,
              }}
            />
          ))}
        </div>
      )}

      {activePopover && (
        <GlossaryPopover
          popover={activePopover}
          onClose={() => setActivePopover(null)}
        />
      )}
    </GlossaryHighlightContext.Provider>
  )
}

interface GlossaryPopoverProps {
  popover: ActiveGlossaryPopover
  onClose: () => void
}

function GlossaryPopover({ popover, onClose }: GlossaryPopoverProps) {
  const docRect = React.useMemo(() => {
    if (typeof window === 'undefined') return null
    const { rect } = popover
    return {
      top: rect.top + window.scrollY,
      bottom: rect.bottom + window.scrollY,
      left: rect.left + window.scrollX,
      width: rect.width,
      viewportTop: rect.top,
      viewportBottom: rect.bottom,
    }
  }, [popover])

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  React.useEffect(() => {
    if (!docRect) return
    const onScroll = () => {
      const viewTop = window.scrollY + 60
      const viewBottom = window.scrollY + window.innerHeight
      if (docRect.bottom < viewTop || docRect.top > viewBottom) {
        onClose()
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [docRect, onClose])

  if (!docRect || typeof document === 'undefined') return null

  const { term } = popover
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1200
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800
  const isMobile = viewportWidth < 1024
  const estimatedWidth = 288
  const left = clamp(
    docRect.left + docRect.width / 2 - estimatedWidth / 2,
    12,
    Math.max(12, viewportWidth - estimatedWidth - 12),
  )
  const placeBelow =
    docRect.viewportBottom + 180 < viewportHeight || docRect.viewportTop < 160
  const top = placeBelow ? docRect.bottom + 7 : docRect.top - 7

  const glossaryHref = `/glossary?domain=${encodeURIComponent(term.domain)}&q=${encodeURIComponent(term.enTerm)}`

  const card = (
    <div
      data-glossary-ui="true"
      data-annotation-ui="true"
      role="dialog"
      aria-label={`术语释义：${term.enTerm}`}
      style={
        isMobile
          ? undefined
          : {
              position: 'absolute',
              top,
              left,
              width: estimatedWidth,
              transform: placeBelow ? undefined : 'translateY(-100%)',
            }
      }
      className={cn(
        'lib-surface-popover z-50 animate-in fade-in-0 zoom-in-[0.98] duration-150 bg-card text-card-foreground',
        isMobile
          ? 'fixed inset-x-3 bottom-[max(1.25rem,calc(0.5rem+env(safe-area-inset-bottom)))] mx-auto max-w-md rounded-2xl px-4 py-3.5'
          : 'rounded-xl px-3.5 py-3',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-mono text-[13.5px] font-semibold leading-snug tracking-[-0.01em] text-foreground">
            {term.enTerm}
          </div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5 text-[12.5px] font-medium text-foreground/75">
            <span>{term.zhTerm}</span>
            {term.keepOriginal && (
              <span className="text-[11px] font-normal text-muted-foreground/80">
                保留原文
              </span>
            )}
          </div>
        </div>

        <div className="-mr-1 -mt-0.5 flex shrink-0 items-center gap-0.5">
          <Link
            href={glossaryHref}
            prefetch={false}
            onClick={onClose}
            aria-label="在术语页中查看"
            title="在术语页中查看"
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground/70 transition-colors hover:bg-muted/70 hover:text-foreground"
          >
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </Link>
          {isMobile && (
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭术语释义"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground/70 transition-colors hover:bg-muted/70 hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>

      {term.shortDefinition && (
        <p className="mt-2 border-t border-border/70 pt-2 text-[12.5px] leading-[1.68] text-muted-foreground">
          {term.shortDefinition}
        </p>
      )}
    </div>
  )

  return createPortal(card, document.body)
}
