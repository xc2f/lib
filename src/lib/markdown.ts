const CJK_REGEX = /[\u4e00-\u9fff\u3400-\u4dbf\u3000-\u303f\uff00-\uffef]/
const PLACEHOLDER_START = '\uE000'
const PLACEHOLDER_END = '\uE001'
const ASCII_WORD_CHAR = /[A-Za-z0-9_]/

/**
 * Normalizes CommonMark underscore emphasis (`_..._`, `__...__`, `___...___`)
 * into asterisk emphasis (`*...*`, `**...**`, `***...***`) so CJK prose without
 * spaces renders italic/bold cleanly, while protecting code spans, math, URLs,
 * HTML tags, and ASCII snake_case identifiers.
 */
export function normalizeMarkdownEmphasis(input: string): string {
  if (!input || !input.includes('_')) return input

  const protectedSpans: string[] = []
  const stash = (segment: string): string => {
    const idx = protectedSpans.length
    protectedSpans.push(segment)
    return `${PLACEHOLDER_START}${idx}${PLACEHOLDER_END}`
  }

  let text = input
    .replace(/(^|\n)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\2(?=\n|$)/g, (match) => stash(match))
    .replace(/(`+)([\s\S]*?)\1/g, (match) => stash(match))
    .replace(/\$\$[\s\S]*?\$\$/g, (match) => stash(match))
    .replace(/(?<!\\)\$(?!\s)(?:\\\$|[^$\n])+?(?<!\s|\\)\$/g, (match) => stash(match))
    .replace(/(\]\()([^)\n]+)(\))/g, (_m, open: string, dest: string, close: string) => {
      return `${open}${stash(dest)}${close}`
    })
    .replace(/\b(?:https?:\/\/|mailto:)[^\s<>()]+/gi, (match) => stash(match))
    .replace(/<\/?[a-zA-Z][^>\n]*>/g, (match) => stash(match))

  const replaceDelimiter = (source: string, delimiter: '___' | '__' | '_'): string => {
    const replacementMarker = '*'.repeat(delimiter.length)
    const openBoundary = `(?<!\\\\)(?<!_)(?:(?<![A-Za-z0-9])|(?=${delimiter}[^A-Za-z0-9_\\s]))`
    const closeBoundary = `(?:(?![A-Za-z0-9])|(?<=[^A-Za-z0-9_\\s]${delimiter}))(?!_)`
    const pattern = new RegExp(
      `${openBoundary}${delimiter}(?!\\s|_)` +
        `((?:[^_\\n]|\\n(?!\\n))+?)` +
        `(?<!\\s|_|\\\\)${delimiter}${closeBoundary}`,
      'g',
    )

    return source.replace(pattern, (full, inner: string, offset: number, str: string) => {
      const charBefore = offset > 0 ? str[offset - 1]! : ''
      const charAfter = offset + full.length < str.length ? str[offset + full.length]! : ''

      if (!CJK_REGEX.test(inner)) {
        if (
          (charBefore && ASCII_WORD_CHAR.test(charBefore)) ||
          (charAfter && ASCII_WORD_CHAR.test(charAfter))
        ) {
          return full
        }
      }

      if (!inner.trim()) return full
      return `${replacementMarker}${inner}${replacementMarker}`
    })
  }

  text = replaceDelimiter(text, '___')
  text = replaceDelimiter(text, '__')
  text = replaceDelimiter(text, '_')

  if (protectedSpans.length > 0) {
    const restoreRegex = new RegExp(`${PLACEHOLDER_START}(\\d+)${PLACEHOLDER_END}`, 'g')
    text = text.replace(restoreRegex, (_m, idxStr: string) => {
      return protectedSpans[Number(idxStr)] ?? ''
    })
  }

  return text
}

/**
 * Strips inline Markdown syntax (code ticks, emphasis, links) for plain-text
 * surfaces like Table of Contents labels and `aria-label` attributes.
 */
export function stripInlineMarkdown(input: string): string {
  if (!input) return ''
  return normalizeMarkdownEmphasis(input)
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/(`+)([\s\S]*?)\1/g, (_m, _ticks, code: string) => code.trim())
    .replace(/(\*{1,3}|~~)(.+?)\1/g, '$2')
    .trim()
}

export interface ParsedStandaloneFigure {
  alt: string
  src: string
  caption?: string
}

const IMAGE_DEST_PATTERN = `(?:<([^>\\n]+)>|([^)\\s]+))(?:\\s+(?:"[^"]*"|'[^']*'))?`

const STANDALONE_FIGURE_RE = new RegExp(
  `^(?:\\[\\s*)?!\\[([^\\]]*)\\]\\(${IMAGE_DEST_PATTERN}\\)(?:\\s*\\]\\([^)\\n]+\\))?(?:\\s*\\n+\\s*(?:\\*\\*([^*\\n]+)\\*\\*|__([^_\\n]+)__|\\*([^*\\n]+)\\*|_([^_\\n]+)_))?$`,
)

const LINKED_OR_PLAIN_IMAGE_RE = new RegExp(
  `\\[\\s*!\\[[^\\]]*\\]\\(${IMAGE_DEST_PATTERN}\\)\\s*\\]\\([^)\\n]+\\)|!\\[[^\\]]*\\]\\(${IMAGE_DEST_PATTERN}\\)`,
  'g',
)

const INLINE_DATA_IMAGE_PLACEHOLDER_RE =
  /!\[\]\(\s*(?:<data:image\/[^>\n]+>|data:image\/[^)\s]+)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/gi

const NON_DATA_IMAGE_RE = /!\[[^\]]*\]\(\s*(?:<)?(?!data:)(?:https?:\/\/|\/)[^)\s>]+/i

/**
 * Strips scraped empty-alt `![](data:image/...)` LQIP placeholders (e.g. 8x8 BMP blur
 * stubs from Cloudflare Blog) when a real remote/local image is present in the same block.
 */
export function stripInlinePlaceholderImages(markdown: string): string {
  if (
    !markdown ||
    !markdown.includes('data:image/') ||
    !NON_DATA_IMAGE_RE.test(markdown)
  ) {
    return markdown
  }
  return markdown.replace(INLINE_DATA_IMAGE_PLACEHOLDER_RE, '').trim()
}

function normalizeMarkdownImageSrc(rawSrc: string): string {
  const trimmed = rawSrc.trim()
  if (trimmed.startsWith('<') && trimmed.endsWith('>')) {
    return trimmed.slice(1, -1).trim()
  }
  return trimmed
}

/**
 * Parses a standalone Markdown figure block — supporting both plain `![alt](src)`
 * and link-wrapped `[![alt](src)](href)` images, with an optional italic/bold caption.
 */
export function parseStandaloneFigureMarkdown(
  raw?: string | null,
): ParsedStandaloneFigure | null {
  if (!raw) return null
  const trimmed = stripInlinePlaceholderImages(raw).trim()
  if (!trimmed.startsWith('![') && !trimmed.startsWith('[![')) return null
  const match = trimmed.match(STANDALONE_FIGURE_RE)
  if (!match) return null
  const [, alt = '', angleSrc, plainSrc, boldStar, boldUnder, emStar, emUnder] = match
  const src = normalizeMarkdownImageSrc(angleSrc ?? plainSrc ?? '')
  if (!src) return null
  const caption = (boldStar ?? boldUnder ?? emStar ?? emUnder)?.trim()
  return { alt: alt.trim(), src, caption: caption || undefined }
}

/**
 * Extracts all normalized image URLs referenced in a Markdown snippet.
 */
function extractMarkdownImageSrcs(markdown?: string | null): Set<string> {
  const srcs = new Set<string>()
  if (!markdown || !markdown.includes('![')) return srcs

  for (const match of markdown.matchAll(LINKED_OR_PLAIN_IMAGE_RE)) {
    const rawSrc = match[1] ?? match[2] ?? match[3] ?? match[4] ?? ''
    const normalized = normalizeMarkdownImageSrc(rawSrc)
    if (normalized) srcs.add(normalized)
  }

  return srcs
}

/**
 * Removes images from `secondary` Markdown when the exact same image URL already
 * appears in `primary` Markdown, preventing duplicate image rendering in bilingual
 * views while preserving all surrounding text.
 */
export function stripDuplicateImagesFromMarkdown(
  secondary: string,
  primary: string,
): string {
  if (!secondary || !secondary.includes('![') || !primary || !primary.includes('![')) {
    return secondary
  }

  const cleanSecondary = stripInlinePlaceholderImages(secondary)
  const primarySrcs = extractMarkdownImageSrcs(stripInlinePlaceholderImages(primary))
  if (primarySrcs.size === 0) return cleanSecondary

  let removedAny = cleanSecondary !== secondary
  const stripped = cleanSecondary.replace(
    LINKED_OR_PLAIN_IMAGE_RE,
    (full, a1?: string, a2?: string, p1?: string, p2?: string) => {
      const normalized = normalizeMarkdownImageSrc(a1 ?? a2 ?? p1 ?? p2 ?? '')
      if (normalized && primarySrcs.has(normalized)) {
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
