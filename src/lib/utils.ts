import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

import type {
  ChapterGroup,
  ContentBlock,
  LibEntry,
  LibSeries,
  TocItem,
} from '@/types/cms'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function formatDate(dateStr?: string | null): string {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

function slugifyHeading(text: string): string {
  const trimmed = text.trim().replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  if (!trimmed) return ''

  const ascii = trimmed
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[`*_~[\]()]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')

  if (ascii) return ascii

  return trimmed
    .toLowerCase()
    .replace(/[^\u4e00-\u9fff\u3400-\u4dbfa-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function resolveHeadingAnchors(blocks: ContentBlock[] = []): Map<number, string> {
  const used = new Map<string, number>()
  const result = new Map<number, string>()

  blocks.forEach((block, index) => {
    if (block.blockType !== 'biHeading') return
    const derivedSlug =
      (block.en && slugifyHeading(block.en)) ||
      (block.zh && slugifyHeading(block.zh)) ||
      ''
    const storedAnchor = block.anchor ? slugifyHeading(block.anchor.trim()) : ''
    const isStaleDoubledAnchor =
      Boolean(storedAnchor) &&
      derivedSlug.length >= 2 &&
      storedAnchor === `${derivedSlug}${derivedSlug}`

    const rawBase =
      (!isStaleDoubledAnchor && storedAnchor) ||
      derivedSlug ||
      `section-${index + 1}`

    const base = slugifyHeading(rawBase) || `section-${index + 1}`
    const count = used.get(base) ?? 0
    used.set(base, count + 1)

    result.set(index, count === 0 ? base : `${base}-${count + 1}`)
  })

  return result
}

export function extractToc(blocks: ContentBlock[] = []): TocItem[] {
  const anchors = resolveHeadingAnchors(blocks)
  const items: TocItem[] = []

  blocks.forEach((block, index) => {
    if (block.blockType !== 'biHeading') return
    items.push({
      id: anchors.get(index) ?? `section-${index + 1}`,
      level: block.level || 'h2',
      zh: block.zh ?? '',
      en: block.en,
    })
  })

  return items
}

export function hasBilingualContent(blocks: ContentBlock[] = []): boolean {
  return blocks.some((block) => {
    if (
      block.blockType !== 'biParagraph' &&
      block.blockType !== 'biHeading' &&
      block.blockType !== 'callout'
    ) {
      return false
    }
    const zh = block.zh?.trim() ?? ''
    const en = block.en?.trim() ?? ''
    return Boolean(zh && en && zh !== en)
  })
}

export function isOriginalOnlyEntry(entry: {
  originalOnly?: boolean | null
  contentBlocks?: ContentBlock[] | null
}): boolean {
  if (typeof entry.originalOnly === 'boolean') {
    return entry.originalOnly
  }

  const blocks = entry.contentBlocks
  if (Array.isArray(blocks) && blocks.length > 0) {
    let hasEnText = false
    for (const block of blocks) {
      if (
        block.blockType !== 'biParagraph' &&
        block.blockType !== 'biHeading' &&
        block.blockType !== 'callout'
      ) {
        continue
      }
      const zh = block.zh?.trim() ?? ''
      const en = block.en?.trim() ?? ''
      if (zh && zh !== en) {
        return false
      }
      if (en) {
        hasEnText = true
      }
    }
    return hasEnText
  }

  return false
}

function sortChapters(chapters: LibEntry[]): LibEntry[] {
  return [...chapters].sort((a, b) => {
    const orderA = a.chapterOrder ?? 10
    const orderB = b.chapterOrder ?? 10
    if (orderA !== orderB) return orderA - orderB
    return a.title.localeCompare(b.title, 'zh-CN')
  })
}

export function groupChaptersBySection(
  series: LibSeries,
  chapters: LibEntry[],
): ChapterGroup[] {
  const sorted = sortChapters(chapters)
  const definedGroups = (series.sectionGroups ?? [])
    .map((g) => g.title.trim())
    .filter(Boolean)

  if (definedGroups.length === 0) {
    const byGroup = new Map<string, LibEntry[]>()
    for (const ch of sorted) {
      const key = ch.sectionGroup?.trim() || '全部章节'
      const list = byGroup.get(key) ?? []
      list.push(ch)
      byGroup.set(key, list)
    }
    return Array.from(byGroup.entries()).map(([title, list]) => ({
      title,
      chapters: list,
    }))
  }

  const bucket = new Map<string, LibEntry[]>()
  for (const name of definedGroups) {
    bucket.set(name, [])
  }

  const ungrouped: LibEntry[] = []
  for (const ch of sorted) {
    const groupName = ch.sectionGroup?.trim()
    if (groupName && bucket.has(groupName)) {
      bucket.get(groupName)!.push(ch)
    } else if (groupName) {
      const existing = bucket.get(groupName) ?? []
      existing.push(ch)
      bucket.set(groupName, existing)
    } else {
      ungrouped.push(ch)
    }
  }

  const groups: ChapterGroup[] = []
  for (const [title, list] of bucket.entries()) {
    if (list.length > 0) {
      groups.push({ title, chapters: list })
    }
  }
  if (ungrouped.length > 0) {
    groups.push({
      title: groups.length > 0 ? '其他章节' : '全部章节',
      chapters: ungrouped,
    })
  }

  return groups
}

export function flattenGroupedChapters(groups: ChapterGroup[]): LibEntry[] {
  return groups.flatMap((group) => group.chapters)
}
