type MdastNode = {
  type: string
  value?: string
  children?: MdastNode[]
  data?: {
    hName?: string
    hProperties?: Record<string, unknown>
  }
}

type HastNode = {
  type: string
  tagName?: string
  value?: string
  properties?: Record<string, unknown>
  children?: HastNode[]
}

const AUDIO_OPEN_TAG_RE = /^<audio\b([^>]*?)(\/)?>$/i
const AUDIO_FULL_TAG_RE = /^<audio\b([^>]*)>([\s\S]*?)<\/audio>$/i
const AUDIO_CLOSE_TAG_RE = /^<\/audio\s*>$/i
const SOURCE_TAG_RE = /<source\b([^>]*)>/i

function readTagAttr(attrs: string, name: string): string | undefined {
  const quoted = attrs.match(
    new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'),
  )
  if (quoted) return (quoted[1] ?? quoted[2] ?? '').trim()
  const unquoted = attrs.match(new RegExp(`\\b${name}\\s*=\\s*([^\\s"'>]+)`, 'i'))
  return unquoted?.[1]?.trim()
}

function sanitizeSafeAudioSrc(raw?: string): string | undefined {
  if (!raw) return undefined
  const trimmed = raw.trim()
  if (!trimmed || /[\uE000-\uF8FF]/.test(trimmed)) return undefined
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:') return undefined
    return parsed.toString()
  } catch {
    return undefined
  }
}

function buildAudioMdastNode(attrs: string, innerHtml = ''): MdastNode | null {
  let rawSrc = readTagAttr(attrs, 'src')
  if (!rawSrc && innerHtml) {
    const sourceMatch = innerHtml.match(SOURCE_TAG_RE)
    if (sourceMatch) rawSrc = readTagAttr(sourceMatch[1] ?? '', 'src')
  }
  const src = sanitizeSafeAudioSrc(rawSrc)
  if (!src) return null

  const rawPreload = readTagAttr(attrs, 'preload')?.toLowerCase()
  const preload =
    rawPreload === 'none' || rawPreload === 'metadata' || rawPreload === 'auto'
      ? rawPreload
      : 'none'
  const ariaLabel = readTagAttr(attrs, 'aria-label') || readTagAttr(attrs, 'title')

  return {
    type: 'libAudio',
    data: {
      hName: 'audio',
      hProperties: {
        src,
        controls: true,
        preload,
        ...(ariaLabel ? { 'aria-label': ariaLabel } : {}),
      },
    },
  }
}

function transformAudioNodes(node: MdastNode): void {
  if (!node.children || node.children.length === 0) return

  const nextChildren: MdastNode[] = []
  for (let i = 0; i < node.children.length; i += 1) {
    const child = node.children[i]!

    if (child.type === 'html' && typeof child.value === 'string') {
      const trimmed = child.value.trim()
      const fullMatch = trimmed.match(AUDIO_FULL_TAG_RE)
      if (fullMatch) {
        const audioNode = buildAudioMdastNode(fullMatch[1] ?? '', fullMatch[2] ?? '')
        if (audioNode) {
          nextChildren.push(audioNode)
          continue
        }
      }

      const openMatch = trimmed.match(AUDIO_OPEN_TAG_RE)
      if (openMatch) {
        const attrs = openMatch[1] ?? ''
        const isSelfClosing = Boolean(openMatch[2])
        if (isSelfClosing) {
          const audioNode = buildAudioMdastNode(attrs)
          if (audioNode) {
            nextChildren.push(audioNode)
            continue
          }
        } else {
          let closeIdx = -1
          let innerHtml = ''
          for (let j = i + 1; j < node.children.length; j += 1) {
            const sibling = node.children[j]!
            if (
              sibling.type === 'html' &&
              typeof sibling.value === 'string' &&
              AUDIO_CLOSE_TAG_RE.test(sibling.value.trim())
            ) {
              closeIdx = j
              break
            }
            if (typeof sibling.value === 'string') {
              innerHtml += sibling.value
            }
          }
          if (closeIdx !== -1) {
            const audioNode = buildAudioMdastNode(attrs, innerHtml)
            if (audioNode) {
              nextChildren.push(audioNode)
              i = closeIdx
              continue
            }
          }
        }
      }
    }

    transformAudioNodes(child)
    nextChildren.push(child)
  }

  node.children = nextChildren
}

/**
 * Remark plugin that safely converts `<audio>` HTML nodes with validated `https://`
 * sources into native `<audio>` HAST elements without enabling `rehype-raw`.
 */
export function remarkSafeAudio() {
  return (tree: MdastNode) => {
    transformAudioNodes(tree)
  }
}

function hastHasAudio(node: HastNode): boolean {
  if (node.type === 'element' && node.tagName === 'audio') return true
  return Boolean(node.children?.some(hastHasAudio))
}

function isEmptyHastCell(cell: HastNode): boolean {
  if (!cell.children || cell.children.length === 0) return true
  return cell.children.every(
    (child) => child.type === 'text' && (!child.value || child.value.trim().length === 0),
  )
}

function transformAudioTableColspan(node: HastNode): void {
  if (!node.children || node.children.length === 0) return

  if (node.type === 'element' && node.tagName === 'table' && hastHasAudio(node)) {
    const tbody = node.children.find(
      (child) => child.type === 'element' && child.tagName === 'tbody',
    )
    if (tbody?.children) {
      for (const row of tbody.children) {
        if (row.type !== 'element' || row.tagName !== 'tr' || !row.children) continue
        const tdCells = row.children.filter(
          (cell) => cell.type === 'element' && cell.tagName === 'td',
        )
        if (tdCells.length < 2) continue
        const firstCell = tdCells[0]!
        if (isEmptyHastCell(firstCell) || hastHasAudio(firstCell)) continue
        if (!tdCells.slice(1).every(isEmptyHastCell)) continue

        firstCell.properties = {
          ...firstCell.properties,
          colSpan: tdCells.length,
        }
        row.children = [firstCell]
      }
    }
    return
  }

  for (const child of node.children) {
    transformAudioTableColspan(child)
  }
}

/**
 * Rehype plugin that restores `colSpan` on text-only spanning rows in audio
 * comparison tables where HTML `<td colspan="N">` was flattened to GFM.
 */
export function rehypeAudioTableColspan() {
  return (tree: HastNode) => {
    transformAudioTableColspan(tree)
  }
}

export interface PausableMediaElement {
  paused: boolean
  pause: () => void
}

/**
 * Pauses all other currently playing `<audio>` elements (across both main prose
 * and pinned cards) when a new audio player starts playing.
 */
export function pauseOtherAudioElements(
  current: PausableMediaElement,
  audioElements: Iterable<PausableMediaElement>,
): void {
  for (const el of audioElements) {
    if (el !== current && !el.paused) {
      el.pause()
    }
  }
}

const AUDIO_ELEMENT_GLOBAL_RE = /<audio\b([^>]*?)(?:\/>|>([\s\S]*?)<\/audio\s*>)/gi

function extractAudioSrcFromParts(attrs: string, innerHtml = ''): string | undefined {
  let rawSrc = readTagAttr(attrs, 'src')
  if (!rawSrc && innerHtml) {
    const sourceMatch = innerHtml.match(SOURCE_TAG_RE)
    if (sourceMatch) rawSrc = readTagAttr(sourceMatch[1] ?? '', 'src')
  }
  return sanitizeSafeAudioSrc(rawSrc)
}

function extractMarkdownAudioSrcs(markdown?: string | null): Set<string> {
  const srcs = new Set<string>()
  if (!markdown || !/<audio\b/i.test(markdown)) return srcs

  for (const match of markdown.matchAll(AUDIO_ELEMENT_GLOBAL_RE)) {
    const src = extractAudioSrcFromParts(match[1] ?? '', match[2] ?? '')
    if (src) srcs.add(src)
  }

  return srcs
}

/**
 * Removes standalone/prose `<audio>` tags from `secondary` Markdown when the exact
 * same audio `src` already appears in `primary` Markdown, preventing duplicate
 * audio players from rendering in bilingual views or mobile tap expansions while
 * keeping GFM audio comparison table rows intact.
 */
export function stripDuplicateAudioFromMarkdown(
  secondary: string,
  primary: string,
): string {
  if (!secondary || !primary || !/<audio\b/i.test(secondary) || !/<audio\b/i.test(primary)) {
    return secondary
  }

  const primarySrcs = extractMarkdownAudioSrcs(primary)
  if (primarySrcs.size === 0) return secondary

  let removedAny = false
  const stripped = secondary.replace(
    AUDIO_ELEMENT_GLOBAL_RE,
    (full, attrs: string, innerHtml: string | undefined, offset: number, source: string) => {
      const lineStart = source.lastIndexOf('\n', offset - 1) + 1
      const lineEndIdx = source.indexOf('\n', offset + full.length)
      const line = source.slice(lineStart, lineEndIdx === -1 ? source.length : lineEndIdx)
      // Preserve `<audio>` inside GFM table rows so bilingual comparison tables keep their columns
      if (line.includes('|')) return full

      const src = extractAudioSrcFromParts(attrs ?? '', innerHtml ?? '')
      if (src && primarySrcs.has(src)) {
        removedAny = true
        return ''
      }
      return full
    },
  )

  if (!removedAny) return secondary

  return stripped
    .replace(/^[ \t]*(?:[-*+]|\d+\.)[ \t]*$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
