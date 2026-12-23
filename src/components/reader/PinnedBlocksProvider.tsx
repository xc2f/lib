'use client'

import * as React from 'react'

import { stripInlineMarkdown } from '@/lib/markdown'
import type { CalloutVariant, HeadingLevel, TocItem } from '@/types/cms'

export type PinnedBlockPayload =
  | {
      kind: 'math'
      latex: string
      caption?: string | null
    }
  | {
      kind: 'code'
      rawCode: string
      language: string
      filename?: string | null
      caption?: string | null
    }
  | {
      kind: 'figure'
      src: string
      alt: string
      captionText?: string | null
      secondaryCaptionText?: string | null
    }
  | {
      kind: 'callout'
      variant: CalloutVariant
      zh: string
      en?: string | null
    }
  | {
      kind: 'paragraph'
      zh: string
      en?: string | null
      translatorNote?: string | null
    }
  | {
      kind: 'excerpt'
      text: string
    }
  | {
      kind: 'heading'
      level: HeadingLevel
      zh: string
      en?: string | null
    }
  | {
      kind: 'group'
      blocks: PinnedBlockItem[]
    }

export interface PinnedBlockItem {
  blockId: string
  locateBlockId?: string | null
  kind: PinnedBlockPayload['kind']
  label: string
  sectionTitle?: string | null
  payload: PinnedBlockPayload
}

export interface JumpBackTarget {
  scrollY: number
  label: string
}

const JUMP_MIN_DISTANCE_PX = 240
const JUMP_RETURN_PROXIMITY_PX = 160
const JUMP_SETTLE_MS = 750
const JUMP_PRESERVE_ORIGIN_MS = 10_000
const JUMP_AUTO_DISMISS_MS = 18_000

interface PinnedBlocksContextValue {
  items: PinnedBlockItem[]
  isPinned: (blockId: string) => boolean
  togglePin: (item: PinnedBlockItem) => void
  unpin: (blockId: string) => void
  moveToTop: (blockId: string) => void
  reorderItems: (fromIndex: number, toIndex: number) => void
  clearAll: () => void
  locateBlock: (blockId: string) => void
  marqueeActive: boolean
  setMarqueeActive: React.Dispatch<React.SetStateAction<boolean>>
  registerBlockCatalog: (catalog: Map<string, PinnedBlockItem>) => void
  pinBlockIds: (blockIds: string[]) => void
  floatingOpen: boolean
  setFloatingOpen: React.Dispatch<React.SetStateAction<boolean>>
  mobileExpanded: boolean
  setMobileExpanded: React.Dispatch<React.SetStateAction<boolean>>
  selectionPinActive: boolean
  setSelectionPinActive: React.Dispatch<React.SetStateAction<boolean>>
  jumpBackTarget: JumpBackTarget | null
  recordJumpOrigin: (customLabel?: string, expectedNextY?: number) => void
  jumpBack: () => void
  dismissJumpBack: () => void
}

const PinnedBlocksContext = React.createContext<PinnedBlocksContextValue | null>(null)

function getStorageKey(entrySlug: string): string {
  return `lib-pinned-blocks:${entrySlug}`
}

function resolveCurrentSectionLabel(toc: TocItem[]): string {
  if (typeof window === 'undefined' || toc.length === 0) return '刚才位置'
  let activeTitle = ''
  for (const item of toc) {
    const el = document.getElementById(item.id)
    if (!el) continue
    const top = el.getBoundingClientRect().top
    if (top <= 140) {
      activeTitle = stripInlineMarkdown(item.zh || item.en || '')
    } else {
      break
    }
  }
  return activeTitle || '刚才位置'
}

function resolveSectionForBlock(blockId: string, toc: TocItem[]): string | null {
  if (typeof document === 'undefined' || toc.length === 0) return null
  const blockEl = document.querySelector<HTMLElement>(
    `[data-block-id="${CSS.escape(blockId)}"]`,
  )
  if (!blockEl) return null
  const blockTop = blockEl.getBoundingClientRect().top + window.scrollY
  let closestTitle: string | null = null
  for (const item of toc) {
    const headingEl = document.getElementById(item.id)
    if (!headingEl) continue
    const headingTop = headingEl.getBoundingClientRect().top + window.scrollY
    if (headingTop <= blockTop + 8) {
      closestTitle = stripInlineMarkdown(item.zh || item.en || '')
    } else {
      break
    }
  }
  return closestTitle
}

interface PinnedBlocksProviderProps {
  entrySlug: string
  toc: TocItem[]
  children: React.ReactNode
}

export function PinnedBlocksProvider({
  entrySlug,
  toc,
  children,
}: PinnedBlocksProviderProps) {
  const [items, setItems] = React.useState<PinnedBlockItem[]>([])
  const [hydrated, setHydrated] = React.useState(false)
  const [marqueeActive, setMarqueeActive] = React.useState(false)
  const [floatingOpen, setFloatingOpen] = React.useState(false)
  const [mobileExpanded, setMobileExpanded] = React.useState(false)
  const [selectionPinActive, setSelectionPinActive] = React.useState(false)
  const [jumpBackTarget, setJumpBackTarget] = React.useState<JumpBackTarget | null>(null)
  const [jumpBackRevision, setJumpBackRevision] = React.useState(0)
  const jumpOriginMetaRef = React.useRef<{
    recordedAt: number
    settleUntil: number
    settledY: number | null
  }>({ recordedAt: 0, settleUntil: 0, settledY: null })
  const pendingJumpCheckRef = React.useRef<number | null>(null)
  const tocRef = React.useRef(toc)
  tocRef.current = toc
  const blockCatalogRef = React.useRef<Map<string, PinnedBlockItem>>(new Map())

  // Load persisted pinned items for current entry
  React.useEffect(() => {
    setHydrated(false)
    setMarqueeActive(false)
    setFloatingOpen(false)
    setMobileExpanded(false)
    setSelectionPinActive(false)
    if (pendingJumpCheckRef.current !== null) {
      window.clearTimeout(pendingJumpCheckRef.current)
      pendingJumpCheckRef.current = null
    }
    setJumpBackTarget(null)
    try {
      const raw = window.sessionStorage.getItem(getStorageKey(entrySlug))
      if (raw) {
        const parsed = JSON.parse(raw) as unknown
        if (Array.isArray(parsed)) {
          const valid = parsed.filter(
            (entry): entry is PinnedBlockItem =>
              Boolean(entry) &&
              typeof entry === 'object' &&
              typeof (entry as PinnedBlockItem).blockId === 'string' &&
              typeof (entry as PinnedBlockItem).kind === 'string' &&
              Boolean((entry as PinnedBlockItem).payload),
          )
          setItems(valid)
        } else {
          setItems([])
        }
      } else {
        setItems([])
      }
    } catch {
      setItems([])
    }
    setHydrated(true)
  }, [entrySlug])

  // Persist changes
  React.useEffect(() => {
    if (!hydrated) return
    try {
      const key = getStorageKey(entrySlug)
      if (items.length === 0) {
        window.sessionStorage.removeItem(key)
      } else {
        window.sessionStorage.setItem(key, JSON.stringify(items))
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [entrySlug, items, hydrated])

  // Close floating window automatically when no items remain
  React.useEffect(() => {
    if (items.length === 0) {
      setFloatingOpen(false)
      setMobileExpanded(false)
    }
  }, [items.length])

  const recordJumpOrigin = React.useCallback(
    (customLabel?: string, expectedNextY?: number) => {
      if (typeof window === 'undefined') return
      const originY = Math.max(0, Math.round(window.scrollY))

      if (
        typeof expectedNextY === 'number' &&
        Math.abs(expectedNextY - originY) < JUMP_MIN_DISTANCE_PX
      ) {
        return
      }

      const label = customLabel?.trim() || resolveCurrentSectionLabel(tocRef.current)
      const prevRecordedAt = jumpOriginMetaRef.current.recordedAt

      const applyOrigin = () => {
        const currentNow = Date.now()
        setJumpBackTarget((prev) => {
          if (prev && currentNow - prevRecordedAt < JUMP_PRESERVE_ORIGIN_MS) {
            jumpOriginMetaRef.current = {
              recordedAt: prevRecordedAt,
              settleUntil: currentNow + JUMP_SETTLE_MS,
              settledY: null,
            }
            return prev
          }
          jumpOriginMetaRef.current = {
            recordedAt: currentNow,
            settleUntil: currentNow + JUMP_SETTLE_MS,
            settledY: null,
          }
          return { scrollY: originY, label }
        })
        setJumpBackRevision((rev) => rev + 1)
      }

      if (pendingJumpCheckRef.current !== null) {
        window.clearTimeout(pendingJumpCheckRef.current)
        pendingJumpCheckRef.current = null
      }

      if (typeof expectedNextY === 'number') {
        applyOrigin()
        return
      }

      // Unknown target Y (e.g. hash anchor): wait briefly and only show if actual scroll distance is meaningful
      pendingJumpCheckRef.current = window.setTimeout(() => {
        pendingJumpCheckRef.current = null
        const afterY = Math.round(window.scrollY)
        if (Math.abs(afterY - originY) < JUMP_MIN_DISTANCE_PX) return
        applyOrigin()
      }, 240)
    },
    [],
  )

  const jumpBack = React.useCallback(() => {
    if (pendingJumpCheckRef.current !== null) {
      window.clearTimeout(pendingJumpCheckRef.current)
      pendingJumpCheckRef.current = null
    }
    setJumpBackTarget((current) => {
      if (!current) return null
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      window.scrollTo({
        top: current.scrollY,
        behavior: reducedMotion ? 'auto' : 'smooth',
      })
      return null
    })
  }, [])

  const dismissJumpBack = React.useCallback(() => {
    if (pendingJumpCheckRef.current !== null) {
      window.clearTimeout(pendingJumpCheckRef.current)
      pendingJumpCheckRef.current = null
    }
    setJumpBackTarget(null)
  }, [])

  // Allow global controls (such as BackToTop) to record jump origin without coupling to context
  React.useEffect(() => {
    const onRecordEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ label?: string; expectedNextY?: number }>).detail
      recordJumpOrigin(detail?.label, detail?.expectedNextY)
    }
    window.addEventListener('lib:record-jump-origin', onRecordEvent)
    return () => {
      window.removeEventListener('lib:record-jump-origin', onRecordEvent)
      if (pendingJumpCheckRef.current !== null) {
        window.clearTimeout(pendingJumpCheckRef.current)
        pendingJumpCheckRef.current = null
      }
    }
  }, [recordJumpOrigin])

  // Auto-dismiss jump-back pill after timeout, returning near origin, or reading far onward
  React.useEffect(() => {
    if (!jumpBackTarget) return

    const autoDismissTimer = window.setTimeout(() => {
      setJumpBackTarget(null)
    }, JUMP_AUTO_DISMISS_MS)

    const settleTimer = window.setTimeout(() => {
      jumpOriginMetaRef.current.settledY = Math.round(window.scrollY)
    }, JUMP_SETTLE_MS)

    const onScroll = () => {
      const now = Date.now()
      if (now < jumpOriginMetaRef.current.settleUntil) return
      const currentY = Math.round(window.scrollY)
      if (Math.abs(currentY - jumpBackTarget.scrollY) <= JUMP_RETURN_PROXIMITY_PX) {
        setJumpBackTarget(null)
        return
      }
      const settledY = jumpOriginMetaRef.current.settledY
      if (
        settledY !== null &&
        currentY - settledY > Math.max(window.innerHeight * 1.5, 900)
      ) {
        setJumpBackTarget(null)
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.clearTimeout(autoDismissTimer)
      window.clearTimeout(settleTimer)
      window.removeEventListener('scroll', onScroll)
    }
  }, [jumpBackTarget, jumpBackRevision])

  // Keyboard shortcut: Alt + ArrowLeft to jump back
  React.useEffect(() => {
    if (!jumpBackTarget) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey || event.key !== 'ArrowLeft') return
      const target = event.target as HTMLElement | null
      if (target && target.closest('input, textarea, select, [contenteditable="true"]')) {
        return
      }
      event.preventDefault()
      jumpBack()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [jumpBackTarget, jumpBack])

  // Keyboard shortcut: P to toggle marquee block-selection mode
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) {
        return
      }
      if (event.key.toLowerCase() !== 'p') return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      event.preventDefault()
      setMarqueeActive((active) => !active)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const isPinned = React.useCallback(
    (blockId: string) => items.some((item) => item.blockId === blockId),
    [items],
  )

  const togglePin = React.useCallback((item: PinnedBlockItem) => {
    let added = false
    setItems((prev) => {
      const exists = prev.some((entry) => entry.blockId === item.blockId)
      if (exists) {
        return prev.filter((entry) => entry.blockId !== item.blockId)
      }
      added = true
      const anchorId = item.locateBlockId ?? item.blockId
      const enriched: PinnedBlockItem = {
        ...item,
        sectionTitle:
          item.sectionTitle ?? resolveSectionForBlock(anchorId, tocRef.current),
      }
      return [enriched, ...prev]
    })

    if (added && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('lib:pinned-added'))
    }
  }, [])

  const unpin = React.useCallback((blockId: string) => {
    setItems((prev) => prev.filter((entry) => entry.blockId !== blockId))
  }, [])

  const moveToTop = React.useCallback((blockId: string) => {
    setItems((prev) => {
      const idx = prev.findIndex((entry) => entry.blockId === blockId)
      if (idx <= 0) return prev
      const next = [...prev]
      const [moved] = next.splice(idx, 1)
      if (!moved) return prev
      return [moved, ...next]
    })
  }, [])

  const reorderItems = React.useCallback((fromIndex: number, toIndex: number) => {
    setItems((prev) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length
      ) {
        return prev
      }
      const next = [...prev]
      const [moved] = next.splice(fromIndex, 1)
      if (!moved) return prev
      next.splice(toIndex, 0, moved)
      return next
    })
  }, [])

  const clearAll = React.useCallback(() => {
    setItems([])
  }, [])

  const registerBlockCatalog = React.useCallback(
    (catalog: Map<string, PinnedBlockItem>) => {
      blockCatalogRef.current = catalog
    },
    [],
  )

  const pinBlockIds = React.useCallback((blockIds: string[]) => {
    const resolved: PinnedBlockItem[] = []
    const seen = new Set<string>()
    for (const id of blockIds) {
      if (seen.has(id)) continue
      seen.add(id)
      const entry = blockCatalogRef.current.get(id)
      if (entry) resolved.push(entry)
    }
    if (resolved.length === 0) return

    if (resolved.length === 1) {
      const single = resolved[0]!
      setItems((prev) => {
        if (prev.some((entry) => entry.blockId === single.blockId)) {
          return prev
        }
        const enriched: PinnedBlockItem = {
          ...single,
          sectionTitle:
            single.sectionTitle ?? resolveSectionForBlock(single.blockId, tocRef.current),
        }
        return [enriched, ...prev]
      })
    } else {
      const firstId = resolved[0]!.blockId
      const groupItem: PinnedBlockItem = {
        blockId: `group-${firstId}-${Date.now()}`,
        locateBlockId: firstId,
        kind: 'group',
        label: `组合 · ${resolved.length} 块`,
        sectionTitle: resolveSectionForBlock(firstId, tocRef.current),
        payload: {
          kind: 'group',
          blocks: resolved,
        },
      }
      setItems((prev) => [groupItem, ...prev])
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('lib:pinned-added'))
    }
  }, [])

  const locateBlock = React.useCallback(
    (blockId: string) => {
      if (typeof document === 'undefined') return
      const matched = items.find((entry) => entry.blockId === blockId)
      const targetId = matched?.locateBlockId ?? blockId
      const targetEl = document.querySelector<HTMLElement>(
        `[data-block-id="${CSS.escape(targetId)}"]`,
      )
      if (!targetEl) return

      const rect = targetEl.getBoundingClientRect()
      const desiredTop = Math.max(104, Math.min(Math.round(window.innerHeight * 0.24), 220))
      const nextY = Math.max(0, Math.round(rect.top + window.scrollY - desiredTop))
      recordJumpOrigin(undefined, nextY)
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      window.scrollTo({ top: nextY, behavior: reducedMotion ? 'auto' : 'smooth' })

      targetEl.classList.remove('lib-term-locate-flash')
      void targetEl.offsetWidth
      targetEl.classList.add('lib-term-locate-flash')
      window.setTimeout(() => {
        targetEl.classList.remove('lib-term-locate-flash')
      }, 3000)
    },
    [items, recordJumpOrigin],
  )

  const value = React.useMemo<PinnedBlocksContextValue>(
    () => ({
      items,
      isPinned,
      togglePin,
      unpin,
      moveToTop,
      reorderItems,
      clearAll,
      locateBlock,
      marqueeActive,
      setMarqueeActive,
      registerBlockCatalog,
      pinBlockIds,
      floatingOpen,
      setFloatingOpen,
      mobileExpanded,
      setMobileExpanded,
      selectionPinActive,
      setSelectionPinActive,
      jumpBackTarget,
      recordJumpOrigin,
      jumpBack,
      dismissJumpBack,
    }),
    [
      items,
      isPinned,
      togglePin,
      unpin,
      moveToTop,
      reorderItems,
      clearAll,
      locateBlock,
      marqueeActive,
      registerBlockCatalog,
      pinBlockIds,
      floatingOpen,
      mobileExpanded,
      selectionPinActive,
      jumpBackTarget,
      recordJumpOrigin,
      jumpBack,
      dismissJumpBack,
    ],
  )

  return (
    <PinnedBlocksContext.Provider value={value}>
      {children}
    </PinnedBlocksContext.Provider>
  )
}

export function useOptionalPinnedBlocks(): PinnedBlocksContextValue | null {
  return React.useContext(PinnedBlocksContext)
}
