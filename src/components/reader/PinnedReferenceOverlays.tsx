'use client'

import {
  Check,
  Copy,
  GripVertical,
  HardDrive,
  Minimize2,
  Pin,
  Sparkles,
  SquareDashedMousePointer,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import dynamic from 'next/dynamic'
import * as React from 'react'
import { createPortal } from 'react-dom'

import { useOptionalAnnotations } from '@/components/reader/AnnotationProvider'
import {
  useOptionalPinnedBlocks,
  useSelectionPinActive,
} from '@/components/reader/PinnedBlocksProvider'
import { captureSelectionAnchor } from '@/lib/annotations'
import { clamp, cn } from '@/lib/utils'

const PinnedReferenceList = dynamic(
  () =>
    import('@/components/reader/PinnedReferenceList').then(
      (mod) => mod.PinnedReferenceList,
    ),
  { ssr: false },
)

const PinnedStorageManagerModal = dynamic(
  () =>
    import('@/components/reader/PinnedStorageManagerModal').then(
      (mod) => mod.PinnedStorageManagerModal,
    ),
  { ssr: false },
)

interface SelectionDraft {
  text: string
  locateBlockId: string | null
  rect: {
    top: number
    bottom: number
    left: number
    width: number
    viewportTop: number
  }
}

function isInsideAnnotationUi(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  return Boolean(target.closest('[data-annotation-ui="true"]'))
}

function getElementFromNode(node: Node | null): Element | null {
  if (!node) return null
  return node.nodeType === Node.ELEMENT_NODE
    ? (node as Element)
    : node.parentElement
}

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect

function measureArticleCenterX(): number | null {
  if (typeof document === 'undefined') return null
  const el =
    document.querySelector<HTMLElement>('.bi-article-content') ??
    document.querySelector<HTMLElement>('article')
  if (!el) return null
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0) return null
  return Math.round(rect.left + rect.width / 2)
}

function useArticleCenterX(enabled: boolean): number | null {
  const [centerX, setCenterX] = React.useState<number | null>(null)

  useIsomorphicLayoutEffect(() => {
    if (!enabled || typeof document === 'undefined') {
      setCenterX(null)
      return
    }

    const measure = () => {
      setCenterX(measureArticleCenterX())
    }

    measure()

    const target =
      document.querySelector<HTMLElement>('.bi-article-content') ??
      document.querySelector<HTMLElement>('article')
    const resizeObserver =
      target && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(measure)
        : null
    if (target) resizeObserver?.observe(target)

    window.addEventListener('resize', measure, { passive: true })
    return () => {
      resizeObserver?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [enabled])

  if (!enabled) return null
  return centerX ?? measureArticleCenterX()
}

function SelectionPinPopover() {
  const pinnedCtx = useOptionalPinnedBlocks()
  const annotationCtx = useOptionalAnnotations()
  const [draft, setDraft] = React.useState<SelectionDraft | null>(null)
  const [copied, setCopied] = React.useState(false)
  const [copiedPrompt, setCopiedPrompt] = React.useState(false)
  const copyTimerRef = React.useRef<number | null>(null)
  const pendingSelectionRef = React.useRef(Boolean(annotationCtx?.pendingSelection))
  pendingSelectionRef.current = Boolean(annotationCtx?.pendingSelection)
  const unlockedRef = React.useRef(Boolean(annotationCtx?.unlocked))
  unlockedRef.current = Boolean(annotationCtx?.unlocked)
  const mouseDownRef = React.useRef(false)

  const isVisible = Boolean(
    pinnedCtx &&
      !pinnedCtx.marqueeActive &&
      draft &&
      !annotationCtx?.pendingSelection,
  )

  const setSelectionPinActive = pinnedCtx?.setSelectionPinActive

  React.useEffect(() => {
    if (!setSelectionPinActive) return
    setSelectionPinActive(isVisible)
    return () => {
      setSelectionPinActive(false)
    }
  }, [setSelectionPinActive, isVisible])

  // Yield immediately whenever the full annotation selection toolbar or marquee mode is active
  React.useEffect(() => {
    if (annotationCtx?.pendingSelection || pinnedCtx?.marqueeActive) {
      setDraft(null)
    }
  }, [annotationCtx?.pendingSelection, pinnedCtx?.marqueeActive])

  React.useEffect(() => {
    setCopied(false)
    setCopiedPrompt(false)
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = null
    }
  }, [draft])

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const hasPinnedCtx = Boolean(pinnedCtx)
  const marqueeActive = Boolean(pinnedCtx?.marqueeActive)

  React.useEffect(() => {
    if (!hasPinnedCtx || marqueeActive) return
    let timer: number | null = null

    const readSelectionDraft = () => {
      if (pendingSelectionRef.current) {
        setDraft(null)
        return
      }

      const sel = window.getSelection()
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        setDraft(null)
        return
      }

      // Yield immediately when unlocked and the selection is handled by the full annotation toolbar
      if (unlockedRef.current && captureSelectionAnchor(sel)) {
        setDraft(null)
        return
      }

      const text = sel.toString().trim()
      if (text.length < 2) {
        setDraft(null)
        return
      }

      const range = sel.getRangeAt(0)
      const startEl = getElementFromNode(range.startContainer)
      const endEl = getElementFromNode(range.endContainer)
      if (!startEl || !endEl) {
        setDraft(null)
        return
      }

      const startRoot = startEl.closest('.bi-article-content')
      const endRoot = endEl.closest('.bi-article-content')
      if (!startRoot || startRoot !== endRoot) {
        setDraft(null)
        return
      }

      if (
        startEl.closest('input, textarea, select, [contenteditable="true"]') ||
        endEl.closest('input, textarea, select, [contenteditable="true"]')
      ) {
        setDraft(null)
        return
      }

      const rawRect = range.getBoundingClientRect()
      if (rawRect.width < 2 && rawRect.height < 2) {
        setDraft(null)
        return
      }

      const locateBlockId =
        startEl.closest<HTMLElement>('[data-block-id]')?.getAttribute('data-block-id') ??
        endEl.closest<HTMLElement>('[data-block-id]')?.getAttribute('data-block-id') ??
        null

      setDraft({
        text: text.length > 1600 ? `${text.slice(0, 1600)}…` : text,
        locateBlockId,
        rect: {
          top: rawRect.top + window.scrollY,
          bottom: rawRect.bottom + window.scrollY,
          left: rawRect.left + window.scrollX,
          width: rawRect.width,
          viewportTop: rawRect.top,
        },
      })
    }

    const scheduleRead = (delayMs: number) => {
      if (timer !== null) window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        timer = null
        readSelectionDraft()
      }, delayMs)
    }

    const handleSelectionEnd = (event: MouseEvent | TouchEvent) => {
      if (event.type === 'mouseup') {
        mouseDownRef.current = false
        if ((event as MouseEvent).button !== 0) return
      }
      if (isInsideAnnotationUi(event.target)) return
      // Run slightly after AnnotationProvider (10ms) so unlocked single-block selections use the full toolbar
      scheduleRead(28)
    }

    const handleMouseDown = (event: MouseEvent) => {
      if (event.button === 0) {
        mouseDownRef.current = true
      }
      if (isInsideAnnotationUi(event.target)) return
      setDraft(null)
    }

    const handleSelectionChange = () => {
      if (mouseDownRef.current) return
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed || sel.rangeCount === 0 || !sel.toString().trim()) {
        if (timer !== null) {
          window.clearTimeout(timer)
          timer = null
        }
        setDraft(null)
        return
      }
      // Mobile browsers often fire selectionchange without touchend when dragging selection handles
      scheduleRead(80)
    }

    document.addEventListener('mouseup', handleSelectionEnd)
    document.addEventListener('touchend', handleSelectionEnd)
    document.addEventListener('mousedown', handleMouseDown)
    document.addEventListener('selectionchange', handleSelectionChange)

    return () => {
      if (timer !== null) window.clearTimeout(timer)
      document.removeEventListener('mouseup', handleSelectionEnd)
      document.removeEventListener('touchend', handleSelectionEnd)
      document.removeEventListener('mousedown', handleMouseDown)
      document.removeEventListener('selectionchange', handleSelectionChange)
    }
  }, [hasPinnedCtx, marqueeActive])

  React.useEffect(() => {
    if (!draft) return
    const onScroll = () => {
      const viewTop = window.scrollY + 60
      const viewBottom = window.scrollY + window.innerHeight
      if (draft.rect.bottom < viewTop || draft.rect.top > viewBottom) {
        setDraft(null)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDraft(null)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [draft])

  if (
    !pinnedCtx ||
    pinnedCtx.marqueeActive ||
    !draft ||
    annotationCtx?.pendingSelection ||
    typeof document === 'undefined'
  ) {
    return null
  }

  const viewportWidth = window.innerWidth
  const isMobile = viewportWidth < 1024
  const pillWidth = 168
  const left = clamp(
    draft.rect.left + draft.rect.width / 2 - pillWidth / 2,
    12,
    Math.max(12, viewportWidth - pillWidth - 12),
  )
  const placeBelow = draft.rect.viewportTop < 110
  const top = placeBelow ? draft.rect.bottom + 8 : draft.rect.top - 8

  const copyPlainText = async (content: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(content)
      return true
    } catch {
      try {
        const textarea = document.createElement('textarea')
        textarea.value = content
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        const ok = document.execCommand('copy')
        document.body.removeChild(textarea)
        return ok
      } catch {
        return false
      }
    }
  }

  const handlePin = () => {
    pinnedCtx.togglePin({
      blockId: draft.locateBlockId,
      kind: 'excerpt',
      label: '摘录',
      payload: {
        kind: 'excerpt',
        text: draft.text,
      },
    })
    window.getSelection()?.removeAllRanges()
    setDraft(null)
  }

  const handleCopy = async () => {
    if (copied) return
    if (await copyPlainText(draft.text)) {
      setCopied(true)
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null
        setCopied(false)
        setDraft(null)
      }, 700)
    }
  }

  const handleCopyAiPrompt = async () => {
    if (copiedPrompt) return
    const title = annotationCtx?.entryTitle || document.title || '本文'
    const pageUrl = `${window.location.origin}${window.location.pathname}`
    const prompt = [
      `我正在阅读《${title}》（${pageUrl}），请结合上下文帮我深入解释下面这段内容：`,
      '',
      `> ${draft.text.replace(/\n/g, '\n> ')}`,
      '',
      '请说明核心概念、背后的直觉以及容易忽略的细节。',
    ].join('\n')
    if (await copyPlainText(prompt)) {
      setCopiedPrompt(true)
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null
        setCopiedPrompt(false)
        setDraft(null)
      }, 800)
    }
  }

  const popover = (
    <div
      data-annotation-ui="true"
      role="dialog"
      aria-label="划选快捷操作"
      style={
        isMobile
          ? undefined
          : {
              position: 'absolute',
              top,
              left,
              transform: placeBelow ? undefined : 'translateY(-100%)',
            }
      }
      className={cn(
        'lib-surface-popover animate-in fade-in-0 zoom-in-[0.98] z-50 inline-flex items-center gap-0.5 p-1 text-xs duration-150',
        isMobile
          ? 'fixed inset-x-3 bottom-[max(1.25rem,calc(0.5rem+env(safe-area-inset-bottom)))] mx-auto w-fit rounded-xl'
          : 'rounded-lg',
      )}
    >
      <button
        type="button"
        onClick={handlePin}
        className={cn(
          'inline-flex items-center gap-1.5 font-medium text-foreground/90 transition-colors hover:bg-muted/80 hover:text-primary active:scale-95',
          isMobile ? 'h-8 rounded-lg px-2.5' : 'rounded-md px-2.5 py-1',
        )}
      >
        <Pin className="h-3.5 w-3.5 text-primary" strokeWidth={1.8} />
        <span>钉住</span>
      </button>

      <span className="h-3.5 w-px bg-border/75" aria-hidden="true" />

      <button
        type="button"
        onClick={() => void handleCopy()}
        title={copied ? '已复制' : '复制选中文本'}
        aria-label={copied ? '已复制' : '复制选中文本'}
        className={cn(
          'inline-flex items-center justify-center text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground active:scale-95',
          isMobile ? 'h-8 w-8 rounded-lg' : 'h-7 w-7 rounded-md',
        )}
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-[#4D8260] dark:text-[#78AE8B]" strokeWidth={2.25} />
        ) : (
          <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
        )}
      </button>

      <button
        type="button"
        onClick={() => void handleCopyAiPrompt()}
        title={copiedPrompt ? '已复制 AI 提问模板' : '复制为带上下文的 AI 提问'}
        aria-label={copiedPrompt ? '已复制 AI 提问模板' : '复制为带上下文的 AI 提问'}
        className={cn(
          'inline-flex items-center justify-center text-muted-foreground transition-colors hover:bg-muted/80 hover:text-primary active:scale-95',
          isMobile ? 'h-8 w-8 rounded-lg' : 'h-7 w-7 rounded-md',
        )}
      >
        {copiedPrompt ? (
          <Check className="h-3.5 w-3.5 text-[#4D8260] dark:text-[#78AE8B]" strokeWidth={2.25} />
        ) : (
          <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
        )}
      </button>

      {isMobile && (
        <button
          type="button"
          onClick={() => setDraft(null)}
          aria-label="关闭"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      )}
    </div>
  )

  return createPortal(popover, document.body)
}

interface MarqueeBox {
  startDocX: number
  startDocY: number
  currDocX: number
  currDocY: number
}

function clearMarqueeHitHighlights() {
  if (typeof document === 'undefined') return
  document.querySelectorAll<HTMLElement>('[data-marquee-hit="true"]').forEach((el) => {
    el.removeAttribute('data-marquee-hit')
  })
}

function collectIntersectingBlocks(box: MarqueeBox): string[] {
  if (typeof document === 'undefined') return []
  const left = Math.min(box.startDocX, box.currDocX)
  const right = Math.max(box.startDocX, box.currDocX)
  const top = Math.min(box.startDocY, box.currDocY)
  const bottom = Math.max(box.startDocY, box.currDocY)

  const scrollX = window.scrollX
  const scrollY = window.scrollY

  const hitIds: string[] = []
  const nodes = document.querySelectorAll<HTMLElement>(
    '.bi-article-content [data-block-id]',
  )
  nodes.forEach((el) => {
    const id = el.getAttribute('data-block-id')
    if (!id) return
    const rect = el.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) {
      el.removeAttribute('data-marquee-hit')
      return
    }
    const elLeft = rect.left + scrollX
    const elRight = rect.right + scrollX
    const elTop = rect.top + scrollY
    const elBottom = rect.bottom + scrollY

    const intersects =
      elRight >= left && elLeft <= right && elBottom >= top && elTop <= bottom
    if (intersects) {
      el.setAttribute('data-marquee-hit', 'true')
      hitIds.push(id)
    } else {
      el.removeAttribute('data-marquee-hit')
    }
  })

  return hitIds
}

function MarqueeSelectOverlay() {
  const pinnedCtx = useOptionalPinnedBlocks()
  const annotationCtx = useOptionalAnnotations()
  const [box, setBox] = React.useState<MarqueeBox | null>(null)
  const [hitCount, setHitCount] = React.useState(0)
  const boxRef = React.useRef<MarqueeBox | null>(null)
  const hitIdsRef = React.useRef<string[]>([])
  const activePointerIdRef = React.useRef<number | null>(null)
  const lastClientRef = React.useRef<{ x: number; y: number } | null>(null)
  const autoScrollRafRef = React.useRef<number | null>(null)
  const pinnedCtxRef = React.useRef(pinnedCtx)
  pinnedCtxRef.current = pinnedCtx
  const annotationCtxRef = React.useRef(annotationCtx)
  annotationCtxRef.current = annotationCtx

  const hasPinnedCtx = Boolean(pinnedCtx)
  const active = Boolean(pinnedCtx?.marqueeActive)
  const articleCenterX = useArticleCenterX(active)

  React.useEffect(() => {
    const stopAutoScroll = () => {
      if (autoScrollRafRef.current !== null) {
        window.cancelAnimationFrame(autoScrollRafRef.current)
        autoScrollRafRef.current = null
      }
    }

    const resetDragState = () => {
      stopAutoScroll()
      clearMarqueeHitHighlights()
      activePointerIdRef.current = null
      lastClientRef.current = null
      boxRef.current = null
      hitIdsRef.current = []
      setBox(null)
      setHitCount(0)
    }

    if (!active || !hasPinnedCtx) {
      resetDragState()
      return
    }

    // Clear competing overlays / selections so touch & mouse dragging have an unobstructed surface
    window.getSelection()?.removeAllRanges()
    pinnedCtxRef.current?.setMobileExpanded(false)
    annotationCtxRef.current?.clearPendingSelection()
    annotationCtxRef.current?.closePopover()

    const prevHtmlTouchAction = document.documentElement.style.touchAction
    const prevUserSelect = document.body.style.userSelect
    const prevWebkitUserSelect = document.body.style.getPropertyValue('-webkit-user-select')
    const prevWebkitTouchCallout = document.body.style.getPropertyValue('-webkit-touch-callout')
    const prevTouchAction = document.body.style.touchAction
    const prevCursor = document.body.style.cursor
    document.documentElement.dataset.marqueeActive = 'true'
    document.documentElement.style.touchAction = 'none'
    document.body.style.userSelect = 'none'
    document.body.style.setProperty('-webkit-user-select', 'none')
    document.body.style.setProperty('-webkit-touch-callout', 'none')
    document.body.style.touchAction = 'none'
    document.body.style.cursor = 'crosshair'

    const syncBoxFromClient = (clientX: number, clientY: number) => {
      const current = boxRef.current
      if (!current) return
      const next: MarqueeBox = {
        ...current,
        currDocX: clientX + window.scrollX,
        currDocY: clientY + window.scrollY,
      }
      boxRef.current = next
      setBox(next)

      const width = Math.abs(next.currDocX - next.startDocX)
      const height = Math.abs(next.currDocY - next.startDocY)
      if (width >= 10 || height >= 10) {
        const hits = collectIntersectingBlocks(next)
        hitIdsRef.current = hits
        setHitCount(hits.length)
      } else {
        clearMarqueeHitHighlights()
        hitIdsRef.current = []
        setHitCount(0)
      }
    }

    const tickAutoScroll = () => {
      autoScrollRafRef.current = null
      const current = boxRef.current
      const lastClient = lastClientRef.current
      if (!current || !lastClient) return

      const width = Math.abs(current.currDocX - current.startDocX)
      const height = Math.abs(current.currDocY - current.startDocY)
      if (width >= 10 || height >= 10) {
        const topZone = 112
        const bottomZone = window.innerHeight - 72
        let scrollDelta = 0
        if (lastClient.y < topZone) {
          const ratio = Math.min(1, (topZone - lastClient.y) / topZone)
          scrollDelta = -Math.round(3 + ratio * 11)
        } else if (lastClient.y > bottomZone) {
          const ratio = Math.min(1, (lastClient.y - bottomZone) / 72)
          scrollDelta = Math.round(3 + ratio * 11)
        }

        if (scrollDelta !== 0) {
          const prevY = window.scrollY
          window.scrollBy(0, scrollDelta)
          if (window.scrollY !== prevY) {
            syncBoxFromClient(lastClient.x, lastClient.y)
          }
        }
      }

      autoScrollRafRef.current = window.requestAnimationFrame(tickAutoScroll)
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        pinnedCtxRef.current?.setMarqueeActive(false)
      }
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return
      if (activePointerIdRef.current !== null) return
      if (isInsideAnnotationUi(event.target)) return
      const target = event.target as HTMLElement | null
      if (target?.closest('header, nav, aside')) return

      window.getSelection()?.removeAllRanges()
      activePointerIdRef.current = event.pointerId
      lastClientRef.current = { x: event.clientX, y: event.clientY }
      const startDocX = event.clientX + window.scrollX
      const startDocY = event.clientY + window.scrollY
      const initial: MarqueeBox = {
        startDocX,
        startDocY,
        currDocX: startDocX,
        currDocY: startDocY,
      }
      boxRef.current = initial
      hitIdsRef.current = []
      setBox(initial)
      setHitCount(0)

      stopAutoScroll()
      autoScrollRafRef.current = window.requestAnimationFrame(tickAutoScroll)
    }

    const onPointerMove = (event: PointerEvent) => {
      if (activePointerIdRef.current !== event.pointerId) return
      if (!boxRef.current) return
      lastClientRef.current = { x: event.clientX, y: event.clientY }
      syncBoxFromClient(event.clientX, event.clientY)
    }

    const onPointerUp = (event: PointerEvent) => {
      if (activePointerIdRef.current !== event.pointerId) return
      const current = boxRef.current
      if (!current) {
        resetDragState()
        return
      }
      const width = Math.abs(current.currDocX - current.startDocX)
      const height = Math.abs(current.currDocY - current.startDocY)
      const hits = width >= 10 || height >= 10 ? collectIntersectingBlocks(current) : []

      resetDragState()

      if (hits.length > 0) {
        pinnedCtxRef.current?.pinBlockIds(hits)
        pinnedCtxRef.current?.setMarqueeActive(false)
      }
    }

    const onPointerCancel = (event: PointerEvent) => {
      if (activePointerIdRef.current !== event.pointerId) return
      resetDragState()
    }

    const onTouchMove = (event: TouchEvent) => {
      if (boxRef.current && event.touches.length === 1 && event.cancelable) {
        event.preventDefault()
      }
    }

    const onScroll = () => {
      if (!boxRef.current || !lastClientRef.current) return
      syncBoxFromClient(lastClientRef.current.x, lastClientRef.current.y)
    }

    const onClickCapture = (event: MouseEvent) => {
      if (isInsideAnnotationUi(event.target)) return
      const target = event.target as HTMLElement | null
      if (target?.closest('header, nav, aside')) return
      event.preventDefault()
      event.stopPropagation()
    }

    const onBlur = () => {
      resetDragState()
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('click', onClickCapture, true)
    window.addEventListener('blur', onBlur)

    return () => {
      delete document.documentElement.dataset.marqueeActive
      document.documentElement.style.touchAction = prevHtmlTouchAction
      document.body.style.userSelect = prevUserSelect
      if (prevWebkitUserSelect) {
        document.body.style.setProperty('-webkit-user-select', prevWebkitUserSelect)
      } else {
        document.body.style.removeProperty('-webkit-user-select')
      }
      if (prevWebkitTouchCallout) {
        document.body.style.setProperty('-webkit-touch-callout', prevWebkitTouchCallout)
      } else {
        document.body.style.removeProperty('-webkit-touch-callout')
      }
      document.body.style.touchAction = prevTouchAction
      document.body.style.cursor = prevCursor
      resetDragState()
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('click', onClickCapture, true)
      window.removeEventListener('blur', onBlur)
    }
  }, [active, hasPinnedCtx])

  if (!active || !pinnedCtx || typeof document === 'undefined') return null

  const rectStyle = box
    ? {
        left: Math.min(box.startDocX, box.currDocX) - window.scrollX,
        top: Math.min(box.startDocY, box.currDocY) - window.scrollY,
        width: Math.abs(box.currDocX - box.startDocX),
        height: Math.abs(box.currDocY - box.startDocY),
      }
    : null

  const showRect =
    rectStyle && (rectStyle.width >= 10 || rectStyle.height >= 10)

  return createPortal(
    <>
      <div
        data-annotation-ui="true"
        style={
          articleCenterX !== null
            ? { left: articleCenterX, transform: 'translateX(-50%)' }
            : undefined
        }
        className={cn(
          'pointer-events-none fixed top-[max(4.5rem,calc(3.75rem+env(safe-area-inset-top)))] z-50 flex max-w-[calc(100vw-1.5rem)] justify-center',
          articleCenterX !== null ? 'w-max' : 'inset-x-0 px-3',
        )}
      >
        <div className="lib-surface-popover animate-in fade-in-0 slide-in-from-top-2 pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-xl border-primary/40 py-1.5 pl-3 pr-1.5 text-xs duration-150">
          <SquareDashedMousePointer
            className="h-3.5 w-3.5 shrink-0 text-primary"
            strokeWidth={1.8}
          />
          <span className="min-w-0 truncate font-medium text-foreground">
            {hitCount > 0
              ? `已框选 ${hitCount} 个区块，松手即可钉住`
              : '在正文上拖拽拉框，钉住多个区块'}
          </span>
          <button
            type="button"
            onClick={() => pinnedCtx.setMarqueeActive(false)}
            className="inline-flex min-h-[26px] shrink-0 items-center gap-0.5 rounded-lg bg-muted/80 px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:scale-95"
          >
            <span>取消</span>
            <span className="hidden opacity-70 sm:inline">Esc</span>
          </button>
        </div>
      </div>

      {showRect && (
        <div
          aria-hidden="true"
          style={rectStyle}
          className="pointer-events-none fixed z-40 rounded-lg border-[1.5px] border-primary/70 bg-primary/[0.06] shadow-[0_0_0_1px_rgba(255,255,255,0.2)_inset]"
        />
      )}
    </>,
    document.body,
  )
}

type ResizeDir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
type SnapZone = 'left' | 'right' | 'top' | 'bottom'

interface ResizeStartState {
  dir: ResizeDir
  startX: number
  startY: number
  left: number
  top: number
  width: number
  height: number
}

const FLOAT_MIN_W = 280
const FLOAT_MIN_H = 180
const SNAP_CURSOR_THRESHOLD = 48
const SNAP_PANEL_EDGE_THRESHOLD = 14
const HEADER_BOTTOM = 68

const SNAP_LABELS: Record<SnapZone, string> = {
  left: '吸附到左侧',
  right: '吸附到右侧',
  top: '吸附到顶部',
  bottom: '吸附到底部',
}

function getArticleBounds(): DOMRect | null {
  const el =
    document.querySelector<HTMLElement>('.bi-article-content') ??
    document.querySelector<HTMLElement>('article')
  if (!el) return null
  const rect = el.getBoundingClientRect()
  return rect.width >= 320 ? rect : null
}

function detectSnapZone(
  clientX: number,
  clientY: number,
  panel: { left: number; top: number; width: number; height: number },
): SnapZone | null {
  const w = window.innerWidth
  const h = window.innerHeight
  const right = panel.left + panel.width
  const bottom = panel.top + panel.height

  if (clientX <= SNAP_CURSOR_THRESHOLD || panel.left <= SNAP_PANEL_EDGE_THRESHOLD) {
    return 'left'
  }
  if (clientX >= w - SNAP_CURSOR_THRESHOLD || right >= w - SNAP_PANEL_EDGE_THRESHOLD) {
    return 'right'
  }

  const articleRect = getArticleBounds()
  const panelCenterX = panel.left + panel.width / 2
  const inArticleX = articleRect
    ? panelCenterX >= articleRect.left && panelCenterX <= articleRect.right
    : true

  if (
    inArticleX &&
    (clientY <= HEADER_BOTTOM + 24 || panel.top <= HEADER_BOTTOM + 6)
  ) {
    return 'top'
  }
  if (
    inArticleX &&
    (clientY >= h - SNAP_CURSOR_THRESHOLD || bottom >= h - SNAP_PANEL_EDGE_THRESHOLD)
  ) {
    return 'bottom'
  }
  return null
}

function getSnapRect(zone: SnapZone): {
  x: number
  y: number
  width: number
  height: number
} {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const margin = 12
  const availH = Math.max(FLOAT_MIN_H, vh - HEADER_BOTTOM - margin)

  if (zone === 'left' || zone === 'right') {
    const width = Math.round(clamp(vw * 0.34, 340, 480))
    return {
      x: zone === 'left' ? margin : vw - width - margin,
      y: HEADER_BOTTOM,
      width,
      height: availH,
    }
  }

  // Top or bottom dock: align horizontally with article column when available
  const articleEl =
    document.querySelector<HTMLElement>('.bi-article-content') ??
    document.querySelector<HTMLElement>('article')
  const articleRect = articleEl?.getBoundingClientRect()
  const width = Math.round(
    articleRect && articleRect.width >= 360
      ? clamp(articleRect.width, 360, vw - margin * 2)
      : clamp(vw * 0.62, 420, 760),
  )
  const x = Math.round(
    articleRect && articleRect.width >= 360
      ? clamp(articleRect.left, margin, vw - width - margin)
      : Math.round((vw - width) / 2),
  )
  const height = Math.round(clamp(vh * 0.34, 220, 340))

  return {
    x,
    y: zone === 'top' ? HEADER_BOTTOM : vh - height - margin,
    width,
    height,
  }
}

interface StoredFloatLayout {
  pos: { x: number; y: number } | null
  size: { width: number; height: number } | null
  snappedZone: SnapZone | null
}

function getFloatLayoutStorageKey(scopeKey: string): string {
  return `lib-pinned-float-layout:${scopeKey}`
}

function FloatingPinnedPanel({
  showDesktopFloatClass,
}: {
  showDesktopFloatClass: string
}) {
  const pinnedCtx = useOptionalPinnedBlocks()
  const panelRef = React.useRef<HTMLElement | null>(null)
  const [pos, setPos] = React.useState<{ x: number; y: number } | null>(null)
  const [size, setSize] = React.useState<{ width: number; height: number } | null>(null)
  const [snappedZone, setSnappedZone] = React.useState<SnapZone | null>(null)
  const [layoutHydratedKey, setLayoutHydratedKey] = React.useState<string | null>(null)
  const [hoverSnapZone, setHoverSnapZone] = React.useState<SnapZone | null>(null)
  const [dragging, setDragging] = React.useState(false)
  const [resizingDir, setResizingDir] = React.useState<ResizeDir | null>(null)
  const [confirmClear, setConfirmClear] = React.useState(false)
  const dragOffsetRef = React.useRef<{ dx: number; dy: number } | null>(null)
  const hoverSnapRef = React.useRef<SnapZone | null>(null)
  const resizeStartRef = React.useRef<ResizeStartState | null>(null)
  const confirmTimerRef = React.useRef<number | null>(null)

  const scopeKey = pinnedCtx?.scopeKey ?? ''
  const layoutStorageKey = scopeKey ? getFloatLayoutStorageKey(scopeKey) : ''
  const open = Boolean(pinnedCtx?.floatingOpen && (pinnedCtx?.items.length ?? 0) > 0)

  // Restore persisted floating window geometry per scope before paint
  useIsomorphicLayoutEffect(() => {
    if (!layoutStorageKey) return
    setLayoutHydratedKey(null)
    try {
      const raw = window.sessionStorage.getItem(layoutStorageKey)
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredFloatLayout>
        const validSnap: SnapZone | null =
          parsed.snappedZone === 'left' ||
          parsed.snappedZone === 'right' ||
          parsed.snappedZone === 'top' ||
          parsed.snappedZone === 'bottom'
            ? parsed.snappedZone
            : null
        if (validSnap) {
          const rect = getSnapRect(validSnap)
          setSnappedZone(validSnap)
          setPos({ x: rect.x, y: rect.y })
          setSize({ width: rect.width, height: rect.height })
        } else {
          setSnappedZone(null)
          const maxW = Math.min(960, Math.max(FLOAT_MIN_W, window.innerWidth - 16))
          const maxH = Math.max(FLOAT_MIN_H, window.innerHeight - 76)
          const nextSize =
            parsed.size &&
            typeof parsed.size.width === 'number' &&
            typeof parsed.size.height === 'number'
              ? {
                  width: Math.round(clamp(parsed.size.width, FLOAT_MIN_W, maxW)),
                  height: Math.round(clamp(parsed.size.height, FLOAT_MIN_H, maxH)),
                }
              : null
          const estW = nextSize?.width ?? Math.min(460, Math.round(window.innerWidth * 0.36))
          const estH = nextSize?.height ?? Math.min(520, Math.max(FLOAT_MIN_H, window.innerHeight - 104))
          const nextPos =
            parsed.pos &&
            typeof parsed.pos.x === 'number' &&
            typeof parsed.pos.y === 'number'
              ? {
                  x: Math.round(clamp(parsed.pos.x, 8, Math.max(8, window.innerWidth - estW - 8))),
                  y: Math.round(
                    clamp(parsed.pos.y, HEADER_BOTTOM, Math.max(HEADER_BOTTOM, window.innerHeight - estH - 8)),
                  ),
                }
              : null
          setSize(nextSize)
          setPos(nextPos)
        }
      } else {
        setSnappedZone(null)
        setPos(null)
        setSize(null)
      }
    } catch {
      setSnappedZone(null)
      setPos(null)
      setSize(null)
    }
    setLayoutHydratedKey(layoutStorageKey)
  }, [layoutStorageKey])

  // Persist floating window geometry once drag/resize settles
  React.useEffect(() => {
    if (!layoutStorageKey || layoutHydratedKey !== layoutStorageKey) return
    if (dragging || resizingDir) return
    try {
      if (!pos && !size && !snappedZone) {
        window.sessionStorage.removeItem(layoutStorageKey)
      } else {
        const payload: StoredFloatLayout = { pos, size, snappedZone }
        window.sessionStorage.setItem(layoutStorageKey, JSON.stringify(payload))
      }
    } catch {
      // Ignore storage errors
    }
  }, [layoutStorageKey, layoutHydratedKey, pos, size, snappedZone, dragging, resizingDir])

  React.useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current)
      }
    }
  }, [])

  React.useEffect(() => {
    if (!open) setConfirmClear(false)
  }, [open])

  // Keep dragged/resized/snapped panel inside viewport on window resize
  React.useEffect(() => {
    if (!open || (!pos && !size && !snappedZone)) return
    const syncViewport = () => {
      if (snappedZone) {
        const rect = getSnapRect(snappedZone)
        setPos({ x: rect.x, y: rect.y })
        setSize({ width: rect.width, height: rect.height })
        return
      }
      const el = panelRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const maxW = Math.max(FLOAT_MIN_W, window.innerWidth - 16)
      const maxH = Math.max(FLOAT_MIN_H, window.innerHeight - 76)
      const nextW = size ? clamp(size.width, FLOAT_MIN_W, maxW) : rect.width
      const nextH = size ? clamp(size.height, FLOAT_MIN_H, maxH) : rect.height
      if (size && (nextW !== size.width || nextH !== size.height)) {
        setSize({ width: nextW, height: nextH })
      }
      if (pos) {
        const maxX = Math.max(8, window.innerWidth - nextW - 8)
        const maxY = Math.max(HEADER_BOTTOM, window.innerHeight - nextH - 8)
        setPos({
          x: clamp(pos.x, 8, maxX),
          y: clamp(pos.y, HEADER_BOTTOM, maxY),
        })
      }
    }
    window.addEventListener('resize', syncViewport, { passive: true })
    return () => window.removeEventListener('resize', syncViewport)
  }, [open, pos, size, snappedZone])

  React.useEffect(() => {
    if (!dragging && !resizingDir) return
    document.documentElement.dataset.pinnedDragging = 'true'
    return () => {
      delete document.documentElement.dataset.pinnedDragging
    }
  }, [dragging, resizingDir])

  React.useEffect(() => {
    if (!dragging) return
    const prevUserSelect = document.body.style.userSelect
    document.body.style.userSelect = 'none'

    const onPointerMove = (event: PointerEvent) => {
      const offset = dragOffsetRef.current
      const el = panelRef.current
      if (!offset || !el) return
      const rect = el.getBoundingClientRect()
      const rawLeft = Math.round(event.clientX - offset.dx)
      const rawTop = Math.round(event.clientY - offset.dy)
      const maxX = Math.max(8, window.innerWidth - rect.width - 8)
      const maxY = Math.max(HEADER_BOTTOM, window.innerHeight - rect.height - 8)
      setPos({
        x: clamp(rawLeft, 8, maxX),
        y: clamp(rawTop, HEADER_BOTTOM, maxY),
      })

      const zone = detectSnapZone(event.clientX, event.clientY, {
        left: rawLeft,
        top: rawTop,
        width: rect.width,
        height: rect.height,
      })
      if (zone !== hoverSnapRef.current) {
        hoverSnapRef.current = zone
        setHoverSnapZone(zone)
      }
    }

    const onPointerUp = () => {
      const zone = hoverSnapRef.current
      dragOffsetRef.current = null
      hoverSnapRef.current = null
      setHoverSnapZone(null)
      setDragging(false)

      if (zone) {
        const rect = getSnapRect(zone)
        setSnappedZone(zone)
        setPos({ x: rect.x, y: rect.y })
        setSize({ width: rect.width, height: rect.height })
      }
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    return () => {
      document.body.style.userSelect = prevUserSelect
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
    }
  }, [dragging])

  React.useEffect(() => {
    if (!resizingDir) return
    const prevUserSelect = document.body.style.userSelect
    document.body.style.userSelect = 'none'

    const onPointerMove = (event: PointerEvent) => {
      const start = resizeStartRef.current
      if (!start) return

      const dx = event.clientX - start.startX
      const dy = event.clientY - start.startY
      const maxW = Math.min(960, Math.max(FLOAT_MIN_W, window.innerWidth - 16))
      const maxH = Math.max(FLOAT_MIN_H, window.innerHeight - 76)

      let nextLeft = start.left
      let nextTop = start.top
      let nextWidth = start.width
      let nextHeight = start.height

      if (start.dir.includes('e')) {
        const rightLimit = window.innerWidth - 8 - start.left
        nextWidth = clamp(start.width + dx, FLOAT_MIN_W, Math.min(maxW, rightLimit))
      }
      if (start.dir.includes('w')) {
        const rightEdge = start.left + start.width
        const maxLeftWidth = Math.min(maxW, rightEdge - 8)
        nextWidth = clamp(start.width - dx, FLOAT_MIN_W, maxLeftWidth)
        nextLeft = rightEdge - nextWidth
      }
      if (start.dir.includes('s')) {
        const bottomLimit = window.innerHeight - 8 - start.top
        nextHeight = clamp(start.height + dy, FLOAT_MIN_H, Math.min(maxH, bottomLimit))
      }
      if (start.dir.includes('n')) {
        const bottomEdge = start.top + start.height
        const maxTopHeight = Math.min(maxH, bottomEdge - HEADER_BOTTOM)
        nextHeight = clamp(start.height - dy, FLOAT_MIN_H, maxTopHeight)
        nextTop = bottomEdge - nextHeight
      }

      setPos({ x: Math.round(nextLeft), y: Math.round(nextTop) })
      setSize({ width: Math.round(nextWidth), height: Math.round(nextHeight) })
    }

    const onPointerUp = () => {
      resizeStartRef.current = null
      setResizingDir(null)
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    return () => {
      document.body.style.userSelect = prevUserSelect
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
    }
  }, [resizingDir])

  if (!pinnedCtx || !open) return null

  const {
    items,
    clearAll,
    setFloatingOpen,
    storageStats,
    storageFull,
    setManagerOpen,
  } = pinnedCtx

  const handleClearClick = () => {
    if (!confirmClear) {
      setConfirmClear(true)
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current)
      }
      confirmTimerRef.current = window.setTimeout(() => {
        setConfirmClear(false)
        confirmTimerRef.current = null
      }, 3000)
      return
    }
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current)
      confirmTimerRef.current = null
    }
    setConfirmClear(false)
    clearAll()
  }

  const handleHeaderPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    const target = event.target as HTMLElement | null
    if (target?.closest('button')) return
    const el = panelRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()

    if (snappedZone) {
      // Undock back to a comfortable floating size centered horizontally on the pointer
      const floatW = Math.round(clamp(window.innerWidth * 0.38, 380, 520))
      const floatH = Math.round(clamp(window.innerHeight * 0.56, 300, 520))
      const relX = clamp((event.clientX - rect.left) / Math.max(rect.width, 1), 0.15, 0.85)
      const nextDx = Math.round(floatW * relX)
      const nextDy = clamp(Math.round(event.clientY - rect.top), 10, 36)
      dragOffsetRef.current = { dx: nextDx, dy: nextDy }
      setSnappedZone(null)
      setSize({ width: floatW, height: floatH })
      setPos({
        x: clamp(Math.round(event.clientX - nextDx), 8, Math.max(8, window.innerWidth - floatW - 8)),
        y: clamp(
          Math.round(event.clientY - nextDy),
          HEADER_BOTTOM,
          Math.max(HEADER_BOTTOM, window.innerHeight - floatH - 8),
        ),
      })
      setDragging(true)
      return
    }

    dragOffsetRef.current = {
      dx: event.clientX - rect.left,
      dy: event.clientY - rect.top,
    }
    if (!pos) {
      setPos({ x: Math.round(rect.left), y: Math.round(rect.top) })
    }
    setDragging(true)
  }

  const startResize = (dir: ResizeDir) => (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.stopPropagation()
    const el = panelRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    resizeStartRef.current = {
      dir,
      startX: event.clientX,
      startY: event.clientY,
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    }
    // Keep docked state when resizing the inner edge(s); only undock if pulling the anchored edge away
    if (
      (snappedZone === 'top' && dir.includes('n')) ||
      (snappedZone === 'bottom' && dir.includes('s')) ||
      (snappedZone === 'left' && dir.includes('w')) ||
      (snappedZone === 'right' && dir.includes('e'))
    ) {
      setSnappedZone(null)
    }
    setPos({ x: Math.round(rect.left), y: Math.round(rect.top) })
    setSize({ width: Math.round(rect.width), height: Math.round(rect.height) })
    setResizingDir(dir)
  }

  const inlineStyle: React.CSSProperties = {
    ...(pos ? { left: pos.x, top: pos.y, right: 'auto', bottom: 'auto' } : {}),
    ...(size ? { width: size.width, height: size.height, maxHeight: 'none' } : {}),
  }

  const snapPreviewRect = hoverSnapZone ? getSnapRect(hoverSnapZone) : null

  return (
    <>
      {/* Snap target ghost zone while dragging near viewport edges */}
      {snapPreviewRect && hoverSnapZone && (
        <div
          aria-hidden="true"
          style={{
            left: snapPreviewRect.x,
            top: snapPreviewRect.y,
            width: snapPreviewRect.width,
            height: snapPreviewRect.height,
          }}
          className="pointer-events-none fixed z-30 flex items-center justify-center rounded-xl border border-dashed border-primary/50 bg-primary/[0.045] transition-all duration-150"
        >
          <span className="rounded-lg border border-primary/35 bg-card px-3 py-1 text-xs font-medium text-primary shadow-sm">
            {SNAP_LABELS[hoverSnapZone]}
          </span>
        </div>
      )}

      <aside
        ref={panelRef}
        data-annotation-ui="true"
        aria-label="已钉住参考浮窗"
        style={Object.keys(inlineStyle).length > 0 ? inlineStyle : undefined}
        className={cn(
          'lib-surface-popover group/float fixed right-6 top-[76px] z-40 max-h-[calc(100vh-104px)] w-[min(460px,36vw)] flex-col overflow-hidden rounded-xl bg-card',
          !pos && !size && !pinnedCtx.floatingRestored && 'animate-in fade-in-0 slide-in-from-top-2 duration-150',
          (dragging || resizingDir) &&
            'shadow-[0_22px_50px_-14px_rgba(28,24,18,0.26)] dark:shadow-[0_24px_56px_-14px_rgba(0,0,0,0.82)]',
          showDesktopFloatClass,
        )}
      >
        {/* 8-direction invisible resize handles */}
        <div
          onPointerDown={startResize('n')}
          className="absolute inset-x-3 top-0 z-30 h-1.5 cursor-ns-resize"
        />
        <div
          onPointerDown={startResize('s')}
          className="absolute inset-x-3 bottom-0 z-30 h-1.5 cursor-ns-resize"
        />
        <div
          onPointerDown={startResize('w')}
          className="absolute inset-y-3 left-0 z-30 w-1.5 cursor-ew-resize"
        />
        <div
          onPointerDown={startResize('e')}
          className="absolute inset-y-3 right-0 z-30 w-1.5 cursor-ew-resize"
        />
        <div
          onPointerDown={startResize('nw')}
          className="absolute left-0 top-0 z-30 h-3 w-3 cursor-nwse-resize"
        />
        <div
          onPointerDown={startResize('ne')}
          className="absolute right-0 top-0 z-30 h-3 w-3 cursor-nesw-resize"
        />
        <div
          onPointerDown={startResize('sw')}
          className="absolute bottom-0 left-0 z-30 h-3 w-3 cursor-nesw-resize"
        />
        <div
          onPointerDown={startResize('se')}
          className="absolute bottom-0 right-0 z-30 h-3.5 w-3.5 cursor-nwse-resize"
        />

        {/* Drag header (in-flow so it never overlaps the first pinned card) */}
        <div
          onPointerDown={handleHeaderPointerDown}
          onDoubleClick={() => {
            setSnappedZone(null)
            setPos(null)
            setSize(null)
          }}
          title="拖拽移动或拖向边缘吸附，拉动边缘调整大小，双击恢复默认"
          className={cn(
            'group/header relative z-20 flex shrink-0 select-none items-center justify-between gap-2 border-b border-border bg-card px-3 py-2 text-xs',
            dragging ? 'cursor-grabbing' : 'cursor-grab',
          )}
        >
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <GripVertical className="h-3.5 w-3.5 opacity-60 transition-opacity group-hover/header:opacity-95" strokeWidth={1.75} />
            <Pin className="h-3.5 w-3.5 text-primary/85" strokeWidth={1.8} />
            <span className="font-semibold tracking-[-0.01em] text-foreground">已钉住</span>
            <span className="inline-flex h-4 min-w-[18px] items-center justify-center rounded-full bg-muted/90 px-1.5 font-mono text-[10px] font-medium leading-none tabular-nums text-muted-foreground ring-1 ring-inset ring-border/80">
              {items.length}
            </span>
          </div>

          <div className="flex items-center gap-0.5">
            {(storageStats.otherScopeCount > 0 || storageStats.isNearLimit || storageFull) && (
              <button
                type="button"
                onClick={() => setManagerOpen(true)}
                title="管理本地钉住存储"
                aria-label="管理本地钉住存储"
                className={cn(
                  'inline-flex h-6 w-6 items-center justify-center rounded-md transition-all',
                  storageFull
                    ? 'text-red-600 hover:bg-red-500/10 dark:text-red-400'
                    : storageStats.isNearLimit
                      ? 'text-amber-600 hover:bg-amber-500/10 dark:text-amber-400'
                      : 'pointer-events-none text-muted-foreground opacity-0 hover:bg-muted/80 hover:text-foreground focus-visible:pointer-events-auto focus-visible:opacity-100 group-hover/float:pointer-events-auto group-hover/float:opacity-100',
                )}
              >
                <HardDrive className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            )}
            <button
              type="button"
              onClick={handleClearClick}
              title={
                pinnedCtx.scope === 'series'
                  ? confirmClear
                    ? '再次点击确认清空本专题全部钉住内容'
                    : '清空本专题全部钉住内容'
                  : confirmClear
                    ? '再次点击确认清空全部'
                    : '清空全部'
              }
              aria-label={confirmClear ? '确认清空全部' : '清空全部'}
              className={cn(
                'inline-flex h-6 items-center justify-center rounded-md transition-all',
                confirmClear
                  ? 'gap-1 bg-red-500/10 px-1.5 text-[11px] font-medium text-red-600 opacity-100 dark:text-red-400'
                  : 'pointer-events-none w-6 text-muted-foreground opacity-0 hover:bg-muted/80 hover:text-foreground focus-visible:pointer-events-auto focus-visible:opacity-100 group-hover/float:pointer-events-auto group-hover/float:opacity-100',
              )}
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              {confirmClear && <span>确认清空</span>}
            </button>
            <button
              type="button"
              onClick={() => setFloatingOpen(false)}
              title="收回到侧栏 (Esc)"
              aria-label="收回到侧栏"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
            >
              <Minimize2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col bg-background/85 px-3 py-3 dark:bg-background/55">
          <PinnedReferenceList variant="floating" className="min-h-0 flex-1" />
        </div>

        {/* Subtle corner resize indicator (only on hover) */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1 right-1 h-2.5 w-2.5 rounded-br-[3px] border-b-[1.5px] border-r-[1.5px] border-muted-foreground/40 opacity-0 transition-opacity duration-150 group-hover/float:opacity-100"
        />
      </aside>
    </>
  )
}

const MOBILE_TRAY_HEIGHT_STORAGE_KEY = 'lib-pinned-mobile-height-vh'
const MOBILE_TRAY_MIN_VH = 16
const MOBILE_TRAY_MAX_VH = 72
const MOBILE_TRAY_MIN_PX = 108
const MOBILE_TRAY_COLLAPSE_PX = 68

interface MobilePinnedTrayProps {
  hideMobileBarClass: string
}

function MobilePinnedTray({ hideMobileBarClass }: MobilePinnedTrayProps) {
  const pinnedCtx = useOptionalPinnedBlocks()
  const contentRef = React.useRef<HTMLDivElement | null>(null)
  const [confirmClear, setConfirmClear] = React.useState(false)
  const confirmTimerRef = React.useRef<number | null>(null)

  const [savedHeightVh, setSavedHeightVh] = React.useState<number | null>(null)
  const [dragHeightPx, setDragHeightPx] = React.useState<number | null>(null)
  const [resizing, setResizing] = React.useState(false)
  const lastTapTimeRef = React.useRef<number>(0)
  const dragStateRef = React.useRef<{
    pointerId: number
    startY: number
    startHeight: number
    latestHeight: number
    moved: boolean
  } | null>(null)

  // Restore saved height preference once on mount
  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(MOBILE_TRAY_HEIGHT_STORAGE_KEY)
      if (raw) {
        const parsed = Number(raw)
        if (Number.isFinite(parsed)) {
          setSavedHeightVh(clamp(parsed, MOBILE_TRAY_MIN_VH, MOBILE_TRAY_MAX_VH))
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [])

  React.useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current)
      }
    }
  }, [])

  React.useEffect(() => {
    if (!resizing) return
    document.documentElement.dataset.pinnedTrayResizing = 'true'
    return () => {
      delete document.documentElement.dataset.pinnedTrayResizing
    }
  }, [resizing])

  React.useEffect(() => {
    if ((pinnedCtx?.items.length ?? 0) === 0) {
      setConfirmClear(false)
    }
  }, [pinnedCtx?.items.length])

  if (!pinnedCtx || !pinnedCtx.mobileExpanded) return null

  const {
    items,
    clearAll,
    setMarqueeActive,
    setMobileExpanded,
    storageStats,
    storageFull,
    setManagerOpen,
  } = pinnedCtx

  const persistHeightVh = (nextVh: number | null) => {
    setSavedHeightVh(nextVh)
    try {
      if (nextVh === null) {
        window.localStorage.removeItem(MOBILE_TRAY_HEIGHT_STORAGE_KEY)
      } else {
        window.localStorage.setItem(MOBILE_TRAY_HEIGHT_STORAGE_KEY, String(nextVh))
      }
    } catch {
      // Ignore storage errors
    }
  }

  const handleResizePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    const contentEl = contentRef.current
    if (!contentEl) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const startHeight = Math.round(contentEl.getBoundingClientRect().height)
    dragStateRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startHeight,
      latestHeight: startHeight,
      moved: false,
    }
    setDragHeightPx(startHeight)
    setResizing(true)
  }

  const handleResizePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current
    if (!state || state.pointerId !== event.pointerId) return
    const deltaY = event.clientY - state.startY
    if (!state.moved && Math.abs(deltaY) < 4) return
    state.moved = true
    const maxPx = Math.max(
      MOBILE_TRAY_MIN_PX,
      Math.round((window.innerHeight * MOBILE_TRAY_MAX_VH) / 100),
    )
    const rawHeight = Math.round(state.startHeight + deltaY)
    const clamped = clamp(rawHeight, 40, maxPx)
    state.latestHeight = clamped
    setDragHeightPx(clamped)
  }

  const finishResize = (event: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const state = dragStateRef.current
    if (!state || state.pointerId !== event.pointerId) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    const { latestHeight: finalHeight, moved } = state
    dragStateRef.current = null
    setResizing(false)
    setDragHeightPx(null)

    if (cancelled) return

    if (!moved) {
      const now = Date.now()
      if (now - lastTapTimeRef.current < 320) {
        lastTapTimeRef.current = 0
        persistHeightVh(null)
      } else {
        lastTapTimeRef.current = now
      }
      return
    }

    lastTapTimeRef.current = 0

    if (finalHeight < MOBILE_TRAY_COLLAPSE_PX) {
      setMobileExpanded(false)
      return
    }

    const minPx = Math.max(
      MOBILE_TRAY_MIN_PX,
      Math.round((window.innerHeight * MOBILE_TRAY_MIN_VH) / 100),
    )
    const maxPx = Math.max(
      minPx,
      Math.round((window.innerHeight * MOBILE_TRAY_MAX_VH) / 100),
    )
    const clampedPx = clamp(finalHeight, minPx, maxPx)
    const nextVh = Math.round((clampedPx / Math.max(window.innerHeight, 1)) * 100)
    persistHeightVh(clamp(nextVh, MOBILE_TRAY_MIN_VH, MOBILE_TRAY_MAX_VH))
  }

  const handleResizeKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const current = savedHeightVh ?? 42
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      persistHeightVh(clamp(current + 5, MOBILE_TRAY_MIN_VH, MOBILE_TRAY_MAX_VH))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      persistHeightVh(clamp(current - 5, MOBILE_TRAY_MIN_VH, MOBILE_TRAY_MAX_VH))
    } else if (event.key === 'Home') {
      event.preventDefault()
      persistHeightVh(null)
    }
  }

  const willCollapse = resizing && dragHeightPx !== null && dragHeightPx < MOBILE_TRAY_COLLAPSE_PX
  const contentStyle: React.CSSProperties | undefined =
    dragHeightPx !== null
      ? { height: dragHeightPx }
      : savedHeightVh !== null
        ? { height: `${savedHeightVh}vh` }
        : undefined

  return (
    <div
      data-annotation-ui="true"
      className={cn(
        'animate-in fade-in-0 slide-in-from-top-2 fixed inset-x-0 top-0 z-50 border-b border-border bg-card pt-[env(safe-area-inset-top)] shadow-[0_10px_28px_-12px_rgba(28,24,18,0.18)] duration-150 dark:shadow-[0_14px_32px_-12px_rgba(0,0,0,0.72)]',
        resizing && 'shadow-[0_16px_36px_-12px_rgba(28,24,18,0.24)] dark:shadow-[0_20px_40px_-12px_rgba(0,0,0,0.8)]',
        hideMobileBarClass,
      )}
    >
      <div className="lib-container flex h-10 items-center justify-between gap-2 text-xs">
          <div className="flex min-w-0 items-center gap-1.5 text-foreground/90">
            <Pin className="h-3.5 w-3.5 shrink-0 text-primary" strokeWidth={1.8} />
            <span className="font-medium">已钉住</span>
            {items.length > 0 && (
              <span className="tabular-nums text-[11px] text-muted-foreground">
                {items.length}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setMobileExpanded(false)
                setMarqueeActive(true)
              }}
              aria-label="框选多个区块钉住"
              title="在正文上拖拽框选多个区块"
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground active:scale-95"
            >
              <SquareDashedMousePointer className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>框选</span>
            </button>

            {(storageStats.scopeCount > 0 || storageFull) && (
              <button
                type="button"
                onClick={() => setManagerOpen(true)}
                aria-label="管理本地钉住存储"
                title="管理本地钉住存储"
                className={cn(
                  'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors',
                  storageFull
                    ? 'text-red-600 hover:bg-red-500/10 dark:text-red-400'
                    : storageStats.isNearLimit
                      ? 'text-amber-600 hover:bg-amber-500/10 dark:text-amber-400'
                      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                )}
              >
                <HardDrive className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            )}

            {items.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (!confirmClear) {
                    setConfirmClear(true)
                    if (confirmTimerRef.current !== null) {
                      window.clearTimeout(confirmTimerRef.current)
                    }
                    confirmTimerRef.current = window.setTimeout(() => {
                      setConfirmClear(false)
                      confirmTimerRef.current = null
                    }, 3000)
                    return
                  }
                  if (confirmTimerRef.current !== null) {
                    window.clearTimeout(confirmTimerRef.current)
                    confirmTimerRef.current = null
                  }
                  setConfirmClear(false)
                  clearAll()
                }}
                aria-label={confirmClear ? '再次点击确认清空全部' : '清空全部钉住内容'}
                title={confirmClear ? '再次点击确认清空' : '清空全部'}
                className={cn(
                  'inline-flex h-7 shrink-0 items-center justify-center rounded-md transition-colors',
                  confirmClear
                    ? 'gap-1 bg-red-500/10 px-2 text-[11px] font-medium text-red-600 dark:text-red-400'
                    : 'w-7 text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                )}
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                {confirmClear && <span>确认清空</span>}
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileExpanded(false)}
              aria-label="收起钉住对照"
              title="收起"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
            >
              <X className="h-4 w-4" strokeWidth={1.8} />
            </button>
          </div>
      </div>

      <div
        ref={contentRef}
        style={contentStyle}
        className={cn(
          'flex min-h-0 flex-col border-t border-border/75 bg-background/85',
          !contentStyle && 'max-h-[42vh]',
        )}
      >
        {items.length === 0 ? (
          <p className="px-4 py-3 text-xs leading-relaxed text-muted-foreground/80 sm:px-6">
            点击公式、代码、插图或提示框旁的图钉、划选任意正文文字，或使用框选即可固定对照。
          </p>
        ) : (
          <PinnedReferenceList variant="mobile" className="min-h-0 flex-1" />
        )}
      </div>

      {/* Bottom drag handle to resize height (double-tap to reset, drag up past threshold to collapse) */}
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="horizontal"
        aria-label="上下拖动调整已钉住窗口高度，双击恢复默认"
        aria-valuenow={savedHeightVh ?? 42}
        aria-valuemin={MOBILE_TRAY_MIN_VH}
        aria-valuemax={MOBILE_TRAY_MAX_VH}
        title="上下拖动调整高度，双击恢复默认"
        onPointerDown={handleResizePointerDown}
        onPointerMove={handleResizePointerMove}
        onPointerUp={(e) => finishResize(e, false)}
        onPointerCancel={(e) => finishResize(e, true)}
        onDoubleClick={() => persistHeightVh(null)}
        onKeyDown={handleResizeKeyDown}
        className="group/handle flex h-5 w-full cursor-ns-resize touch-none select-none items-center justify-center border-t border-border/65 bg-card focus-visible:outline-none"
      >
        <span
          aria-hidden="true"
          className={cn(
            'h-1 rounded-full transition-all duration-150',
            willCollapse
              ? 'w-6 bg-muted-foreground/35'
              : resizing
                ? 'w-12 bg-primary/65'
                : 'w-9 bg-border/90 group-hover/handle:bg-muted-foreground/55 group-focus-visible/handle:bg-primary/65',
          )}
        />
      </div>
    </div>
  )
}

interface PinnedReferenceOverlaysProps {
  /** Breakpoint at which the desktop sidebar becomes visible (mobile top bar hides above it). */
  sidebarBreakpoint?: 'lg' | 'xl'
}

export function PinnedReferenceOverlays({
  sidebarBreakpoint = 'lg',
}: PinnedReferenceOverlaysProps) {
  const pinnedCtx = useOptionalPinnedBlocks()
  const selectionPinActive = useSelectionPinActive()
  const annotationCtx = useOptionalAnnotations()
  const jumpBackCenterX = useArticleCenterX(Boolean(pinnedCtx?.jumpBackTarget))

  // Auto-expand mobile bar when a new block is pinned while sidebar is hidden
  React.useEffect(() => {
    if (!pinnedCtx) return
    const query =
      sidebarBreakpoint === 'xl' ? '(min-width: 1280px)' : '(min-width: 1024px)'
    const onAdded = () => {
      if (!window.matchMedia(query).matches) {
        pinnedCtx.setMobileExpanded(true)
      }
    }
    window.addEventListener('lib:pinned-added', onAdded)
    return () => window.removeEventListener('lib:pinned-added', onAdded)
  }, [pinnedCtx, sidebarBreakpoint])

  // Escape closes floating desktop panel (when storage manager modal is not open)
  React.useEffect(() => {
    if (!pinnedCtx?.floatingOpen || pinnedCtx.managerOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        pinnedCtx.setFloatingOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [pinnedCtx])

  if (!pinnedCtx) return null

  const {
    jumpBackTarget,
    jumpBack,
    dismissJumpBack,
  } = pinnedCtx

  const hideJumpBackForOverlay = Boolean(
    selectionPinActive ||
      pinnedCtx.marqueeActive ||
      annotationCtx?.pendingSelection ||
      annotationCtx?.activePopover,
  )

  const hideMobileBarClass = sidebarBreakpoint === 'xl' ? 'xl:hidden' : 'lg:hidden'
  const showDesktopFloatClass = sidebarBreakpoint === 'xl' ? 'hidden xl:flex' : 'hidden lg:flex'

  return (
    <>
      <SelectionPinPopover />
      <MarqueeSelectOverlay />

      {/* Mobile / narrow-viewport top-anchored reference tray (resizable height, never floats mid-screen) */}
      <MobilePinnedTray hideMobileBarClass={hideMobileBarClass} />

      {/* Desktop wide floating reference panel (draggable) */}
      <FloatingPinnedPanel showDesktopFloatClass={showDesktopFloatClass} />

      {/* Local storage management modal (batch delete by series / article / chapter) */}
      {pinnedCtx.managerOpen && <PinnedStorageManagerModal />}

      {/* Jump-back capsule pill */}
      {jumpBackTarget && !hideJumpBackForOverlay && (
        <div
          data-annotation-ui="true"
          style={
            jumpBackCenterX !== null
              ? { left: jumpBackCenterX, transform: 'translateX(-50%)' }
              : undefined
          }
          className={cn(
            'pointer-events-none fixed bottom-[calc(1.25rem+var(--lib-dock-offset,0px))] z-30 flex max-w-[calc(100vw-2rem)] justify-center transition-[bottom] duration-200 ease-out',
            jumpBackCenterX !== null ? 'w-max' : 'inset-x-0 px-4',
          )}
        >
          <div className="lib-surface-popover animate-in fade-in-0 slide-in-from-bottom-2 pointer-events-auto inline-flex h-8 max-w-[min(84vw,300px)] items-center gap-0.5 rounded-xl pl-2.5 pr-1 text-[11.5px] duration-150">
            <button
              type="button"
              onClick={jumpBack}
              title="返回跳转前的位置 (Alt + ←)"
              className="group/jump inline-flex min-w-0 items-center gap-1.5 py-1 text-foreground/85 transition-colors hover:text-foreground"
            >
              <Undo2
                className="h-3 w-3 shrink-0 text-muted-foreground transition-colors group-hover/jump:text-foreground"
                strokeWidth={1.8}
              />
              <span className="shrink-0 font-medium">返回刚才位置</span>
              {jumpBackTarget.label && jumpBackTarget.label !== '刚才位置' && (
                <span className="truncate text-[11px] text-muted-foreground">
                  · {jumpBackTarget.label}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={dismissJumpBack}
              aria-label="关闭返回提示"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-muted-foreground/80 transition-colors hover:bg-muted/80 hover:text-foreground"
            >
              <X className="h-3 w-3" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      )}
    </>
  )
}
