import type {
  PinnedBlockItem,
  PinnedBlockPayload,
  PinnedGroupChild,
  PinnedScope,
} from '@/components/reader/PinnedBlocksProvider'
import { parseStandaloneIframeMarkdown } from '@/lib/markdown'

export const PINNED_STORAGE_PREFIX = 'lib-pinned-blocks:'
const PINNED_SOFT_LIMIT_BYTES = 1.5 * 1024 * 1024 // 1.5 MB for pinned blocks
const TOTAL_STORAGE_SOFT_LIMIT_BYTES = 3.5 * 1024 * 1024 // 3.5 MB for entire origin

export interface StoredPinnedScopeRecord {
  scopeType: PinnedScope
  scopeSlug: string
  scopeKey: string
  title: string
  href: string
  updatedAt: number
  items: PinnedBlockItem[]
}

export interface PinnedChapterBucket {
  entrySlug: string
  entryTitle: string
  entryHref: string
  count: number
  bytes: number
}

export interface PinnedScopeSummary {
  storageKey: string
  scopeKey: string
  scopeType: PinnedScope
  scopeSlug: string
  title: string
  href: string
  updatedAt: number
  itemCount: number
  bytes: number
  chapters: PinnedChapterBucket[]
}

export interface PinnedStorageStats {
  pinnedBytes: number
  totalBytes: number
  scopeCount: number
  otherScopeCount: number
  isNearLimit: boolean
}

export function createPinnedItemId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `pin_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

export function normalizePinnedOrder(items: PinnedBlockItem[]): PinnedBlockItem[] {
  return items.map((item, idx) =>
    item.sortOrder === idx ? item : { ...item, sortOrder: idx },
  )
}

function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as { name?: string; code?: number }
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  )
}

function isValidPinnedItem(entry: unknown): entry is PinnedBlockItem {
  if (!entry || typeof entry !== 'object') return false
  const item = entry as Partial<PinnedBlockItem>
  return (
    typeof item.id === 'string' &&
    item.id.length > 0 &&
    (item.scopeType === 'series' || item.scopeType === 'entry') &&
    typeof item.scopeSlug === 'string' &&
    typeof item.entrySlug === 'string' &&
    typeof item.entryTitle === 'string' &&
    typeof item.entryHref === 'string' &&
    (item.blockId === null || typeof item.blockId === 'string') &&
    typeof item.kind === 'string' &&
    typeof item.label === 'string' &&
    Boolean(item.payload) &&
    typeof item.sortOrder === 'number' &&
    typeof item.createdAt === 'number' &&
    typeof item.updatedAt === 'number'
  )
}

function upgradeLegacyIframePayload(
  payload: Exclude<PinnedBlockPayload, { kind: 'group' }>,
): Exclude<PinnedBlockPayload, { kind: 'group' }> | null {
  if (payload.kind !== 'paragraph') return null
  if (payload.translatorNote && payload.translatorNote.trim()) return null
  const hasEn = Boolean(payload.en && payload.en.trim())
  const zhIframe = parseStandaloneIframeMarkdown(payload.zh)
  const enIframe = hasEn ? parseStandaloneIframeMarkdown(payload.en) : null
  if (!zhIframe || (hasEn && !enIframe)) return null
  const resolved = !zhIframe.isCorruptedSrc
    ? zhIframe
    : enIframe && !enIframe.isCorruptedSrc
      ? enIframe
      : zhIframe
  return {
    kind: 'embed',
    src: resolved.src,
    hostname: resolved.hostname ?? null,
    title: zhIframe.title ?? null,
    enTitle: enIframe?.title ?? null,
    height: resolved.height ?? enIframe?.height ?? zhIframe.height ?? null,
    isAllowedHost: resolved.isAllowedHost,
    isCorruptedSrc: resolved.isCorruptedSrc,
  }
}

function normalizeLegacyPinnedItem(item: PinnedBlockItem): PinnedBlockItem {
  if (item.payload.kind === 'paragraph') {
    const upgraded = upgradeLegacyIframePayload(item.payload)
    if (upgraded) {
      return {
        ...item,
        kind: 'embed',
        label: '交互',
        payload: upgraded,
      }
    }
    return item
  }

  if (item.payload.kind === 'group') {
    let changed = false
    const nextBlocks: PinnedGroupChild[] = item.payload.blocks.map((child) => {
      const upgraded = upgradeLegacyIframePayload(child.payload)
      if (!upgraded) return child
      changed = true
      return {
        ...child,
        kind: 'embed',
        label: '交互',
        payload: upgraded,
      }
    })
    if (changed) {
      return {
        ...item,
        payload: {
          kind: 'group',
          blocks: nextBlocks,
        },
      }
    }
  }

  return item
}

export function parseStoredRecord(raw: string | null): StoredPinnedScopeRecord | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<StoredPinnedScopeRecord> | null
    if (!parsed || typeof parsed !== 'object') return null
    if (parsed.scopeType !== 'series' && parsed.scopeType !== 'entry') return null
    if (
      typeof parsed.scopeSlug !== 'string' ||
      typeof parsed.scopeKey !== 'string' ||
      typeof parsed.title !== 'string' ||
      typeof parsed.href !== 'string' ||
      !Array.isArray(parsed.items)
    ) {
      return null
    }
    const items = parsed.items
      .filter(isValidPinnedItem)
      .map(normalizeLegacyPinnedItem)
      .sort((a, b) => a.sortOrder - b.sortOrder)
    if (items.length === 0) return null
    return {
      scopeType: parsed.scopeType,
      scopeSlug: parsed.scopeSlug,
      scopeKey: parsed.scopeKey,
      title: parsed.title,
      href: parsed.href,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
      items: normalizePinnedOrder(items),
    }
  } catch {
    return null
  }
}

export function readPinnedScopeItems(storageKey: string): PinnedBlockItem[] {
  if (typeof window === 'undefined') return []
  try {
    const record = parseStoredRecord(window.localStorage.getItem(storageKey))
    return record?.items ?? []
  } catch {
    return []
  }
}

function estimateStringBytes(value: string): number {
  return value.length * 2
}

export function formatStorageBytes(bytes: number): string {
  if (bytes < 1024) return `${Math.max(1, Math.round(bytes))} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`
  const mb = kb / 1024
  return `${mb.toFixed(2)} MB`
}

export function writePinnedScopeRecord(
  storageKey: string,
  record: StoredPinnedScopeRecord,
): { ok: true } | { ok: false; quotaExceeded: boolean } {
  if (typeof window === 'undefined') return { ok: true }
  try {
    if (record.items.length === 0) {
      window.localStorage.removeItem(storageKey)
      return { ok: true }
    }
    const normalized: StoredPinnedScopeRecord = {
      ...record,
      items: normalizePinnedOrder(record.items),
    }
    window.localStorage.setItem(storageKey, JSON.stringify(normalized))
    return { ok: true }
  } catch (err) {
    return { ok: false, quotaExceeded: isQuotaExceededError(err) }
  }
}

export function computePinnedStorageStats(
  currentStorageKey: string,
): PinnedStorageStats {
  if (typeof window === 'undefined') {
    return {
      pinnedBytes: 0,
      totalBytes: 0,
      scopeCount: 0,
      otherScopeCount: 0,
      isNearLimit: false,
    }
  }

  let pinnedBytes = 0
  let totalBytes = 0
  let scopeCount = 0
  let otherScopeCount = 0

  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i)
      if (!key) continue
      const val = window.localStorage.getItem(key) ?? ''
      const entryBytes = (key.length + val.length) * 2
      totalBytes += entryBytes

      if (key.startsWith(PINNED_STORAGE_PREFIX) && val.length > 2 && val.includes('"items"')) {
        pinnedBytes += entryBytes
        scopeCount += 1
        if (key !== currentStorageKey) {
          otherScopeCount += 1
        }
      }
    }
  } catch {
    // Ignore storage access errors
  }

  return {
    pinnedBytes,
    totalBytes,
    scopeCount,
    otherScopeCount,
    isNearLimit:
      pinnedBytes >= PINNED_SOFT_LIMIT_BYTES ||
      totalBytes >= TOTAL_STORAGE_SOFT_LIMIT_BYTES,
  }
}

export function listAllPinnedScopes(): PinnedScopeSummary[] {
  if (typeof window === 'undefined') return []
  const summaries: PinnedScopeSummary[] = []

  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i)
      if (!key || !key.startsWith(PINNED_STORAGE_PREFIX)) continue
      const raw = window.localStorage.getItem(key)
      const record = parseStoredRecord(raw)
      if (!raw || !record) continue

      const chapterMap = new Map<string, PinnedChapterBucket>()
      if (record.scopeType === 'series') {
        for (const item of record.items) {
          const itemBytes = estimateStringBytes(JSON.stringify(item))
          const existing = chapterMap.get(item.entrySlug)
          if (existing) {
            existing.count += 1
            existing.bytes += itemBytes
          } else {
            chapterMap.set(item.entrySlug, {
              entrySlug: item.entrySlug,
              entryTitle: item.entryTitle,
              entryHref: item.entryHref,
              count: 1,
              bytes: itemBytes,
            })
          }
        }
      }

      summaries.push({
        storageKey: key,
        scopeKey: record.scopeKey,
        scopeType: record.scopeType,
        scopeSlug: record.scopeSlug,
        title: record.title,
        href: record.href,
        updatedAt: record.updatedAt,
        itemCount: record.items.length,
        bytes: (key.length + raw.length) * 2,
        chapters: Array.from(chapterMap.values()),
      })
    }
  } catch {
    return []
  }

  summaries.sort((a, b) => {
    if (b.updatedAt !== a.updatedAt) return b.updatedAt - a.updatedAt
    return b.bytes - a.bytes
  })

  return summaries
}

export function removePinnedScopeKeys(storageKeys: string[]): void {
  if (typeof window === 'undefined') return
  try {
    for (const key of storageKeys) {
      if (key.startsWith(PINNED_STORAGE_PREFIX)) {
        window.localStorage.removeItem(key)
      }
    }
  } catch {
    // Ignore storage errors
  }
}

export function removeChapterFromPinnedScope(
  storageKey: string,
  entrySlug: string,
): PinnedBlockItem[] {
  if (typeof window === 'undefined') return []
  try {
    const record = parseStoredRecord(window.localStorage.getItem(storageKey))
    if (!record) return []

    const remaining = normalizePinnedOrder(
      record.items.filter((item) => item.entrySlug !== entrySlug),
    )

    if (remaining.length === 0) {
      window.localStorage.removeItem(storageKey)
      return []
    }

    const updated: StoredPinnedScopeRecord = {
      ...record,
      updatedAt: Date.now(),
      items: remaining,
    }
    window.localStorage.setItem(storageKey, JSON.stringify(updated))
    return remaining
  } catch {
    return []
  }
}
