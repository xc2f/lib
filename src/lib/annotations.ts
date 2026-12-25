import type {
  ContentBlock,
  LibAnnotation,
  LibAnnotationAnchor,
  LibAnnotationColor,
  LibAnnotationLang,
} from '@/types/cms'

export function extractBlockOrder(blocks: readonly ContentBlock[]): string[] {
  return blocks.map((block, index) => block.id ?? `${block.blockType}-${index}`)
}

export function sortAnnotationsByPosition(
  annotations: readonly LibAnnotation[],
  blockOrder: readonly string[],
  englishFirst = false,
): LibAnnotation[] {
  if (annotations.length <= 1) return [...annotations]

  const blockIndexMap = new Map<string, number>()
  for (let i = 0; i < blockOrder.length; i += 1) {
    blockIndexMap.set(blockOrder[i]!, i)
  }

  const langRank = (lang: LibAnnotationLang): number => {
    if (lang === 'note') return 2
    if (englishFirst) return lang === 'en' ? 0 : 1
    return lang === 'zh' ? 0 : 1
  }

  return [...annotations].sort((a, b) => {
    const blockA = blockIndexMap.get(a.anchor.blockId) ?? Number.MAX_SAFE_INTEGER
    const blockB = blockIndexMap.get(b.anchor.blockId) ?? Number.MAX_SAFE_INTEGER
    if (blockA !== blockB) return blockA - blockB

    const langDiff = langRank(a.anchor.lang) - langRank(b.anchor.lang)
    if (langDiff !== 0) return langDiff

    if (a.anchor.startOffset !== b.anchor.startOffset) {
      return a.anchor.startOffset - b.anchor.startOffset
    }

    if (a.anchor.endOffset !== b.anchor.endOffset) {
      return a.anchor.endOffset - b.anchor.endOffset
    }

    const timeDiff = a.createdAt.localeCompare(b.createdAt)
    if (timeDiff !== 0) return timeDiff

    return a.id.localeCompare(b.id)
  })
}

export interface AnnotationColorMeta {
  id: LibAnnotationColor
  label: string
  dotClass: string
  privateDotClass: string
  barClass: string
  barTextClass: string
  softBgClass: string
}

export const ANNOTATION_COLORS: AnnotationColorMeta[] = [
  {
    id: 'amber',
    label: '琥珀',
    dotClass: 'bg-[#D9A441]/95 dark:bg-[#DDA94B]/85',
    privateDotClass:
      'bg-[#D9A441]/14 text-[#D49C30]/95 ring-1 ring-inset ring-[#D9A441]/35 dark:bg-[#DDA94B]/12 dark:text-[#DDA94B]/90 dark:ring-[#DDA94B]/30',
    barClass: 'bg-[#D9A441]/90 dark:bg-[#DDA94B]/80',
    barTextClass: 'text-[#D49C30]/95 dark:text-[#DDA94B]/90',
    softBgClass: 'bg-[#D9A441]/10',
  },
  {
    id: 'sage',
    label: '鼠尾草',
    dotClass: 'bg-[#6B9E7D]/95 dark:bg-[#78AE8B]/85',
    privateDotClass:
      'bg-[#6B9E7D]/14 text-[#609673]/95 ring-1 ring-inset ring-[#6B9E7D]/35 dark:bg-[#78AE8B]/12 dark:text-[#78AE8B]/90 dark:ring-[#78AE8B]/30',
    barClass: 'bg-[#6B9E7D]/90 dark:bg-[#78AE8B]/80',
    barTextClass: 'text-[#609673]/95 dark:text-[#78AE8B]/90',
    softBgClass: 'bg-[#6B9E7D]/10',
  },
  {
    id: 'sky',
    label: '柔雾蓝',
    dotClass: 'bg-[#5D8FBF]/95 dark:bg-[#6FA2D1]/85',
    privateDotClass:
      'bg-[#5D8FBF]/14 text-[#5488BA]/95 ring-1 ring-inset ring-[#5D8FBF]/35 dark:bg-[#6FA2D1]/12 dark:text-[#6FA2D1]/90 dark:ring-[#6FA2D1]/30',
    barClass: 'bg-[#5D8FBF]/90 dark:bg-[#6FA2D1]/80',
    barTextClass: 'text-[#5488BA]/95 dark:text-[#6FA2D1]/90',
    softBgClass: 'bg-[#5D8FBF]/10',
  },
  {
    id: 'rose',
    label: '浅玫瑰',
    dotClass: 'bg-[#C97A87]/95 dark:bg-[#D48895]/85',
    privateDotClass:
      'bg-[#C97A87]/14 text-[#C47280]/95 ring-1 ring-inset ring-[#C97A87]/35 dark:bg-[#D48895]/12 dark:text-[#D48895]/90 dark:ring-[#D48895]/30',
    barClass: 'bg-[#C97A87]/90 dark:bg-[#D48895]/80',
    barTextClass: 'text-[#C47280]/95 dark:text-[#D48895]/90',
    softBgClass: 'bg-[#C97A87]/10',
  },
]

export const PRIVATE_BAR_STRIPE_STYLE = {
  backgroundImage:
    'repeating-linear-gradient(-45deg, currentColor 0 1.75px, transparent 1.75px 5px)',
} as const

export const PRIVATE_DOT_STRIPE_STYLE = {
  backgroundImage:
    'repeating-linear-gradient(-45deg, currentColor 0 1.75px, transparent 1.75px 4.5px)',
} as const

export function getAnnotationColorMeta(color: LibAnnotationColor): AnnotationColorMeta {
  return ANNOTATION_COLORS.find((item) => item.id === color) ?? ANNOTATION_COLORS[0]
}

export const ANNOTATION_LANG_LABELS: Record<LibAnnotationLang, string> = {
  zh: '中',
  en: 'EN',
  note: '译者注',
}

interface TextSegment {
  node: Text
  start: number
  end: number
}

function isIgnoredElement(el: Element | null): boolean {
  if (!el) return false
  return Boolean(
    el.closest('.katex-mathml, [data-ann-ignore="true"], script, style, noscript'),
  )
}

function collectTextSegments(container: Element): {
  segments: TextSegment[]
  fullText: string
} {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || node.nodeValue.length === 0) {
        return NodeFilter.FILTER_REJECT
      }
      if (isIgnoredElement(node.parentElement)) {
        return NodeFilter.FILTER_REJECT
      }
      return NodeFilter.FILTER_ACCEPT
    },
  })

  const segments: TextSegment[] = []
  let offset = 0
  let current = walker.nextNode()
  while (current) {
    const textNode = current as Text
    const len = textNode.nodeValue?.length ?? 0
    if (len > 0) {
      segments.push({ node: textNode, start: offset, end: offset + len })
      offset += len
    }
    current = walker.nextNode()
  }

  return {
    segments,
    fullText: segments.map((seg) => seg.node.nodeValue ?? '').join(''),
  }
}

function findAnnotationContainer(node: Node | null): HTMLElement | null {
  if (!node) return null
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement
  return el?.closest<HTMLElement>('[data-ann-block][data-ann-lang]') ?? null
}

function resolveBoundaryOffset(
  container: Element,
  segments: TextSegment[],
  targetNode: Node,
  targetOffset: number,
): number | null {
  if (targetNode.nodeType === Node.TEXT_NODE) {
    const seg = segments.find((item) => item.node === targetNode)
    if (seg) {
      return seg.start + Math.max(0, Math.min(targetOffset, seg.end - seg.start))
    }
    // Text node inside an ignored subtree (e.g. .katex-mathml): fall through to DOM-order probe
  }

  // Measure length of all visible segments preceding the boundary point
  const probe = document.createRange()
  probe.setStart(container, 0)
  try {
    probe.setEnd(targetNode, targetOffset)
  } catch {
    return null
  }

  let total = 0
  for (const seg of segments) {
    const cmpEnd = probe.comparePoint(seg.node, seg.end - seg.start)
    if (cmpEnd <= 0) {
      // segment ends at or before probe end
      total = seg.end
    } else {
      const cmpStart = probe.comparePoint(seg.node, 0)
      if (cmpStart < 0) {
        total = seg.start
      }
      break
    }
  }
  return total
}

export interface CapturedSelection {
  anchor: LibAnnotationAnchor
  rect: DOMRect
}

const CONTEXT_WINDOW = 28

export function captureSelectionAnchor(selection: Selection | null): CapturedSelection | null {
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null

  const range = selection.getRangeAt(0)
  if (range.collapsed) return null

  const startContainerEl = findAnnotationContainer(range.startContainer)
  const endContainerEl = findAnnotationContainer(range.endContainer)

  if (!startContainerEl || !endContainerEl || startContainerEl !== endContainerEl) {
    return null
  }

  const blockId = startContainerEl.dataset.annBlock
  const lang = startContainerEl.dataset.annLang as LibAnnotationLang | undefined
  if (!blockId || !lang || (lang !== 'zh' && lang !== 'en' && lang !== 'note')) {
    return null
  }

  const { segments, fullText } = collectTextSegments(startContainerEl)
  if (segments.length === 0) return null

  const rawStart = resolveBoundaryOffset(
    startContainerEl,
    segments,
    range.startContainer,
    range.startOffset,
  )
  const rawEnd = resolveBoundaryOffset(
    startContainerEl,
    segments,
    range.endContainer,
    range.endOffset,
  )

  if (rawStart === null || rawEnd === null || rawEnd <= rawStart) {
    return null
  }

  // Trim leading/trailing whitespace from the captured range
  let startOffset = rawStart
  let endOffset = rawEnd
  while (startOffset < endOffset && /\s/.test(fullText[startOffset])) {
    startOffset += 1
  }
  while (endOffset > startOffset && /\s/.test(fullText[endOffset - 1])) {
    endOffset -= 1
  }

  const exact = fullText.slice(startOffset, endOffset)
  if (!exact || exact.length > 2000) return null

  const prefix = fullText.slice(Math.max(0, startOffset - CONTEXT_WINDOW), startOffset)
  const suffix = fullText.slice(endOffset, Math.min(fullText.length, endOffset + CONTEXT_WINDOW))

  const rect = range.getBoundingClientRect()
  if (rect.width === 0 && rect.height === 0) return null

  return {
    anchor: {
      blockId,
      lang,
      startOffset,
      endOffset,
      exact,
      prefix,
      suffix,
    },
    rect,
  }
}

function buildRangeFromOffsets(
  segments: TextSegment[],
  startOffset: number,
  endOffset: number,
): Range | null {
  let startNode: Text | null = null
  let startLocal = 0
  let endNode: Text | null = null
  let endLocal = 0

  for (const seg of segments) {
    if (!startNode && startOffset >= seg.start && startOffset < seg.end) {
      startNode = seg.node
      startLocal = startOffset - seg.start
    }
    if (endOffset > seg.start && endOffset <= seg.end) {
      endNode = seg.node
      endLocal = endOffset - seg.start
      break
    }
  }

  if (!startNode || !endNode) return null

  const range = document.createRange()
  try {
    range.setStart(startNode, startLocal)
    range.setEnd(endNode, endLocal)
  } catch {
    return null
  }
  return range
}

function findFuzzyOffset(fullText: string, anchor: LibAnnotationAnchor): number {
  const { exact, prefix, suffix, startOffset } = anchor
  if (!exact) return -1

  const candidates: number[] = []
  let idx = fullText.indexOf(exact)
  while (idx !== -1) {
    candidates.push(idx)
    idx = fullText.indexOf(exact, idx + 1)
  }

  if (candidates.length === 0) return -1
  if (candidates.length === 1) return candidates[0]

  // Score each candidate by prefix/suffix match and proximity to original startOffset
  let bestIdx = candidates[0]
  let bestScore = -1
  for (const pos of candidates) {
    let score = 0
    if (prefix) {
      const actualPrefix = fullText.slice(Math.max(0, pos - prefix.length), pos)
      if (actualPrefix.endsWith(prefix)) score += 100
      else if (actualPrefix.endsWith(prefix.slice(-10))) score += 40
    }
    if (suffix) {
      const actualSuffix = fullText.slice(pos + exact.length, pos + exact.length + suffix.length)
      if (actualSuffix.startsWith(suffix)) score += 100
      else if (actualSuffix.startsWith(suffix.slice(0, 10))) score += 40
    }
    const distancePenalty = Math.min(30, Math.abs(pos - startOffset) / 20)
    score -= distancePenalty
    if (score > bestScore) {
      bestScore = score
      bestIdx = pos
    }
  }

  return bestIdx
}

function isElementCollapsed(container: HTMLElement): boolean {
  if (container.closest('[data-ann-collapsed="true"]')) return true
  const rect = container.getBoundingClientRect()
  return rect.width === 0 || rect.height === 0
}

export function resolveAnchorToRange(
  root: ParentNode,
  anchor: LibAnnotationAnchor,
): Range | null {
  const selector = `[data-ann-block="${CSS.escape(anchor.blockId)}"][data-ann-lang="${CSS.escape(anchor.lang)}"]`
  const container = root.querySelector<HTMLElement>(selector)
  if (!container) return null

  // Skip containers currently collapsed/hidden (e.g. secondary bilingual text in grid-rows-[0fr])
  if (isElementCollapsed(container)) {
    return null
  }

  const { segments, fullText } = collectTextSegments(container)
  if (segments.length === 0) return null

  // 1. Exact offset fast path
  if (
    anchor.startOffset >= 0 &&
    anchor.endOffset <= fullText.length &&
    fullText.slice(anchor.startOffset, anchor.endOffset) === anchor.exact
  ) {
    return buildRangeFromOffsets(segments, anchor.startOffset, anchor.endOffset)
  }

  // 2. Fuzzy quote fallback
  const fuzzyStart = findFuzzyOffset(fullText, anchor)
  if (fuzzyStart !== -1) {
    return buildRangeFromOffsets(segments, fuzzyStart, fuzzyStart + anchor.exact.length)
  }

  return null
}

export function isAnchorCollapsedInDom(root: ParentNode, anchor: LibAnnotationAnchor): boolean {
  const selector = `[data-ann-block="${CSS.escape(anchor.blockId)}"][data-ann-lang="${CSS.escape(anchor.lang)}"]`
  const container = root.querySelector<HTMLElement>(selector)
  if (!container) return false
  return isElementCollapsed(container)
}

function formatExportTimestamp(date: Date): string {
  const yyyy = date.getFullYear()
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  const hh = String(date.getHours()).padStart(2, '0')
  const min = String(date.getMinutes()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`
}

function formatAnnotationItemMarkdown(
  item: LibAnnotation,
  index: number,
  headingPrefix: '###' | '####',
): string[] {
  const colorMeta = getAnnotationColorMeta(item.color)
  const langLabel =
    item.anchor.lang === 'zh'
      ? '中文'
      : item.anchor.lang === 'en'
        ? '原文'
        : ANNOTATION_LANG_LABELS[item.anchor.lang]
  const metaParts = [langLabel, colorMeta.label]
  if (item.visibility === 'private') {
    metaParts.push('私有')
  }

  const lines: string[] = [
    `${headingPrefix} ${index}. ${metaParts.join(' · ')}`,
    '',
  ]

  const quoteLines = item.anchor.exact
    .trim()
    .split(/\r?\n/)
    .map((l) => `> ${l}`)
    .join('\n')
  lines.push(quoteLines, '')

  const trimmedNote = item.note.trim()
  if (trimmedNote) {
    const isMultiline = trimmedNote.includes('\n')
    if (isMultiline) {
      lines.push('**批注**', '', trimmedNote, '')
    } else {
      lines.push(`**批注**：${trimmedNote}`, '')
    }
  }

  return lines
}

export function formatAnnotationsAsMarkdown(
  title: string,
  pageUrl: string,
  annotations: LibAnnotation[],
): string {
  const notedCount = annotations.filter((item) => item.note.trim().length > 0).length
  const lines: string[] = [`# ${title} — 划线笔记`, '']
  if (pageUrl) {
    lines.push(`- 来源：[${title}](${pageUrl})`)
  }
  lines.push(
    `- 统计：共 ${annotations.length} 条划线${notedCount > 0 ? `（含 ${notedCount} 条批注）` : ''}`,
    `- 导出时间：${formatExportTimestamp(new Date())}`,
    '',
    '---',
    '',
  )

  annotations.forEach((item, idx) => {
    lines.push(...formatAnnotationItemMarkdown(item, idx + 1, '###'))
  })

  return lines.join('\n').trim() + '\n'
}

export interface SeriesAnnotationExportChapter {
  slug: string
  title: string
  url?: string
  annotations: LibAnnotation[]
}

export function formatSeriesAnnotationsAsMarkdown(
  seriesTitle: string,
  seriesUrl: string,
  chapters: SeriesAnnotationExportChapter[],
): string {
  const nonEmptyChapters = chapters.filter((c) => c.annotations.length > 0)
  const totalCount = nonEmptyChapters.reduce((sum, c) => sum + c.annotations.length, 0)
  const notedCount = nonEmptyChapters.reduce(
    (sum, c) => sum + c.annotations.filter((a) => a.note.trim().length > 0).length,
    0,
  )

  const lines: string[] = [`# ${seriesTitle} — 专题笔记`, '']
  if (seriesUrl) {
    lines.push(`- 专题链接：[${seriesTitle}](${seriesUrl})`)
  }
  lines.push(
    `- 统计：${nonEmptyChapters.length} 个章节，共 ${totalCount} 条划线${notedCount > 0 ? `（含 ${notedCount} 条批注）` : ''}`,
    `- 导出时间：${formatExportTimestamp(new Date())}`,
    '',
    '---',
    '',
  )

  nonEmptyChapters.forEach((chapter, chapterIdx) => {
    if (chapterIdx > 0) {
      lines.push('---', '')
    }
    lines.push(
      chapter.url
        ? `## [${chapter.title}](${chapter.url})`
        : `## ${chapter.title}`,
      '',
    )

    chapter.annotations.forEach((item, idx) => {
      lines.push(...formatAnnotationItemMarkdown(item, idx + 1, '####'))
    })
  })

  return lines.join('\n').trim() + '\n'
}
