'use client'

import * as React from 'react'

import { useBilingualMode } from '@/components/bilingual/BilingualProvider'
import {
  captureSelectionAnchor,
  isAnchorCollapsedInDom,
  resolveAnchorToRange,
  sortAnnotationsByPosition,
  type CapturedSelection,
} from '@/lib/annotations'
import type {
  AnnotationActorRole,
  LibAnnotation,
  LibAnnotationAnchor,
  LibAnnotationColor,
  LibAnnotationVisibility,
} from '@/types/cms'

interface OverlayRect {
  top: number
  left: number
  width: number
  height: number
}

interface RawHighlightPiece {
  top: number
  bottom: number
  left: number
  right: number
  isMath: boolean
}

function isIgnoredHighlightNode(node: Node | null): boolean {
  if (!node) return false
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement
  if (!el) return false
  return Boolean(
    el.closest('.katex-mathml, [data-ann-ignore="true"], script, style, noscript'),
  )
}

function collectRangePieces(range: Range, rootRect: DOMRect): RawHighlightPiece[] {
  const pieces: RawHighlightPiece[] = []
  const common = range.commonAncestorContainer
  const rootEl =
    common.nodeType === Node.ELEMENT_NODE ? (common as Element) : common.parentElement

  if (!rootEl) return pieces

  const pushRect = (r: DOMRect, isMath: boolean) => {
    if (r.width < 0.5 || r.height < 0.5) return
    pieces.push({
      top: r.top - rootRect.top,
      bottom: r.bottom - rootRect.top,
      left: r.left - rootRect.left,
      right: r.right - rootRect.left,
      isMath,
    })
  }

  // Fast path: range stays entirely inside a single text node
  if (range.startContainer === range.endContainer && range.startContainer.nodeType === Node.TEXT_NODE) {
    if (!isIgnoredHighlightNode(range.startContainer)) {
      const parentEl = range.startContainer.parentElement
      const isMath = Boolean(parentEl?.closest('.katex'))
      const rects = range.getClientRects()
      for (let i = 0; i < rects.length; i += 1) {
        pushRect(rects[i]!, isMath)
      }
    }
    return pieces
  }

  const fullyCoveredKatex = new Set<Element>()
  const checkedKatex = new Set<Element>()
  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || node.nodeValue.length === 0) {
        return NodeFilter.FILTER_REJECT
      }
      if (isIgnoredHighlightNode(node)) {
        return NodeFilter.FILTER_REJECT
      }
      try {
        if (!range.intersectsNode(node)) {
          return NodeFilter.FILTER_REJECT
        }
      } catch {
        return NodeFilter.FILTER_REJECT
      }
      return NodeFilter.FILTER_ACCEPT
    },
  })

  const subRange = document.createRange()
  let current = walker.nextNode()
  while (current) {
    const textNode = current as Text
    const len = textNode.nodeValue?.length ?? 0
    if (len > 0) {
      const katexEl = textNode.parentElement?.closest('.katex') ?? null
      if (katexEl) {
        if (!checkedKatex.has(katexEl)) {
          checkedKatex.add(katexEl)
          let fullyCovered = false
          try {
            fullyCovered =
              range.comparePoint(katexEl, 0) <= 0 &&
              range.comparePoint(katexEl, katexEl.childNodes.length) >= 0
          } catch {
            fullyCovered = false
          }
          if (fullyCovered) {
            fullyCoveredKatex.add(katexEl)
            const katexHtml = katexEl.querySelector<HTMLElement>('.katex-html') ?? katexEl
            pushRect(katexHtml.getBoundingClientRect(), true)
          }
        }

        if (!fullyCoveredKatex.has(katexEl)) {
          const startOff = textNode === range.startContainer ? range.startOffset : 0
          const endOff = textNode === range.endContainer ? range.endOffset : len
          if (endOff > startOff) {
            subRange.setStart(textNode, startOff)
            subRange.setEnd(textNode, endOff)
            const rects = subRange.getClientRects()
            for (let i = 0; i < rects.length; i += 1) {
              pushRect(rects[i]!, true)
            }
          }
        }
      } else {
        const startOff = textNode === range.startContainer ? range.startOffset : 0
        const endOff = textNode === range.endContainer ? range.endOffset : len
        if (endOff > startOff) {
          subRange.setStart(textNode, startOff)
          subRange.setEnd(textNode, endOff)
          const rects = subRange.getClientRects()
          for (let i = 0; i < rects.length; i += 1) {
            pushRect(rects[i]!, false)
          }
        }
      }
    }
    current = walker.nextNode()
  }

  return pieces
}

function collectNormalizedRects(range: Range, rootRect: DOMRect): OverlayRect[] {
  const pieces = collectRangePieces(range, rootRect)
  if (pieces.length === 0) return []

  // Group pieces into visual lines by vertical overlap
  interface LineBucket {
    anchorTop: number
    anchorBottom: number
    hasProse: boolean
    pieces: RawHighlightPiece[]
  }

  const lines: LineBucket[] = []

  // Process prose pieces first so each line establishes its true prose vertical band
  const ordered = [
    ...pieces.filter((p) => !p.isMath),
    ...pieces.filter((p) => p.isMath),
  ]

  for (const piece of ordered) {
    const pieceHeight = Math.max(1, piece.bottom - piece.top)
    const pieceMid = (piece.top + piece.bottom) / 2

    let bestLine: LineBucket | null = null
    let bestOverlap = 0

    for (const line of lines) {
      const overlap =
        Math.min(line.anchorBottom, piece.bottom) - Math.max(line.anchorTop, piece.top)
      const lineHeight = Math.max(1, line.anchorBottom - line.anchorTop)
      const minHeight = Math.min(pieceHeight, lineHeight)
      const midInLine =
        pieceMid >= line.anchorTop - 4 && pieceMid <= line.anchorBottom + 4

      if ((overlap > 0 && overlap / minHeight >= 0.4) || midInLine) {
        if (overlap >= bestOverlap) {
          bestOverlap = overlap
          bestLine = line
        }
      }
    }

    if (bestLine) {
      bestLine.pieces.push(piece)
      if (!piece.isMath) {
        if (!bestLine.hasProse) {
          bestLine.anchorTop = piece.top
          bestLine.anchorBottom = piece.bottom
          bestLine.hasProse = true
        } else {
          bestLine.anchorTop = Math.min(bestLine.anchorTop, piece.top)
          bestLine.anchorBottom = Math.max(bestLine.anchorBottom, piece.bottom)
        }
      } else if (!bestLine.hasProse) {
        bestLine.anchorTop = Math.min(bestLine.anchorTop, piece.top)
        bestLine.anchorBottom = Math.max(bestLine.anchorBottom, piece.bottom)
      }
    } else {
      lines.push({
        anchorTop: piece.top,
        anchorBottom: piece.bottom,
        hasProse: !piece.isMath,
        pieces: [piece],
      })
    }
  }

  lines.sort((a, b) => a.anchorTop - b.anchorTop)

  const result: OverlayRect[] = []
  for (const line of lines) {
    const lineTop = line.anchorTop
    const lineHeight = Math.max(1, line.anchorBottom - line.anchorTop)
    const sorted = [...line.pieces].sort((a, b) => a.left - b.left)

    const mergedRuns: Array<{ left: number; right: number }> = []
    for (const p of sorted) {
      const prev = mergedRuns[mergedRuns.length - 1]
      if (prev && p.left <= prev.right + 28) {
        prev.right = Math.max(prev.right, p.right)
      } else {
        mergedRuns.push({ left: p.left, right: p.right })
      }
    }

    for (const run of mergedRuns) {
      const width = run.right - run.left
      if (width < 0.5) continue
      result.push({
        top: lineTop,
        left: run.left,
        width,
        height: lineHeight,
      })
    }
  }

  return result
}

function getOrCreateOverlay(contentRoot: Element): HTMLDivElement {
  const existing = contentRoot.querySelector<HTMLDivElement>(':scope > [data-ann-overlay="true"]')
  if (existing) return existing
  const overlay = document.createElement('div')
  overlay.setAttribute('data-ann-overlay', 'true')
  overlay.setAttribute('aria-hidden', 'true')
  overlay.className = 'lib-ann-overlay'
  contentRoot.appendChild(overlay)
  return overlay
}

export interface ActivePopoverState {
  annotations: LibAnnotation[]
  rect: { top: number; left: number; bottom: number; width: number }
  placement?: 'above' | 'below'
}

export interface DraftHighlightPreview {
  anchor: LibAnnotationAnchor
  color: LibAnnotationColor
  visibility: LibAnnotationVisibility
}

interface AnnotationContextValue {
  entrySlug: string
  entryTitle: string
  annotations: LibAnnotation[]
  orphanedIds: Set<string>
  unlocked: boolean
  role: AnnotationActorRole
  configured: boolean
  authChecked: boolean
  pendingSelection: CapturedSelection | null
  activePopover: ActivePopoverState | null
  setDraftHighlight: (draft: DraftHighlightPreview | null) => void
  clearPendingSelection: () => void
  closePopover: () => void
  unlock: (passcode: string) => Promise<{ ok: boolean; error?: string }>
  lock: () => Promise<void>
  createAnnotation: (input: {
    anchor: LibAnnotationAnchor
    color: LibAnnotationColor
    note?: string
    visibility?: LibAnnotationVisibility
    openPopover?: {
      rect: { top: number; left: number; bottom: number; width: number }
      placement?: 'above' | 'below'
    }
  }) => Promise<LibAnnotation | null>
  updateAnnotation: (
    id: string,
    patch: {
      color?: LibAnnotationColor
      note?: string
      visibility?: LibAnnotationVisibility
    },
  ) => Promise<LibAnnotation | null>
  deleteAnnotation: (id: string) => Promise<boolean>
  scrollToAnnotation: (
    annotation: LibAnnotation,
    options?: { openPopover?: boolean; recordJumpOrigin?: boolean },
  ) => void
  openPopoverForAnnotation: (annotation: LibAnnotation) => void
  hasClickableHighlightAtPoint: (x: number, y: number) => boolean
}

function isEventInsideAnnotationUi(event: Event): boolean {
  const path = typeof event.composedPath === 'function' ? event.composedPath() : []
  for (const node of path) {
    if (
      node instanceof Element &&
      node.getAttribute('data-annotation-ui') === 'true'
    ) {
      return true
    }
  }
  const target = event.target as HTMLElement | null
  if (!target) return false
  if (!target.isConnected) return true
  return Boolean(target.closest('[data-annotation-ui="true"]'))
}

interface AnnotationTapGuardValue {
  hasPendingSelection: () => boolean
  hasActiveInteraction: () => boolean
  hasClickableHighlightAtPoint: (x: number, y: number) => boolean
}

const AnnotationContext = React.createContext<AnnotationContextValue | null>(null)
const AnnotationTapGuardContext = React.createContext<AnnotationTapGuardValue | null>(null)

export function useAnnotations() {
  const ctx = React.useContext(AnnotationContext)
  if (!ctx) {
    throw new Error('useAnnotations must be used within AnnotationProvider')
  }
  return ctx
}

export function useOptionalAnnotations() {
  return React.useContext(AnnotationContext)
}

export function useOptionalAnnotationTapGuard() {
  return React.useContext(AnnotationTapGuardContext)
}

const UNLOCK_HINT_COOKIE_RE = /(?:^|;\s*)lib_ann_unlocked=1(?:;|$)/

let cachedAuthSession: {
  unlocked: boolean
  role: AnnotationActorRole
  configured: boolean
} | null = null

function hasUnlockHintCookie(): boolean {
  if (typeof document === 'undefined') return false
  return UNLOCK_HINT_COOKIE_RE.test(document.cookie)
}

interface AnnotationProviderProps {
  entrySlug: string
  entryTitle: string
  blockOrder?: string[]
  initialAnnotations: LibAnnotation[]
  children: React.ReactNode
}

const EMPTY_BLOCK_ORDER: string[] = []

export function AnnotationProvider({
  entrySlug,
  entryTitle,
  blockOrder = EMPTY_BLOCK_ORDER,
  initialAnnotations,
  children,
}: AnnotationProviderProps) {
  const { mode } = useBilingualMode()
  const [rawAnnotations, setRawAnnotations] = React.useState<LibAnnotation[]>(initialAnnotations)
  const [orphanedIds, setOrphanedIds] = React.useState<Set<string>>(() => new Set())
  const [unlocked, setUnlocked] = React.useState(false)
  const [role, setRole] = React.useState<AnnotationActorRole>('guest')
  const [configured, setConfigured] = React.useState(true)
  const [authChecked, setAuthChecked] = React.useState(false)
  const [privateLoaded, setPrivateLoaded] = React.useState(false)
  const [contentReady, setContentReady] = React.useState(false)
  const [pendingSelection, setPendingSelection] = React.useState<CapturedSelection | null>(null)
  const [draftHighlight, setDraftHighlight] = React.useState<DraftHighlightPreview | null>(null)
  const [activePopover, setActivePopover] = React.useState<ActivePopoverState | null>(null)

  const rangeMapRef = React.useRef<Map<string, Range>>(new Map())
  const rectsMapRef = React.useRef<Map<string, OverlayRect[]>>(new Map())
  const flashTimerRef = React.useRef<number | null>(null)
  const scrollActionCleanupRef = React.useRef<(() => void) | null>(null)
  const pendingLocateIdRef = React.useRef<string | null>(null)
  const locateRafRef = React.useRef<number | null>(null)

  React.useEffect(() => {
    setRawAnnotations(initialAnnotations)
  }, [initialAnnotations, entrySlug])

  const annotations = React.useMemo(
    () => sortAnnotationsByPosition(rawAnnotations, blockOrder, mode === 'en' || mode === 'en-zh'),
    [rawAnnotations, blockOrder, mode],
  )

  const fetchAnnotationsFromBff = React.useCallback(async () => {
    try {
      const res = await fetch(
        `/api/annotations?entrySlug=${encodeURIComponent(entrySlug)}`,
        { cache: 'no-store' },
      )
      if (!res.ok) return
      const data = (await res.json()) as { docs?: LibAnnotation[] }
      if (Array.isArray(data.docs)) {
        setRawAnnotations(data.docs)
      }
    } catch {
      // Keep current state on network failure
    }
  }, [entrySlug])

  // Check unlock session on mount (skip network round-trip for anonymous guests without hint cookie)
  React.useEffect(() => {
    let cancelled = false
    const hintPresent = hasUnlockHintCookie()
    if (!hintPresent && !cachedAuthSession?.unlocked) {
      setUnlocked(false)
      setRole('guest')
      setConfigured(cachedAuthSession?.configured ?? true)
      setAuthChecked(true)
      setPrivateLoaded(true)
      return
    }
    if (cachedAuthSession && cachedAuthSession.unlocked === hintPresent) {
      setUnlocked(cachedAuthSession.unlocked)
      setRole(cachedAuthSession.role)
      setConfigured(cachedAuthSession.configured)
      setAuthChecked(true)
      if (cachedAuthSession.unlocked) {
        void fetchAnnotationsFromBff().finally(() => {
          if (!cancelled) setPrivateLoaded(true)
        })
      } else {
        setPrivateLoaded(true)
      }
      return () => {
        cancelled = true
      }
    }

    setAuthChecked(false)
    setPrivateLoaded(false)
    fetch('/api/annotations/auth', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then(async (data: { unlocked?: boolean; role?: AnnotationActorRole; configured?: boolean } | null) => {
        if (cancelled) return
        if (!data) {
          setAuthChecked(true)
          setPrivateLoaded(true)
          return
        }
        const isUnlocked = Boolean(data.unlocked)
        const nextRole = data.role ?? 'guest'
        const isConfigured = data.configured !== false
        cachedAuthSession = {
          unlocked: isUnlocked,
          role: nextRole,
          configured: isConfigured,
        }
        setUnlocked(isUnlocked)
        setRole(nextRole)
        setConfigured(isConfigured)
        setAuthChecked(true)
        if (isUnlocked) {
          await fetchAnnotationsFromBff()
        }
        if (!cancelled) {
          setPrivateLoaded(true)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAuthChecked(true)
          setPrivateLoaded(true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [fetchAnnotationsFromBff])

  // Track content mount & capture one-shot ?locateAnnotation=<id> deep link
  React.useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    pendingLocateIdRef.current = params.get('locateAnnotation')?.trim() || null

    const markReady = () => setContentReady(true)
    if (document.querySelector('.bi-article-content [data-ann-block]')) {
      setContentReady(true)
    } else {
      setContentReady(false)
    }

    window.addEventListener('lib:content-ready', markReady)
    const fallbackTimer = window.setTimeout(markReady, 450)
    return () => {
      window.removeEventListener('lib:content-ready', markReady)
      window.clearTimeout(fallbackTimer)
      if (locateRafRef.current !== null) {
        window.cancelAnimationFrame(locateRafRef.current)
        locateRafRef.current = null
      }
    }
  }, [entrySlug])

  const syncHighlights = React.useCallback(() => {
    const contentRoot = document.querySelector('.bi-article-content')
    if (!contentRoot) return

    if (annotations.length === 0 && !draftHighlight) {
      rangeMapRef.current.clear()
      rectsMapRef.current.clear()
      setOrphanedIds((prev) => (prev.size === 0 ? prev : new Set()))
      const existingOverlay = contentRoot.querySelector<HTMLDivElement>(
        ':scope > [data-ann-overlay="true"]',
      )
      if (existingOverlay && existingOverlay.childElementCount > 0) {
        const activeFlashes = Array.from(
          existingOverlay.querySelectorAll<HTMLElement>('[data-ann-flash="true"]'),
        )
        existingOverlay.replaceChildren(...activeFlashes)
      }
      return
    }

    const nextRangeMap = new Map<string, Range>()
    const nextRectsMap = new Map<string, OverlayRect[]>()
    const nextOrphans = new Set<string>()

    for (const item of annotations) {
      const range = resolveAnchorToRange(contentRoot, item.anchor)
      if (range) {
        nextRangeMap.set(item.id, range)
      } else if (!isAnchorCollapsedInDom(contentRoot, item.anchor)) {
        const blockEl = contentRoot.querySelector<HTMLElement>(
          `[data-ann-block="${CSS.escape(item.anchor.blockId)}"]`,
        )
        const pendingMarkdown = Boolean(
          blockEl?.querySelector('[data-rich-markdown-pending="1"]'),
        )
        // Only mark orphaned if the container is actually missing or text drifted (not folded or still hydrating)
        if (!pendingMarkdown) {
          nextOrphans.add(item.id)
        }
      }
    }

    rangeMapRef.current = nextRangeMap
    setOrphanedIds(nextOrphans)

    const overlay = getOrCreateOverlay(contentRoot)
    const rootRect = contentRoot.getBoundingClientRect()
    const fragment = document.createDocumentFragment()

    for (const item of annotations) {
      const range = nextRangeMap.get(item.id)
      if (!range) continue
      const hasNote = item.note.trim().length > 0
      const isPrivate = item.visibility === 'private'
      const rects = collectNormalizedRects(range, rootRect)
      nextRectsMap.set(item.id, rects)
      for (const r of rects) {
        const el = document.createElement('div')
        el.className = `lib-ann-rect lib-ann-rect--${item.color}${hasNote ? ' lib-ann-rect--noted' : ''}${isPrivate ? ' lib-ann-rect--private' : ''}`
        el.style.top = `${r.top}px`
        el.style.left = `${r.left}px`
        el.style.width = `${r.width}px`
        el.style.height = `${r.height}px`
        fragment.appendChild(el)
      }
    }

    if (draftHighlight) {
      const draftRange = resolveAnchorToRange(contentRoot, draftHighlight.anchor)
      if (draftRange) {
        const isPrivate = draftHighlight.visibility === 'private'
        const rects = collectNormalizedRects(draftRange, rootRect)
        for (const r of rects) {
          const el = document.createElement('div')
          el.dataset.annDraft = 'true'
          el.className = `lib-ann-rect lib-ann-rect--${draftHighlight.color}${isPrivate ? ' lib-ann-rect--private' : ''}`
          el.style.top = `${r.top}px`
          el.style.left = `${r.left}px`
          el.style.width = `${r.width}px`
          el.style.height = `${r.height}px`
          fragment.appendChild(el)
        }
      }
    }

    rectsMapRef.current = nextRectsMap

    // Preserve any active flash rects while replacing base highlight rects
    const activeFlashes = Array.from(
      overlay.querySelectorAll<HTMLElement>('[data-ann-flash="true"]'),
    )
    overlay.replaceChildren(fragment, ...activeFlashes)
  }, [annotations, draftHighlight])

  // Ensure off-screen ClientRichMarkdown blocks hydrate promptly when this page has annotations
  React.useEffect(() => {
    if (annotations.length === 0 || typeof window === 'undefined') return
    window.dispatchEvent(new CustomEvent('lib:hydrate-rich-markdown'))
  }, [annotations.length])

  // Re-sync highlights whenever annotations, bilingual mode, layout, or async blocks change
  React.useEffect(() => {
    let rafId: number | null = null
    let settleTimerId: number | null = null
    const scheduleSync = () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      rafId = window.requestAnimationFrame(() => {
        rafId = null
        syncHighlights()
      })
    }

    scheduleSync()
    const onBlockToggled = () => {
      scheduleSync()
      if (settleTimerId !== null) window.clearTimeout(settleTimerId)
      settleTimerId = window.setTimeout(() => {
        settleTimerId = null
        scheduleSync()
      }, 230)
    }

    window.addEventListener('lib:content-ready', scheduleSync)
    window.addEventListener('lib:block-expanded', onBlockToggled)
    window.addEventListener('resize', scheduleSync, { passive: true })

    let resizeObserver: ResizeObserver | null = null
    const contentRoot = document.querySelector('.bi-article-content')
    if (contentRoot && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(scheduleSync)
      resizeObserver.observe(contentRoot)
    }
    if (document.fonts?.ready) {
      void document.fonts.ready.then(scheduleSync)
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      if (settleTimerId !== null) window.clearTimeout(settleTimerId)
      resizeObserver?.disconnect()
      window.removeEventListener('lib:content-ready', scheduleSync)
      window.removeEventListener('lib:block-expanded', onBlockToggled)
      window.removeEventListener('resize', scheduleSync)
    }
  }, [syncHighlights, mode])

  // Cleanup overlay on unmount
  React.useEffect(() => {
    return () => {
      scrollActionCleanupRef.current?.()
      scrollActionCleanupRef.current = null
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current)
      }
      const overlay = document.querySelector('.bi-article-content > [data-ann-overlay="true"]')
      overlay?.remove()
    }
  }, [])

  // Capture text selection when unlocked
  React.useEffect(() => {
    if (!unlocked) {
      setPendingSelection(null)
      return
    }

    let timer: number | null = null

    const handleSelectionEnd = (event: MouseEvent | TouchEvent) => {
      if (isEventInsideAnnotationUi(event)) return
      if (timer !== null) window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        const sel = window.getSelection()
        const captured = captureSelectionAnchor(sel)
        if (captured) {
          setPendingSelection(captured)
          setActivePopover(null)
        }
      }, 10)
    }

    const handleMouseDown = (event: MouseEvent) => {
      if (isEventInsideAnnotationUi(event)) return
      setPendingSelection(null)
    }

    document.addEventListener('mouseup', handleSelectionEnd)
    document.addEventListener('touchend', handleSelectionEnd)
    document.addEventListener('mousedown', handleMouseDown)
    return () => {
      if (timer !== null) window.clearTimeout(timer)
      document.removeEventListener('mouseup', handleSelectionEnd)
      document.removeEventListener('touchend', handleSelectionEnd)
      document.removeEventListener('mousedown', handleMouseDown)
    }
  }, [unlocked])

  // Hit-test clicks on highlighted text ranges to open Popover
  React.useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      if (!target) return
      if (isEventInsideAnnotationUi(event)) return
      if (target.closest('a, button, input, textarea')) return

      const sel = window.getSelection()
      if (sel && !sel.isCollapsed) return

      const contentRoot = target.closest('.bi-article-content')
      if (!contentRoot) {
        setActivePopover(null)
        return
      }

      const rootRect = contentRoot.getBoundingClientRect()
      const x = event.clientX
      const y = event.clientY
      const hitItems: LibAnnotation[] = []
      let hitRect: { top: number; left: number; bottom: number; width: number } | null = null

      for (const item of annotations) {
        const cachedRects = rectsMapRef.current.get(item.id)
        if (cachedRects && cachedRects.length > 0) {
          for (const r of cachedRects) {
            const top = rootRect.top + r.top
            const left = rootRect.left + r.left
            const right = left + r.width
            const bottom = top + r.height
            if (x >= left - 2 && x <= right + 2 && y >= top - 2 && y <= bottom + 2) {
              hitItems.push(item)
              if (!hitRect) {
                hitRect = { top, left, bottom, width: r.width }
              }
              break
            }
          }
          continue
        }

        const range = rangeMapRef.current.get(item.id)
        if (!range) continue
        const rects = range.getClientRects()
        for (let i = 0; i < rects.length; i += 1) {
          const r = rects[i]
          if (x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2) {
            hitItems.push(item)
            if (!hitRect) {
              hitRect = { top: r.top, left: r.left, bottom: r.bottom, width: r.width }
            }
            break
          }
        }
      }

      if (hitItems.length > 0 && hitRect) {
        const displayItems = unlocked
          ? hitItems
          : hitItems.filter((item) => item.note.trim().length > 0)
        if (displayItems.length === 0) {
          setActivePopover(null)
          return
        }
        setActivePopover({
          annotations: displayItems,
          rect: {
            top: hitRect.top,
            left: hitRect.left,
            bottom: hitRect.bottom,
            width: hitRect.width,
          },
        })
      } else {
        setActivePopover(null)
      }
    }

    document.addEventListener('click', handleClick)
    return () => document.removeEventListener('click', handleClick)
  }, [annotations, unlocked])

  // Show pointer cursor when hovering clickable highlights
  React.useEffect(() => {
    const clickableItems = unlocked
      ? annotations
      : annotations.filter((item) => item.note.trim().length > 0)
    const contentRoot = document.querySelector<HTMLElement>('.bi-article-content')
    if (!contentRoot || clickableItems.length === 0) {
      if (contentRoot) contentRoot.style.cursor = ''
      return
    }

    let isPointer = false
    let hoverRafId: number | null = null
    let lastClientX = 0
    let lastClientY = 0
    const setCursor = (next: boolean) => {
      if (isPointer === next) return
      isPointer = next
      contentRoot.style.cursor = next ? 'pointer' : ''
    }

    const handleMouseMove = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      if (!target || target.closest('a, button, input, textarea')) {
        if (hoverRafId !== null) {
          window.cancelAnimationFrame(hoverRafId)
          hoverRafId = null
        }
        setCursor(false)
        return
      }
      lastClientX = event.clientX
      lastClientY = event.clientY
      if (hoverRafId !== null) return
      hoverRafId = window.requestAnimationFrame(() => {
        hoverRafId = null
        const rootRect = contentRoot.getBoundingClientRect()
        const x = lastClientX
        const y = lastClientY
        for (const item of clickableItems) {
          const cachedRects = rectsMapRef.current.get(item.id)
          if (cachedRects && cachedRects.length > 0) {
            for (const r of cachedRects) {
              const top = rootRect.top + r.top
              const left = rootRect.left + r.left
              const right = left + r.width
              const bottom = top + r.height
              if (x >= left - 2 && x <= right + 2 && y >= top - 2 && y <= bottom + 2) {
                setCursor(true)
                return
              }
            }
            continue
          }

          const range = rangeMapRef.current.get(item.id)
          if (!range) continue
          const rects = range.getClientRects()
          for (let i = 0; i < rects.length; i += 1) {
            const r = rects[i]
            if (x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2) {
              setCursor(true)
              return
            }
          }
        }
        setCursor(false)
      })
    }

    const handleMouseLeave = () => {
      if (hoverRafId !== null) {
        window.cancelAnimationFrame(hoverRafId)
        hoverRafId = null
      }
      setCursor(false)
    }

    contentRoot.addEventListener('mousemove', handleMouseMove, { passive: true })
    contentRoot.addEventListener('mouseleave', handleMouseLeave)
    return () => {
      if (hoverRafId !== null) window.cancelAnimationFrame(hoverRafId)
      contentRoot.removeEventListener('mousemove', handleMouseMove)
      contentRoot.removeEventListener('mouseleave', handleMouseLeave)
      contentRoot.style.cursor = ''
    }
  }, [annotations, unlocked])

  // Keep activePopover in sync when annotations are updated/deleted
  React.useEffect(() => {
    setActivePopover((prev) => {
      if (!prev) return null
      const ids = new Set(prev.annotations.map((item) => item.id))
      const updated = annotations.filter((item) => ids.has(item.id))
      if (updated.length === 0) return null
      return { ...prev, annotations: updated }
    })
  }, [annotations])

  const unlock = React.useCallback(
    async (passcode: string) => {
      try {
        const res = await fetch('/api/annotations/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passcode }),
        })
        const data = (await res.json().catch(() => ({}))) as {
          unlocked?: boolean
          role?: AnnotationActorRole
          error?: string
        }
        if (!res.ok || !data.unlocked) {
          return { ok: false, error: data.error || '解锁失败' }
        }
        const nextRole = data.role ?? 'admin'
        cachedAuthSession = { unlocked: true, role: nextRole, configured: true }
        setUnlocked(true)
        setRole(nextRole)
        await fetchAnnotationsFromBff()
        return { ok: true }
      } catch {
        return { ok: false, error: '网络错误，请稍后重试' }
      }
    },
    [fetchAnnotationsFromBff],
  )

  const lock = React.useCallback(async () => {
    try {
      await fetch('/api/annotations/auth', { method: 'DELETE' })
    } finally {
      cachedAuthSession = { unlocked: false, role: 'guest', configured: true }
      setUnlocked(false)
      setRole('guest')
      setPendingSelection(null)
      setRawAnnotations((prev) => prev.filter((item) => item.visibility === 'public'))
    }
  }, [])

  const createAnnotation = React.useCallback(
    async (input: {
      anchor: LibAnnotationAnchor
      color: LibAnnotationColor
      note?: string
      visibility?: LibAnnotationVisibility
      openPopover?: {
        rect: { top: number; left: number; bottom: number; width: number }
        placement?: 'above' | 'below'
      }
    }): Promise<LibAnnotation | null> => {
      const res = await fetch('/api/annotations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entrySlug,
          color: input.color,
          note: input.note ?? '',
          visibility: input.visibility ?? 'public',
          anchor: input.anchor,
        }),
      })

      if (!res.ok) return null
      const data = (await res.json()) as { doc?: LibAnnotation }
      if (!data.doc) return null

      setRawAnnotations((prev) => [...prev, data.doc!])
      setPendingSelection(null)
      if (input.openPopover) {
        setActivePopover({
          annotations: [data.doc],
          rect: input.openPopover.rect,
          placement: input.openPopover.placement,
        })
      }
      window.getSelection()?.removeAllRanges()
      return data.doc
    },
    [entrySlug],
  )

  const updateAnnotation = React.useCallback(
    async (
      id: string,
      patch: {
        color?: LibAnnotationColor
        note?: string
        visibility?: LibAnnotationVisibility
      },
    ): Promise<LibAnnotation | null> => {
      const res = await fetch(`/api/annotations/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      if (!res.ok) return null
      const data = (await res.json()) as { doc?: LibAnnotation }
      if (!data.doc) return null

      setRawAnnotations((prev) => prev.map((item) => (item.id === id ? data.doc! : item)))
      return data.doc
    },
    [],
  )

  const deleteAnnotation = React.useCallback(async (id: string): Promise<boolean> => {
    const res = await fetch(`/api/annotations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
    if (!res.ok) return false
    setRawAnnotations((prev) => prev.filter((item) => item.id !== id))
    return true
  }, [])

  const flashRange = React.useCallback((range: Range) => {
    const contentRoot = document.querySelector('.bi-article-content')
    if (!contentRoot) return
    const overlay = getOrCreateOverlay(contentRoot)
    for (const old of overlay.querySelectorAll('[data-ann-flash="true"]')) {
      old.remove()
    }
    const rootRect = contentRoot.getBoundingClientRect()
    const rects = collectNormalizedRects(range, rootRect)
    for (const r of rects) {
      const el = document.createElement('div')
      el.setAttribute('data-ann-flash', 'true')
      el.className = 'lib-ann-rect lib-ann-rect--flash'
      el.style.top = `${r.top}px`
      el.style.left = `${r.left}px`
      el.style.width = `${r.width}px`
      el.style.height = `${r.height}px`
      overlay.appendChild(el)
    }
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current)
    }
    flashTimerRef.current = window.setTimeout(() => {
      for (const old of overlay.querySelectorAll('[data-ann-flash="true"]')) {
        old.remove()
      }
      flashTimerRef.current = null
    }, 1400)
  }, [])

  const scrollToAnnotation = React.useCallback(
    (
      annotation: LibAnnotation,
      options?: { openPopover?: boolean; recordJumpOrigin?: boolean },
    ) => {
      const contentRoot = document.querySelector('.bi-article-content')
      if (!contentRoot) return

      scrollActionCleanupRef.current?.()
      scrollActionCleanupRef.current = null

      const shouldOpenPopover = Boolean(
        options?.openPopover && annotation.note.trim().length > 0,
      )
      const shouldRecordOrigin = options?.recordJumpOrigin !== false
      let recordedOrigin = false
      if (shouldOpenPopover) {
        setActivePopover(null)
      }

      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

      const openPopoverIfVisible = () => {
        if (!shouldOpenPopover) return
        const resolved = resolveAnchorToRange(contentRoot, annotation.anchor)
        if (!resolved) return
        const r = resolved.getBoundingClientRect()
        if (r.width === 0 && r.height === 0) return
        if (r.bottom < 60 || r.top > window.innerHeight) return
        setActivePopover({
          annotations: [annotation],
          rect: {
            top: r.top,
            left: r.left,
            bottom: r.bottom,
            width: r.width,
          },
        })
      }

      const scheduleAfterScrollSettle = (distance: number, onSettled: () => void) => {
        if (distance <= 4 || reducedMotion) {
          let rafId: number | null = window.requestAnimationFrame(() => {
            rafId = null
            scrollActionCleanupRef.current = null
            onSettled()
          })
          scrollActionCleanupRef.current = () => {
            if (rafId !== null) {
              window.cancelAnimationFrame(rafId)
              rafId = null
            }
          }
          return
        }

        let done = false
        let idleTimer: number | null = null
        let maxTimer: number | null = null

        const cleanup = () => {
          if (idleTimer !== null) {
            window.clearTimeout(idleTimer)
            idleTimer = null
          }
          if (maxTimer !== null) {
            window.clearTimeout(maxTimer)
            maxTimer = null
          }
          window.removeEventListener('scroll', onScroll)
          window.removeEventListener('scrollend', finish)
          window.removeEventListener('wheel', cancel)
          window.removeEventListener('touchstart', cancel)
          window.removeEventListener('pointerdown', cancel)
          if (scrollActionCleanupRef.current === cancel) {
            scrollActionCleanupRef.current = null
          }
        }

        const cancel = () => {
          if (done) return
          done = true
          cleanup()
        }

        const finish = () => {
          if (done) return
          done = true
          cleanup()
          onSettled()
        }

        const onScroll = () => {
          if (idleTimer !== null) window.clearTimeout(idleTimer)
          idleTimer = window.setTimeout(finish, 90)
        }

        window.addEventListener('scroll', onScroll, { passive: true })
        window.addEventListener('scrollend', finish, { once: true })
        window.addEventListener('wheel', cancel, { passive: true, once: true })
        window.addEventListener('touchstart', cancel, { passive: true, once: true })
        window.addEventListener('pointerdown', cancel, { passive: true, once: true })
        maxTimer = window.setTimeout(finish, 650)
        scrollActionCleanupRef.current = cancel
      }

      const scrollToYClamped = (rawTargetY: number): number => {
        const maxScrollY = Math.max(
          0,
          document.documentElement.scrollHeight - window.innerHeight,
        )
        const clampedY = Math.min(maxScrollY, Math.max(0, rawTargetY))
        const distance = Math.abs(window.scrollY - clampedY)
        if (shouldRecordOrigin && !recordedOrigin) {
          recordedOrigin = true
          window.dispatchEvent(
            new CustomEvent('lib:record-jump-origin', {
              detail: { expectedNextY: Math.round(clampedY) },
            }),
          )
        }
        if (distance > 1) {
          window.scrollTo({
            top: clampedY,
            behavior: reducedMotion ? 'auto' : 'smooth',
          })
        }
        return distance
      }

      const highlightTarget = () => {
        const range = resolveAnchorToRange(contentRoot, annotation.anchor)
        if (!range) return
        flashRange(range)
        syncHighlights()
        if (!shouldOpenPopover) return

        const r = range.getBoundingClientRect()
        if (r.top < 76 || r.bottom > window.innerHeight - 60) {
          const distance = scrollToYClamped(window.scrollY + r.top - window.innerHeight * 0.34)
          scheduleAfterScrollSettle(distance, openPopoverIfVisible)
        } else {
          openPopoverIfVisible()
        }
      }

      if (isAnchorCollapsedInDom(contentRoot, annotation.anchor)) {
        let stepTimer: number | null = null
        let expandTimer: number | null = null
        const cancelCollapsed = () => {
          if (stepTimer !== null) {
            window.clearTimeout(stepTimer)
            stepTimer = null
          }
          if (expandTimer !== null) {
            window.clearTimeout(expandTimer)
            expandTimer = null
          }
          if (scrollActionCleanupRef.current === cancelCollapsed) {
            scrollActionCleanupRef.current = null
          }
        }
        scrollActionCleanupRef.current = cancelCollapsed

        const triggerExpand = () => {
          window.dispatchEvent(
            new CustomEvent('lib:expand-block', {
              detail: { blockId: annotation.anchor.blockId },
            }),
          )
          expandTimer = window.setTimeout(() => {
            expandTimer = null
            if (scrollActionCleanupRef.current === cancelCollapsed) {
              scrollActionCleanupRef.current = null
            }
            highlightTarget()
          }, 240)
        }

        // 1. Scroll to the visible parent block first
        const selector = `[data-ann-block="${CSS.escape(annotation.anchor.blockId)}"]`
        const blockEl = contentRoot.querySelector<HTMLElement>(selector)
        if (blockEl) {
          const rect = blockEl.getBoundingClientRect()
          const distance = scrollToYClamped(window.scrollY + rect.top - window.innerHeight * 0.32)

          // 2. Expand after scroll settles, then flash highlight once transition ends
          const scrollWait =
            distance < 80 || reducedMotion
              ? 80
              : Math.min(480, Math.max(260, distance * 0.25))
          stepTimer = window.setTimeout(() => {
            stepTimer = null
            triggerExpand()
          }, scrollWait)
          return
        }

        triggerExpand()
        return
      }

      const range = resolveAnchorToRange(contentRoot, annotation.anchor)
      if (!range) {
        window.dispatchEvent(new CustomEvent('lib:hydrate-rich-markdown'))
        const blockEl = contentRoot.querySelector<HTMLElement>(
          `[data-ann-block="${CSS.escape(annotation.anchor.blockId)}"]`,
        )
        if (!blockEl) return
        const blockRect = blockEl.getBoundingClientRect()
        const distance = scrollToYClamped(
          window.scrollY + blockRect.top - window.innerHeight * 0.34,
        )
        scheduleAfterScrollSettle(distance, () => {
          syncHighlights()
          const hydratedRange = resolveAnchorToRange(contentRoot, annotation.anchor)
          if (hydratedRange) {
            flashRange(hydratedRange)
            if (shouldOpenPopover) openPopoverIfVisible()
          }
        })
        return
      }
      const rect = range.getBoundingClientRect()
      const distance = scrollToYClamped(window.scrollY + rect.top - window.innerHeight * 0.34)
      flashRange(range)
      syncHighlights()
      if (shouldOpenPopover) {
        scheduleAfterScrollSettle(distance, openPopoverIfVisible)
      }
    },
    [flashRange, syncHighlights],
  )

  // Consume one-shot ?locateAnnotation=<id> once content (and private annotations if unlocked) are ready
  React.useEffect(() => {
    const targetId = pendingLocateIdRef.current
    if (!targetId || !contentReady || typeof window === 'undefined') return

    const clearLocateParam = () => {
      const searchParams = new URLSearchParams(window.location.search)
      if (!searchParams.has('locateAnnotation')) return
      searchParams.delete('locateAnnotation')
      const nextSearch = searchParams.toString()
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`
      window.history.replaceState(window.history.state, '', nextUrl)
    }

    const matched = annotations.find((item) => item.id === targetId)
    if (matched) {
      pendingLocateIdRef.current = null
      clearLocateParam()
      locateRafRef.current = window.requestAnimationFrame(() => {
        locateRafRef.current = window.requestAnimationFrame(() => {
          locateRafRef.current = null
          scrollToAnnotation(matched, { recordJumpOrigin: false })
        })
      })
      return
    }

    if (authChecked && privateLoaded) {
      pendingLocateIdRef.current = null
      clearLocateParam()
    }
  }, [contentReady, annotations, authChecked, privateLoaded, scrollToAnnotation])

  const openPopoverForAnnotation = React.useCallback(
    (annotation: LibAnnotation) => {
      const contentRoot = document.querySelector('.bi-article-content')
      if (!contentRoot) return
      const range = resolveAnchorToRange(contentRoot, annotation.anchor)
      if (!range) return
      const rect = range.getBoundingClientRect()
      setActivePopover({
        annotations: [annotation],
        rect: {
          top: rect.top,
          left: rect.left,
          bottom: rect.bottom,
          width: rect.width,
        },
      })
    },
    [],
  )

  const hasClickableHighlightAtPoint = React.useCallback(
    (x: number, y: number): boolean => {
      if (annotations.length === 0) return false
      const contentRoot = document.querySelector('.bi-article-content')
      const rootRect = contentRoot?.getBoundingClientRect() ?? null
      for (const item of annotations) {
        if (!unlocked && item.note.trim().length === 0) continue
        const cachedRects = rectsMapRef.current.get(item.id)
        if (rootRect && cachedRects && cachedRects.length > 0) {
          for (const r of cachedRects) {
            const top = rootRect.top + r.top
            const left = rootRect.left + r.left
            const right = left + r.width
            const bottom = top + r.height
            if (x >= left - 2 && x <= right + 2 && y >= top - 2 && y <= bottom + 2) {
              return true
            }
          }
          continue
        }
        const range = rangeMapRef.current.get(item.id)
        if (!range) continue
        const rects = range.getClientRects()
        for (let i = 0; i < rects.length; i += 1) {
          const r = rects[i]
          if (x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2) {
            return true
          }
        }
      }
      return false
    },
    [annotations, unlocked],
  )

  const pendingSelectionRef = React.useRef(pendingSelection)
  pendingSelectionRef.current = pendingSelection
  const activePopoverRef = React.useRef(activePopover)
  activePopoverRef.current = activePopover
  const hasClickableHighlightRef = React.useRef(hasClickableHighlightAtPoint)
  hasClickableHighlightRef.current = hasClickableHighlightAtPoint

  const tapGuardValue = React.useMemo<AnnotationTapGuardValue>(
    () => ({
      hasPendingSelection: () => Boolean(pendingSelectionRef.current),
      hasActiveInteraction: () =>
        Boolean(activePopoverRef.current || pendingSelectionRef.current),
      hasClickableHighlightAtPoint: (x: number, y: number) =>
        hasClickableHighlightRef.current(x, y),
    }),
    [],
  )

  const value = React.useMemo<AnnotationContextValue>(
    () => ({
      entrySlug,
      entryTitle,
      annotations,
      orphanedIds,
      unlocked,
      role,
      configured,
      authChecked,
      pendingSelection,
      activePopover,
      setDraftHighlight,
      clearPendingSelection: () => {
        setPendingSelection(null)
        setDraftHighlight(null)
        window.getSelection()?.removeAllRanges()
      },
      closePopover: () => setActivePopover(null),
      unlock,
      lock,
      createAnnotation,
      updateAnnotation,
      deleteAnnotation,
      scrollToAnnotation,
      openPopoverForAnnotation,
      hasClickableHighlightAtPoint,
    }),
    [
      entrySlug,
      entryTitle,
      annotations,
      orphanedIds,
      unlocked,
      role,
      configured,
      authChecked,
      pendingSelection,
      activePopover,
      unlock,
      lock,
      createAnnotation,
      updateAnnotation,
      deleteAnnotation,
      scrollToAnnotation,
      openPopoverForAnnotation,
      hasClickableHighlightAtPoint,
    ],
  )

  return (
    <AnnotationTapGuardContext.Provider value={tapGuardValue}>
      <AnnotationContext.Provider value={value}>{children}</AnnotationContext.Provider>
    </AnnotationTapGuardContext.Provider>
  )
}
