'use client'

import { useRouter } from 'next/navigation'
import * as React from 'react'

import { stripInlineMarkdown } from '@/lib/markdown'
import {
  computePinnedStorageStats,
  createPinnedItemId,
  normalizePinnedOrder,
  parseStoredRecord,
  PINNED_STORAGE_PREFIX,
  readPinnedScopeItems,
  removeChapterFromPinnedScope,
  removePinnedScopeKeys,
  writePinnedScopeRecord,
  type PinnedStorageStats,
} from '@/lib/pinned-storage'
import type { CalloutVariant, HeadingLevel, TocItem } from '@/types/cms'

export type PinnedScope = 'series' | 'entry'

export interface PinnedGroupChild {
  blockId: string | null
  kind: Exclude<PinnedBlockPayload['kind'], 'group'>
  label: string
  payload: Exclude<PinnedBlockPayload, { kind: 'group' }>
}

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
      highlightLines?: string | null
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
      kind: 'video'
      src: string
      darkSrc?: string | null
      poster?: string | null
      darkPoster?: string | null
      ariaLabel?: string | null
      captionText?: string | null
      secondaryCaptionText?: string | null
      autoPlay?: boolean
      loop?: boolean
      muted?: boolean
      playsInline?: boolean
      controls?: boolean
      isCorruptedSrc?: boolean
    }
  | {
      kind: 'embed'
      src: string
      hostname?: string | null
      title?: string | null
      enTitle?: string | null
      height?: number | null
      isAllowedHost: boolean
      isCorruptedSrc?: boolean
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
      blocks: PinnedGroupChild[]
    }

/** Input shape passed by reader blocks / selection popover when pinning. */
export interface PinnedBlockDraft {
  blockId: string | null
  kind: PinnedBlockPayload['kind']
  label: string
  sectionTitle?: string | null
  payload: PinnedBlockPayload
}

/** Normalized record shape (1:1 aligned with future CMS `lib-pins` collection). */
export interface PinnedBlockItem {
  id: string
  scopeType: PinnedScope
  scopeSlug: string
  entrySlug: string
  entryTitle: string
  entryHref: string
  blockId: string | null
  kind: PinnedBlockPayload['kind']
  label: string
  sectionTitle?: string | null
  payload: PinnedBlockPayload
  sortOrder: number
  createdAt: number
  updatedAt: number
}

export interface JumpBackTarget {
  scrollY: number
  label: string
  href?: string
  entrySlug?: string
}

const JUMP_MIN_DISTANCE_PX = 240
const JUMP_RETURN_PROXIMITY_PX = 160
const JUMP_SETTLE_MS = 750
const CROSS_JUMP_SETTLE_MS = 1400
const JUMP_PRESERVE_ORIGIN_MS = 10_000
const JUMP_AUTO_DISMISS_MS = 18_000
const CROSS_JUMP_AUTO_DISMISS_MS = 28_000

const CROSS_JUMP_BACK_STORAGE_KEY = 'lib-pinned-cross-jump-back'
const RESTORE_SCROLL_STORAGE_KEY = 'lib-pinned-restore-scroll'
const CROSS_JUMP_MAX_AGE_MS = 30_000

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect

interface StoredCrossJumpBack {
  scopeKey: string
  targetEntrySlug: string
  originHref: string
  originEntrySlug: string
  originLabel: string
  originScrollY: number
  createdAt: number
}

interface StoredScrollRestore {
  entrySlug: string
  scrollY: number
  createdAt: number
}

interface PinnedBlocksContextValue {
  scope: PinnedScope
  scopeKey: string
  itemsStorageKey: string
  currentEntrySlug: string
  items: PinnedBlockItem[]
  isPinned: (domBlockId: string) => boolean
  togglePin: (draft: PinnedBlockDraft) => void
  unpin: (id: string) => void
  moveToTop: (id: string) => void
  reorderItems: (fromIndex: number, toIndex: number) => void
  clearAll: () => void
  locateBlock: (id: string) => void
  marqueeActive: boolean
  setMarqueeActive: React.Dispatch<React.SetStateAction<boolean>>
  registerBlockCatalog: (catalog: Map<string, PinnedBlockDraft>) => void
  pinBlockIds: (blockIds: string[]) => void
  floatingOpen: boolean
  floatingRestored: boolean
  setFloatingOpen: React.Dispatch<React.SetStateAction<boolean>>
  mobileExpanded: boolean
  setMobileExpanded: React.Dispatch<React.SetStateAction<boolean>>
  setSelectionPinActive: React.Dispatch<React.SetStateAction<boolean>>
  jumpBackTarget: JumpBackTarget | null
  recordJumpOrigin: (customLabel?: string, expectedNextY?: number) => void
  jumpBack: () => void
  dismissJumpBack: () => void
  storageStats: PinnedStorageStats
  storageFull: boolean
  storageRevision: number
  managerOpen: boolean
  setManagerOpen: React.Dispatch<React.SetStateAction<boolean>>
  deleteScopeRecordsBatch: (storageKeys: string[]) => void
  deleteChapterFromScope: (storageKey: string, targetEntrySlug: string) => void
}

interface PinnedBlockPinContextValue {
  isPinned: (domBlockId: string) => boolean
  togglePin: (draft: PinnedBlockDraft) => void
}

const PinnedBlocksContext = React.createContext<PinnedBlocksContextValue | null>(null)
const PinnedBlockPinContext = React.createContext<PinnedBlockPinContextValue | null>(null)
const SelectionPinActiveContext = React.createContext<boolean>(false)

function getItemsStorageKey(scopeKey: string): string {
  return `${PINNED_STORAGE_PREFIX}${scopeKey}`
}

function getFloatingOpenStorageKey(scopeKey: string): string {
  return `lib-pinned-float-open:${scopeKey}`
}

function isWholeBlockMatch(
  item: PinnedBlockItem,
  entrySlug: string,
  domBlockId: string,
): boolean {
  return (
    item.entrySlug === entrySlug &&
    item.blockId === domBlockId &&
    item.kind !== 'excerpt' &&
    item.kind !== 'group'
  )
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

function resolveSectionForBlock(blockId: string | null, toc: TocItem[]): string | null {
  if (!blockId || typeof document === 'undefined' || toc.length === 0) return null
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
  entryTitle: string
  entryHref: string
  seriesSlug?: string
  seriesTitle?: string
  toc: TocItem[]
  children: React.ReactNode
}

const EMPTY_STORAGE_STATS: PinnedStorageStats = {
  pinnedBytes: 0,
  totalBytes: 0,
  scopeCount: 0,
  otherScopeCount: 0,
  isNearLimit: false,
}

export function PinnedBlocksProvider({
  entrySlug,
  entryTitle,
  entryHref,
  seriesSlug,
  seriesTitle,
  toc,
  children,
}: PinnedBlocksProviderProps) {
  const router = useRouter()
  const scope: PinnedScope = seriesSlug ? 'series' : 'entry'
  const scopeSlug = seriesSlug ?? entrySlug
  const scopeKey = `${scope}:${scopeSlug}`
  const scopeTitle = seriesSlug ? (seriesTitle || seriesSlug) : entryTitle
  const scopeHref = seriesSlug ? `/series/${seriesSlug}` : entryHref
  const itemsStorageKey = getItemsStorageKey(scopeKey)
  const floatOpenStorageKey = getFloatingOpenStorageKey(scopeKey)

  const [items, setItems] = React.useState<PinnedBlockItem[]>([])
  const [hydratedKey, setHydratedKey] = React.useState<string | null>(null)
  const [marqueeActive, setMarqueeActive] = React.useState(false)
  const [floatingOpen, setFloatingOpenState] = React.useState(false)
  const [floatingRestored, setFloatingRestored] = React.useState(false)
  const [mobileExpanded, setMobileExpanded] = React.useState(false)
  const [selectionPinActive, setSelectionPinActive] = React.useState(false)
  const [jumpBackTarget, setJumpBackTarget] = React.useState<JumpBackTarget | null>(null)
  const [jumpBackRevision, setJumpBackRevision] = React.useState(0)
  const [storageStats, setStorageStats] = React.useState<PinnedStorageStats>(EMPTY_STORAGE_STATS)
  const [storageFull, setStorageFull] = React.useState(false)
  const [storageRevision, setStorageRevision] = React.useState(0)
  const [managerOpen, setManagerOpen] = React.useState(false)

  const itemsRef = React.useRef(items)
  itemsRef.current = items
  const storageFullRef = React.useRef(storageFull)
  storageFullRef.current = storageFull
  const jumpOriginMetaRef = React.useRef<{
    recordedAt: number
    settleUntil: number
    settledY: number | null
  }>({ recordedAt: 0, settleUntil: 0, settledY: null })
  const pendingJumpCheckRef = React.useRef<number | null>(null)
  const tocRef = React.useRef(toc)
  tocRef.current = toc
  const blockCatalogRef = React.useRef<Map<string, PinnedBlockDraft>>(new Map())

  const setFloatingOpen = React.useCallback<React.Dispatch<React.SetStateAction<boolean>>>(
    (action) => {
      setFloatingRestored(false)
      setFloatingOpenState(action)
    },
    [],
  )

  // Hydrate persisted pinned items & floating window open state for current scope before paint
  useIsomorphicLayoutEffect(() => {
    setHydratedKey(null)
    setMobileExpanded(false)
    setStorageFull(false)

    const loadedItems = readPinnedScopeItems(itemsStorageKey)
    setItems(loadedItems)

    let restoredFloat = false
    if (loadedItems.length > 0) {
      try {
        restoredFloat = window.sessionStorage.getItem(floatOpenStorageKey) === '1'
      } catch {
        restoredFloat = false
      }
    }
    setFloatingRestored(restoredFloat)
    setFloatingOpenState(restoredFloat)
    setHydratedKey(itemsStorageKey)
  }, [itemsStorageKey, floatOpenStorageKey])

  // Compute localStorage usage lazily off the critical paint path (and refresh when manager opens)
  React.useEffect(() => {
    if (typeof window === 'undefined') return
    const run = () => setStorageStats(computePinnedStorageStats(itemsStorageKey))
    if (managerOpen) {
      run()
      return
    }
    const idleWin = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      cancelIdleCallback?: (id: number) => void
    }
    if (typeof idleWin.requestIdleCallback === 'function') {
      const id = idleWin.requestIdleCallback(run, { timeout: 1000 })
      return () => idleWin.cancelIdleCallback?.(id)
    }
    const timer = window.setTimeout(run, 250)
    return () => window.clearTimeout(timer)
  }, [itemsStorageKey, items.length, managerOpen])

  // Reset transient per-page interaction state when switching chapters within the same scope
  React.useEffect(() => {
    setMarqueeActive(false)
    setSelectionPinActive(false)
    if (pendingJumpCheckRef.current !== null) {
      window.clearTimeout(pendingJumpCheckRef.current)
      pendingJumpCheckRef.current = null
    }

    let restoredJumpBack: JumpBackTarget | null = null
    try {
      const raw = window.sessionStorage.getItem(CROSS_JUMP_BACK_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredCrossJumpBack>
        const age = typeof parsed.createdAt === 'number' ? Date.now() - parsed.createdAt : Infinity
        if (
          parsed.scopeKey === scopeKey &&
          parsed.targetEntrySlug === entrySlug &&
          typeof parsed.originHref === 'string' &&
          typeof parsed.originScrollY === 'number' &&
          age >= 0 &&
          age < CROSS_JUMP_MAX_AGE_MS
        ) {
          restoredJumpBack = {
            scrollY: parsed.originScrollY,
            label: parsed.originLabel || '上一章节',
            href: parsed.originHref,
            entrySlug: parsed.originEntrySlug,
          }
          window.sessionStorage.removeItem(CROSS_JUMP_BACK_STORAGE_KEY)
        } else if (age >= CROSS_JUMP_MAX_AGE_MS) {
          window.sessionStorage.removeItem(CROSS_JUMP_BACK_STORAGE_KEY)
        }
      }
    } catch {
      // Ignore storage access errors
    }

    if (restoredJumpBack) {
      const now = Date.now()
      jumpOriginMetaRef.current = {
        recordedAt: now,
        settleUntil: now + CROSS_JUMP_SETTLE_MS,
        settledY: null,
      }
      setJumpBackTarget(restoredJumpBack)
      setJumpBackRevision((rev) => rev + 1)
    } else {
      setJumpBackTarget(null)
    }
  }, [entrySlug, scopeKey])

  // Restore scroll position after returning from a cross-chapter jump-back
  React.useEffect(() => {
    let pending: StoredScrollRestore | null = null
    try {
      const raw = window.sessionStorage.getItem(RESTORE_SCROLL_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredScrollRestore>
        const age = typeof parsed.createdAt === 'number' ? Date.now() - parsed.createdAt : Infinity
        if (
          parsed.entrySlug === entrySlug &&
          typeof parsed.scrollY === 'number' &&
          age >= 0 &&
          age < CROSS_JUMP_MAX_AGE_MS
        ) {
          pending = {
            entrySlug: parsed.entrySlug,
            scrollY: parsed.scrollY,
            createdAt: parsed.createdAt!,
          }
          window.sessionStorage.removeItem(RESTORE_SCROLL_STORAGE_KEY)
        } else if (age >= CROSS_JUMP_MAX_AGE_MS) {
          window.sessionStorage.removeItem(RESTORE_SCROLL_STORAGE_KEY)
        }
      }
    } catch {
      // Ignore storage access errors
    }

    if (!pending) return

    const targetY = Math.max(0, pending.scrollY)
    let cancelled = false
    let rafId: number | null = null
    let fallbackTimer: number | null = null

    const applyScroll = () => {
      if (cancelled) return
      cancelled = true
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer)
        fallbackTimer = null
      }
      rafId = window.requestAnimationFrame(() => {
        rafId = window.requestAnimationFrame(() => {
          window.scrollTo({ top: targetY, behavior: 'auto' })
        })
      })
    }

    const onContentReady = () => applyScroll()
    window.addEventListener('lib:content-ready', onContentReady, { once: true })
    fallbackTimer = window.setTimeout(applyScroll, 400)

    return () => {
      cancelled = true
      window.removeEventListener('lib:content-ready', onContentReady)
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer)
    }
  }, [entrySlug])

  // Persist pinned items to localStorage and track quota / near-limit status
  React.useEffect(() => {
    if (hydratedKey !== itemsStorageKey) return
    const result = writePinnedScopeRecord(itemsStorageKey, {
      scopeType: scope,
      scopeSlug,
      scopeKey,
      title: scopeTitle,
      href: scopeHref,
      updatedAt: Date.now(),
      items,
    })
    if (result.ok) {
      setStorageFull(false)
    } else if (result.quotaExceeded) {
      setStorageFull(true)
    }
    setStorageStats(computePinnedStorageStats(itemsStorageKey))
    setStorageRevision((rev) => rev + 1)
  }, [itemsStorageKey, scope, scopeSlug, scopeKey, scopeTitle, scopeHref, items, hydratedKey])

  // Persist desktop floating open state per browser tab so chapter switching stays continuous
  React.useEffect(() => {
    if (hydratedKey !== itemsStorageKey) return
    try {
      if (floatingOpen && items.length > 0) {
        window.sessionStorage.setItem(floatOpenStorageKey, '1')
      } else {
        window.sessionStorage.removeItem(floatOpenStorageKey)
      }
    } catch {
      // Ignore storage errors
    }
  }, [floatOpenStorageKey, floatingOpen, items.length, hydratedKey, itemsStorageKey])

  // Sync pinned items & storage stats across browser tabs
  React.useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea !== window.localStorage) return
      if (event.key === itemsStorageKey) {
        const record = parseStoredRecord(event.newValue)
        setItems(record?.items ?? [])
      }
      if (!event.key || event.key.startsWith(PINNED_STORAGE_PREFIX)) {
        setStorageStats(computePinnedStorageStats(itemsStorageKey))
        setStorageRevision((rev) => rev + 1)
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [itemsStorageKey])

  // Close floating window automatically when no items remain
  React.useEffect(() => {
    if (items.length === 0) {
      setFloatingOpenState(false)
      setFloatingRestored(false)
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
          if (prev && !prev.href && currentNow - prevRecordedAt < JUMP_PRESERVE_ORIGIN_MS) {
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
    const current = jumpBackTarget
    if (!current) return
    setJumpBackTarget(null)

    if (current.href) {
      if (current.entrySlug) {
        try {
          const payload: StoredScrollRestore = {
            entrySlug: current.entrySlug,
            scrollY: current.scrollY,
            createdAt: Date.now(),
          }
          window.sessionStorage.setItem(RESTORE_SCROLL_STORAGE_KEY, JSON.stringify(payload))
        } catch {
          // Ignore storage errors
        }
      }
      router.push(current.href)
      return
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({
      top: current.scrollY,
      behavior: reducedMotion ? 'auto' : 'smooth',
    })
  }, [jumpBackTarget, router])

  const dismissJumpBack = React.useCallback(() => {
    if (pendingJumpCheckRef.current !== null) {
      window.clearTimeout(pendingJumpCheckRef.current)
      pendingJumpCheckRef.current = null
    }
    setJumpBackTarget(null)
  }, [])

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

  React.useEffect(() => {
    if (!jumpBackTarget) return

    const isCrossEntry = Boolean(jumpBackTarget.href)
    const autoDismissMs = isCrossEntry ? CROSS_JUMP_AUTO_DISMISS_MS : JUMP_AUTO_DISMISS_MS
    const settleMs = isCrossEntry ? CROSS_JUMP_SETTLE_MS : JUMP_SETTLE_MS

    const autoDismissTimer = window.setTimeout(() => {
      setJumpBackTarget(null)
    }, autoDismissMs)

    const settleTimer = window.setTimeout(() => {
      jumpOriginMetaRef.current.settledY = Math.round(window.scrollY)
    }, settleMs)

    const onScroll = () => {
      const now = Date.now()
      if (now < jumpOriginMetaRef.current.settleUntil) return
      const currentY = Math.round(window.scrollY)
      if (
        !isCrossEntry &&
        Math.abs(currentY - jumpBackTarget.scrollY) <= JUMP_RETURN_PROXIMITY_PX
      ) {
        setJumpBackTarget(null)
        return
      }
      const settledY = jumpOriginMetaRef.current.settledY
      const dismissThreshold = isCrossEntry
        ? Math.max(window.innerHeight * 2.2, 1400)
        : Math.max(window.innerHeight * 1.5, 900)
      if (settledY !== null && Math.abs(currentY - settledY) > dismissThreshold) {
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

  const pinnedBlockIdSet = React.useMemo(() => {
    const set = new Set<string>()
    for (const item of items) {
      if (
        item.entrySlug === entrySlug &&
        item.blockId &&
        item.kind !== 'excerpt' &&
        item.kind !== 'group'
      ) {
        set.add(item.blockId)
      }
    }
    return set
  }, [items, entrySlug])

  const isPinned = React.useCallback(
    (domBlockId: string) => pinnedBlockIdSet.has(domBlockId),
    [pinnedBlockIdSet],
  )

  const buildItemFromDraft = React.useCallback(
    (draft: PinnedBlockDraft): PinnedBlockItem => {
      const now = Date.now()
      return {
        id: createPinnedItemId(),
        scopeType: scope,
        scopeSlug,
        entrySlug,
        entryTitle,
        entryHref,
        blockId: draft.blockId,
        kind: draft.kind,
        label: draft.label,
        sectionTitle:
          draft.sectionTitle ?? resolveSectionForBlock(draft.blockId, tocRef.current),
        payload: draft.payload,
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
      }
    },
    [scope, scopeSlug, entrySlug, entryTitle, entryHref],
  )

  const togglePin = React.useCallback(
    (draft: PinnedBlockDraft) => {
      const canToggleExisting =
        Boolean(draft.blockId) && draft.kind !== 'excerpt' && draft.kind !== 'group'
      let added = false
      setItems((prev) => {
        if (canToggleExisting && draft.blockId) {
          const exists = prev.some((entry) =>
            isWholeBlockMatch(entry, entrySlug, draft.blockId!),
          )
          if (exists) {
            return normalizePinnedOrder(
              prev.filter((entry) => !isWholeBlockMatch(entry, entrySlug, draft.blockId!)),
            )
          }
        }
        added = true
        return normalizePinnedOrder([buildItemFromDraft(draft), ...prev])
      })

      if (added && typeof window !== 'undefined') {
        window.dispatchEvent(new Event('lib:pinned-added'))
      }
    },
    [entrySlug, buildItemFromDraft],
  )

  const unpin = React.useCallback((id: string) => {
    setItems((prev) => normalizePinnedOrder(prev.filter((entry) => entry.id !== id)))
  }, [])

  const moveToTop = React.useCallback((id: string) => {
    setItems((prev) => {
      const idx = prev.findIndex((entry) => entry.id === id)
      if (idx <= 0) return prev
      const next = [...prev]
      const [moved] = next.splice(idx, 1)
      if (!moved) return prev
      return normalizePinnedOrder([{ ...moved, updatedAt: Date.now() }, ...next])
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
      next.splice(toIndex, 0, { ...moved, updatedAt: Date.now() })
      return normalizePinnedOrder(next)
    })
  }, [])

  const clearAll = React.useCallback(() => {
    setItems([])
  }, [])

  const retryPersistIfFull = React.useCallback(() => {
    if (!storageFullRef.current) return
    const result = writePinnedScopeRecord(itemsStorageKey, {
      scopeType: scope,
      scopeSlug,
      scopeKey,
      title: scopeTitle,
      href: scopeHref,
      updatedAt: Date.now(),
      items: itemsRef.current,
    })
    if (result.ok) {
      setStorageFull(false)
    }
  }, [itemsStorageKey, scope, scopeSlug, scopeKey, scopeTitle, scopeHref])

  const deleteScopeRecordsBatch = React.useCallback(
    (storageKeys: string[]) => {
      if (storageKeys.length === 0) return
      removePinnedScopeKeys(storageKeys)
      if (storageKeys.includes(itemsStorageKey)) {
        setItems([])
        setStorageFull(false)
      } else {
        retryPersistIfFull()
      }
      setStorageStats(computePinnedStorageStats(itemsStorageKey))
      setStorageRevision((rev) => rev + 1)
    },
    [itemsStorageKey, retryPersistIfFull],
  )

  const deleteChapterFromScope = React.useCallback(
    (storageKey: string, targetEntrySlug: string) => {
      if (storageKey === itemsStorageKey) {
        setItems((prev) =>
          normalizePinnedOrder(prev.filter((item) => item.entrySlug !== targetEntrySlug)),
        )
        return
      }
      removeChapterFromPinnedScope(storageKey, targetEntrySlug)
      retryPersistIfFull()
      setStorageStats(computePinnedStorageStats(itemsStorageKey))
      setStorageRevision((rev) => rev + 1)
    },
    [itemsStorageKey, retryPersistIfFull],
  )

  const registerBlockCatalog = React.useCallback(
    (catalog: Map<string, PinnedBlockDraft>) => {
      blockCatalogRef.current = catalog
    },
    [],
  )

  const pinBlockIds = React.useCallback(
    (blockIds: string[]) => {
      const resolved: PinnedBlockDraft[] = []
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
          if (
            single.blockId &&
            prev.some((entry) => isWholeBlockMatch(entry, entrySlug, single.blockId!))
          ) {
            return prev
          }
          return normalizePinnedOrder([buildItemFromDraft(single), ...prev])
        })
      } else {
        const groupChildren: PinnedGroupChild[] = resolved
          .filter(
            (child): child is PinnedBlockDraft & {
              kind: Exclude<PinnedBlockPayload['kind'], 'group'>
              payload: Exclude<PinnedBlockPayload, { kind: 'group' }>
            } => child.kind !== 'group' && child.payload.kind !== 'group',
          )
          .map((child) => ({
            blockId: child.blockId,
            kind: child.kind,
            label: child.label,
            payload: child.payload,
          }))
        if (groupChildren.length === 0) return
        const firstBlockId = groupChildren[0]!.blockId
        const groupDraft: PinnedBlockDraft = {
          blockId: firstBlockId,
          kind: 'group',
          label: '组合',
          sectionTitle: resolveSectionForBlock(firstBlockId, tocRef.current),
          payload: {
            kind: 'group',
            blocks: groupChildren,
          },
        }
        setItems((prev) => normalizePinnedOrder([buildItemFromDraft(groupDraft), ...prev]))
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('lib:pinned-added'))
      }
    },
    [entrySlug, buildItemFromDraft],
  )

  const locateBlock = React.useCallback(
    (id: string) => {
      if (typeof document === 'undefined') return
      const matched = items.find((entry) => entry.id === id)
      const targetBlockId = matched?.blockId ?? null
      if (!targetBlockId) return

      if (matched && matched.entrySlug !== entrySlug && matched.entryHref) {
        try {
          const marker: StoredCrossJumpBack = {
            scopeKey,
            targetEntrySlug: matched.entrySlug,
            originHref: entryHref,
            originEntrySlug: entrySlug,
            originLabel: entryTitle,
            originScrollY: Math.max(0, Math.round(window.scrollY)),
            createdAt: Date.now(),
          }
          window.sessionStorage.setItem(CROSS_JUMP_BACK_STORAGE_KEY, JSON.stringify(marker))
        } catch {
          // Ignore storage errors
        }
        setMobileExpanded(false)
        const separator = matched.entryHref.includes('?') ? '&' : '?'
        router.push(`${matched.entryHref}${separator}locateBlock=${encodeURIComponent(targetBlockId)}`)
        return
      }

      const targetEl = document.querySelector<HTMLElement>(
        `[data-block-id="${CSS.escape(targetBlockId)}"]`,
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
    [items, entrySlug, entryTitle, entryHref, scopeKey, recordJumpOrigin, router],
  )

  const value = React.useMemo<PinnedBlocksContextValue>(
    () => ({
      scope,
      scopeKey,
      itemsStorageKey,
      currentEntrySlug: entrySlug,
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
      floatingRestored,
      setFloatingOpen,
      mobileExpanded,
      setMobileExpanded,
      setSelectionPinActive,
      jumpBackTarget,
      recordJumpOrigin,
      jumpBack,
      dismissJumpBack,
      storageStats,
      storageFull,
      storageRevision,
      managerOpen,
      setManagerOpen,
      deleteScopeRecordsBatch,
      deleteChapterFromScope,
    }),
    [
      scope,
      scopeKey,
      itemsStorageKey,
      entrySlug,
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
      floatingRestored,
      setFloatingOpen,
      mobileExpanded,
      jumpBackTarget,
      recordJumpOrigin,
      jumpBack,
      dismissJumpBack,
      storageStats,
      storageFull,
      storageRevision,
      managerOpen,
      deleteScopeRecordsBatch,
      deleteChapterFromScope,
    ],
  )

  const blockPinValue = React.useMemo<PinnedBlockPinContextValue>(
    () => ({ isPinned, togglePin }),
    [isPinned, togglePin],
  )

  return (
    <PinnedBlockPinContext.Provider value={blockPinValue}>
      <PinnedBlocksContext.Provider value={value}>
        <SelectionPinActiveContext.Provider value={selectionPinActive}>
          {children}
        </SelectionPinActiveContext.Provider>
      </PinnedBlocksContext.Provider>
    </PinnedBlockPinContext.Provider>
  )
}

export function useOptionalPinnedBlocks(): PinnedBlocksContextValue | null {
  return React.useContext(PinnedBlocksContext)
}

export function useOptionalBlockPin(): PinnedBlockPinContextValue | null {
  return React.useContext(PinnedBlockPinContext)
}

export function useSelectionPinActive(): boolean {
  return React.useContext(SelectionPinActiveContext)
}
