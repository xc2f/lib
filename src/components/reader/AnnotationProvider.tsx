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

interface HighlightApiWindow extends Window {
  Highlight?: new (...ranges: AbstractRange[]) => Set<AbstractRange>
}

interface HighlightApiCSS {
  highlights?: Map<string, Set<AbstractRange>>
}

const HIGHLIGHT_NAMES: Record<LibAnnotationColor, string> = {
  amber: 'lib-hl-amber',
  sage: 'lib-hl-sage',
  sky: 'lib-hl-sky',
  rose: 'lib-hl-rose',
}
const NOTED_HIGHLIGHT_NAME = 'lib-hl-noted'
const FLASH_HIGHLIGHT_NAME = 'lib-hl-flash'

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
  scrollToAnnotation: (annotation: LibAnnotation) => void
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

const AnnotationContext = React.createContext<AnnotationContextValue | null>(null)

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
  const [pendingSelection, setPendingSelection] = React.useState<CapturedSelection | null>(null)
  const [activePopover, setActivePopover] = React.useState<ActivePopoverState | null>(null)

  const rangeMapRef = React.useRef<Map<string, Range>>(new Map())
  const flashTimerRef = React.useRef<number | null>(null)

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

  // Check unlock session on mount
  React.useEffect(() => {
    let cancelled = false
    fetch('/api/annotations/auth', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { unlocked?: boolean; role?: AnnotationActorRole; configured?: boolean } | null) => {
        if (cancelled || !data) return
        const isUnlocked = Boolean(data.unlocked)
        setUnlocked(isUnlocked)
        setRole(data.role ?? 'guest')
        setConfigured(data.configured !== false)
        setAuthChecked(true)
        if (isUnlocked) {
          void fetchAnnotationsFromBff()
        }
      })
      .catch(() => {
        if (!cancelled) setAuthChecked(true)
      })
    return () => {
      cancelled = true
    }
  }, [fetchAnnotationsFromBff])

  const syncHighlights = React.useCallback(() => {
    const contentRoot = document.querySelector('.bi-article-content')
    if (!contentRoot) return

    const nextRangeMap = new Map<string, Range>()
    const nextOrphans = new Set<string>()
    const buckets: Record<LibAnnotationColor, Range[]> = {
      amber: [],
      sage: [],
      sky: [],
      rose: [],
    }
    const notedRanges: Range[] = []

    for (const item of annotations) {
      const range = resolveAnchorToRange(contentRoot, item.anchor)
      if (range) {
        nextRangeMap.set(item.id, range)
        buckets[item.color].push(range)
        if (item.note.trim().length > 0) {
          notedRanges.push(range)
        }
      } else if (!isAnchorCollapsedInDom(contentRoot, item.anchor)) {
        // Only mark orphaned if the container is actually missing or text drifted (not merely folded)
        nextOrphans.add(item.id)
      }
    }

    rangeMapRef.current = nextRangeMap
    setOrphanedIds(nextOrphans)

    const useOverlay = shouldUseOverlayHighlights()
    if (useOverlay) {
      const overlay = getOrCreateOverlay(contentRoot)
      const rootRect = contentRoot.getBoundingClientRect()
      const fragment = document.createDocumentFragment()

      for (const item of annotations) {
        const range = nextRangeMap.get(item.id)
        if (!range) continue
        const hasNote = item.note.trim().length > 0
        const rects = collectNormalizedRects(range, rootRect)
        for (const r of rects) {
          const el = document.createElement('div')
          el.className = `lib-ann-rect lib-ann-rect--${item.color}${hasNote ? ' lib-ann-rect--noted' : ''}`
          el.style.top = `${r.top}px`
          el.style.left = `${r.left}px`
          el.style.width = `${r.width}px`
          el.style.height = `${r.height}px`
          fragment.appendChild(el)
        }
      }

      // Preserve any active flash rects while replacing base highlight rects
      const activeFlashes = Array.from(
        overlay.querySelectorAll<HTMLElement>('[data-ann-flash="true"]'),
      )
      overlay.replaceChildren(fragment, ...activeFlashes)
      return
    }

    const win = window as HighlightApiWindow
    const cssApi = CSS as unknown as HighlightApiCSS
    if (typeof win.Highlight !== 'function' || !cssApi.highlights) return

    for (const color of Object.keys(HIGHLIGHT_NAMES) as LibAnnotationColor[]) {
      const name = HIGHLIGHT_NAMES[color]
      const list = buckets[color]
      if (list.length > 0) {
        cssApi.highlights.set(name, new win.Highlight(...list))
      } else {
        cssApi.highlights.delete(name)
      }
    }

    if (notedRanges.length > 0) {
      cssApi.highlights.set(NOTED_HIGHLIGHT_NAME, new win.Highlight(...notedRanges))
    } else {
      cssApi.highlights.delete(NOTED_HIGHLIGHT_NAME)
    }
  }, [annotations])

  // Re-sync highlights whenever annotations, bilingual mode, layout, or async blocks change
  React.useEffect(() => {
    let rafId: number | null = null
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
      window.setTimeout(scheduleSync, 230)
    }

    window.addEventListener('lib:content-ready', scheduleSync)
    window.addEventListener('lib:block-expanded', onBlockToggled)

    let resizeObserver: ResizeObserver | null = null
    if (shouldUseOverlayHighlights()) {
      const contentRoot = document.querySelector('.bi-article-content')
      if (contentRoot && typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(scheduleSync)
        resizeObserver.observe(contentRoot)
      }
      if (document.fonts?.ready) {
        void document.fonts.ready.then(scheduleSync)
      }
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      resizeObserver?.disconnect()
      window.removeEventListener('lib:content-ready', scheduleSync)
      window.removeEventListener('lib:block-expanded', onBlockToggled)
    }
  }, [syncHighlights, mode])

  // Cleanup CSS highlights & overlay on unmount
  React.useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current)
      }
      const overlay = document.querySelector('.bi-article-content > [data-ann-overlay="true"]')
      overlay?.remove()
      const cssApi = CSS as unknown as HighlightApiCSS
      if (!cssApi.highlights) return
      for (const name of Object.values(HIGHLIGHT_NAMES)) {
        cssApi.highlights.delete(name)
      }
      cssApi.highlights.delete(NOTED_HIGHLIGHT_NAME)
      cssApi.highlights.delete(FLASH_HIGHLIGHT_NAME)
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

      if (!target.closest('.bi-article-content')) {
        setActivePopover(null)
        return
      }

      const x = event.clientX
      const y = event.clientY
      const hitItems: LibAnnotation[] = []
      let hitRect: DOMRect | null = null

      for (const item of annotations) {
        const range = rangeMapRef.current.get(item.id)
        if (!range) continue
        const rects = range.getClientRects()
        for (let i = 0; i < rects.length; i += 1) {
          const r = rects[i]
          if (x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2) {
            hitItems.push(item)
            if (!hitRect) hitRect = r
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
    const setCursor = (next: boolean) => {
      if (isPointer === next) return
      isPointer = next
      contentRoot.style.cursor = next ? 'pointer' : ''
    }

    const handleMouseMove = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      if (!target || target.closest('a, button, input, textarea')) {
        setCursor(false)
        return
      }
      const x = event.clientX
      const y = event.clientY
      for (const item of clickableItems) {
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
    }

    const handleMouseLeave = () => setCursor(false)

    contentRoot.addEventListener('mousemove', handleMouseMove, { passive: true })
    contentRoot.addEventListener('mouseleave', handleMouseLeave)
    return () => {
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
        setUnlocked(true)
        setRole(data.role ?? 'admin')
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
    if (shouldUseOverlayHighlights()) {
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
      return
    }

    const win = window as HighlightApiWindow
    const cssApi = CSS as unknown as HighlightApiCSS
    if (typeof win.Highlight !== 'function' || !cssApi.highlights) return

    cssApi.highlights.set(FLASH_HIGHLIGHT_NAME, new win.Highlight(range))
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current)
    }
    flashTimerRef.current = window.setTimeout(() => {
      cssApi.highlights?.delete(FLASH_HIGHLIGHT_NAME)
      flashTimerRef.current = null
    }, 1400)
  }, [])

  const scrollToAnnotation = React.useCallback(
    (annotation: LibAnnotation) => {
      const contentRoot = document.querySelector('.bi-article-content')
      if (!contentRoot) return

      const highlightTarget = () => {
        const range = resolveAnchorToRange(contentRoot, annotation.anchor)
        if (!range) return
        flashRange(range)
        syncHighlights()
      }

      if (isAnchorCollapsedInDom(contentRoot, annotation.anchor)) {
        // 1. Scroll to the visible parent block first
        const selector = `[data-ann-block="${CSS.escape(annotation.anchor.blockId)}"]`
        const blockEl = contentRoot.querySelector<HTMLElement>(selector)
        if (blockEl) {
          const rect = blockEl.getBoundingClientRect()
          const targetY = window.scrollY + rect.top - window.innerHeight * 0.32
          const distance = Math.abs(window.scrollY - Math.max(0, targetY))
          window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' })

          // 2. Expand after scroll settles, then flash highlight once transition ends
          const scrollWait = distance < 80 ? 80 : Math.min(480, Math.max(260, distance * 0.25))
          window.setTimeout(() => {
            window.dispatchEvent(
              new CustomEvent('lib:expand-block', {
                detail: { blockId: annotation.anchor.blockId },
              }),
            )
            window.setTimeout(highlightTarget, 240)
          }, scrollWait)
          return
        }

        window.dispatchEvent(
          new CustomEvent('lib:expand-block', {
            detail: { blockId: annotation.anchor.blockId },
          }),
        )
        window.setTimeout(highlightTarget, 240)
        return
      }

      const range = resolveAnchorToRange(contentRoot, annotation.anchor)
      if (!range) return
      const rect = range.getBoundingClientRect()
      const targetY = window.scrollY + rect.top - window.innerHeight * 0.34
      window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' })
      flashRange(range)
      syncHighlights()
    },
    [flashRange, syncHighlights],
  )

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
      for (const item of annotations) {
        if (!unlocked && item.note.trim().length === 0) continue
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
      clearPendingSelection: () => {
        setPendingSelection(null)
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

  return <AnnotationContext.Provider value={value}>{children}</AnnotationContext.Provider>
}
