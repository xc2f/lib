import { stripDuplicateAudioFromMarkdown } from './markdownAudio.ts'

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
    .replace(/(?<!\\)\\\\\[[\s\S]*?(?<!\\)\\\\\]/g, (match) => stash(match))
    .replace(/(?<!\\)\\\[[\s\S]*?(?<!\\)\\\]/g, (match) => stash(match))
    .replace(/(?<!\\)\$(?!\s)(?:\\\$|[^$\n])+?(?<!\s|\\)\$/g, (match) => stash(match))
    .replace(/(?<!\\)\\\\\([^\n]*?(?<!\\)\\\\\)/g, (match) => stash(match))
    .replace(/(?<!\\)\\\([^\\\n]*(?:\\(?!\))[^\\\n]*)*\\\)/g, (match) => stash(match))
    .replace(/(\]\()([^)\n]+)(\))/g, (_m, open: string, dest: string, close: string) => {
      return `${open}${stash(dest)}${close}`
    })
    // Protect HTML tags before bare URLs so src="https://..." is stashed atomically
    .replace(/<\/?[a-zA-Z][^>\n]*>/g, (match) => stash(match))
    // Exclude quotes so bare URL matching never swallows closing attribute quotes
    .replace(/\b(?:https?:\/\/|mailto:)[^\s<>()"']+/gi, (match) => stash(match))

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
    for (let pass = 0; pass < 4 && text.includes(PLACEHOLDER_START); pass += 1) {
      text = text.replace(restoreRegex, (_m, idxStr: string) => {
        return protectedSpans[Number(idxStr)] ?? ''
      })
    }
  }

  return text
}

const LATEX_PLACEHOLDER_START = '\uE020'
const LATEX_PLACEHOLDER_END = '\uE021'

/**
 * Normalizes LaTeX math delimiters `\(...\)` -> `$...$` and `\[...\]` -> `$$...$$`
 * outside fenced code blocks and inline code spans so remark-math + KaTeX render
 * them cleanly in both newly imported and previously imported entries.
 */
export function normalizeLatexDelimiters(
  input: string,
  options: { inline?: boolean } = {},
): string {
  if (!input || (!input.includes('\\(') && !input.includes('\\['))) {
    return input
  }

  const protectedSpans: string[] = []
  const stash = (segment: string): string => {
    const idx = protectedSpans.length
    protectedSpans.push(segment)
    return `${LATEX_PLACEHOLDER_START}${idx}${LATEX_PLACEHOLDER_END}`
  }

  let text = input
    .replace(/\r\n/g, '\n')
    .replace(/(^|\n)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\2(?=\n|$)/g, (match) => stash(match))
    .replace(/(`+)([\s\S]*?)\1/g, (match) => stash(match))
    .replace(/\$\$[\s\S]*?\$\$/g, (match) => stash(match))

  const isEscapedNonMathBracket = (trimmed: string): boolean =>
    /\]\((?:#|https?:\/\/|\/)/i.test(trimmed) ||
    /^\d+(?:\s*[,–-]\s*\d+)*$/.test(trimmed) ||
    /^[A-Za-z][A-Za-z0-9\s.-]{1,31}$/.test(trimmed)

  text = text.replace(/(?<!\\)\\\\\[([\s\S]*?)(?<!\\)\\\\\]/g, (full, inner: string) => {
    const trimmed = inner.trim()
    if (!trimmed || isEscapedNonMathBracket(trimmed)) return full
    return options.inline ? `$$${trimmed}$$` : `\n\n$$\n${trimmed}\n$$\n\n`
  })
  text = text.replace(/(?<!\\)\\\[([\s\S]*?)(?<!\\)\\\]/g, (full, inner: string) => {
    const trimmed = inner.trim()
    if (!trimmed || isEscapedNonMathBracket(trimmed)) return full
    return options.inline ? `$$${trimmed}$$` : `\n\n$$\n${trimmed}\n$$\n\n`
  })

  text = text.replace(/(?<!\\)\\\\\(([^\n]*?)(?<!\\)\\\\\)/g, (full, inner: string) => {
    const trimmed = inner.trim()
    if (!trimmed) return full
    return `$${trimmed}$`
  })
  text = text.replace(
    /(?<!\\)\\\(([^\\\n]*(?:\\(?!\))[^\\\n]*)*)\\\)/g,
    (full, inner: string) => {
      const trimmed = inner.trim()
      if (!trimmed) return full
      return `$${trimmed}$`
    },
  )

  if (protectedSpans.length > 0) {
    const restoreRegex = new RegExp(
      `${LATEX_PLACEHOLDER_START}(\\d+)${LATEX_PLACEHOLDER_END}`,
      'g',
    )
    for (let pass = 0; pass < 4 && text.includes(LATEX_PLACEHOLDER_START); pass += 1) {
      text = text.replace(restoreRegex, (_m, idxStr: string) => {
        return protectedSpans[Number(idxStr)] ?? ''
      })
    }
  }

  return text
}

const DOLLAR_PLACEHOLDER_START = '\uE022'
const DOLLAR_PLACEHOLDER_END = '\uE023'

function isEscapedAt(source: string, index: number): boolean {
  let backslashes = 0
  for (let i = index - 1; i >= 0 && source[i] === '\\'; i -= 1) {
    backslashes += 1
  }
  return backslashes % 2 === 1
}

function isValidInlineMathSpan(inner: string, afterClose: string): boolean {
  if (!inner) return false
  // Pandoc tex_math_dollars boundary rules: no inner edge whitespace, and closing `$`
  // must not be immediately followed by a digit (e.g. `$29.915B ... $1,619B`, `$10-$20`).
  if (/^\s/.test(inner) || /\s$/.test(inner)) return false
  if (/^\d/.test(afterClose)) return false
  // Markdown bold / link syntax never appears inside LaTeX math
  if (/\*\*|\]\(/.test(inner)) return false

  const hasLatexCommand = /\\[a-zA-Z]+/.test(inner)
  if (!hasLatexCommand) {
    // Fullwidth CJK punctuation outside `\text{...}` indicates prose, not math
    if (/[（），。、：；]/.test(inner)) return false
    // Currency amount followed by English prose words (e.g. `500 and ...`, `29.915B from ...`)
    if (/^\d[\d,]*(?:\.\d+)?(?:[kKmMbBtT])?\s+[A-Za-z]{2,}/.test(inner)) return false
    // Currency amount followed by an unclosed opening parenthesis (e.g. `Costs $500 ($x$ total)`)
    if (/^\d/.test(inner) && inner.includes('(')) {
      let balance = 0
      for (const ch of inner) {
        if (ch === '(') balance += 1
        else if (ch === ')') balance -= 1
      }
      if (balance > 0) return false
    }
  }

  return true
}

/**
 * Escapes non-math single `$` characters (such as currency amounts like `$29.915B`
 * or `$10-$20`) to `\$` outside fenced code blocks, inline code spans, and `$$...$$`
 * display math so `remark-math` + KaTeX do not misparse currency prose as inline LaTeX.
 */
export function escapeNonMathDollars(input: string): string {
  if (!input || !input.includes('$')) return input

  const protectedSpans: string[] = []
  const stash = (segment: string): string => {
    const idx = protectedSpans.length
    protectedSpans.push(segment)
    return `${DOLLAR_PLACEHOLDER_START}${idx}${DOLLAR_PLACEHOLDER_END}`
  }

  let text = input
    .replace(/\r\n/g, '\n')
    .replace(/(^|\n)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\2(?=\n|$)/g, (match) => stash(match))
    .replace(/(`+)([\s\S]*?)\1/g, (match) => stash(match))
    .replace(/\$\$[\s\S]*?\$\$/g, (match) => stash(match))

  text = text
    .split('\n')
    .map((line) => {
      if (!line.includes('$')) return line

      const positions: number[] = []
      for (let i = 0; i < line.length; i += 1) {
        if (line[i] !== '$') continue
        if (isEscapedAt(line, i)) continue
        if (line[i - 1] === '$' || line[i + 1] === '$') continue
        positions.push(i)
      }
      if (positions.length < 2) return line

      const escapeIndices = new Set<number>()
      let idx = 0
      while (idx < positions.length - 1) {
        const openPos = positions[idx]!
        const closePos = positions[idx + 1]!
        const inner = line.slice(openPos + 1, closePos)
        const afterClose = line[closePos + 1] ?? ''
        if (isValidInlineMathSpan(inner, afterClose)) {
          idx += 2
        } else {
          escapeIndices.add(openPos)
          idx += 1
        }
      }

      if (escapeIndices.size === 0) return line
      let out = ''
      let cursor = 0
      for (const pos of escapeIndices) {
        out += `${line.slice(cursor, pos)}\\$`
        cursor = pos + 1
      }
      return out + line.slice(cursor)
    })
    .join('\n')

  if (protectedSpans.length > 0) {
    const restoreRegex = new RegExp(
      `${DOLLAR_PLACEHOLDER_START}(\\d+)${DOLLAR_PLACEHOLDER_END}`,
      'g',
    )
    for (let pass = 0; pass < 4 && text.includes(DOLLAR_PLACEHOLDER_START); pass += 1) {
      text = text.replace(restoreRegex, (_m, idxStr: string) => {
        return protectedSpans[Number(idxStr)] ?? ''
      })
    }
  }

  return text
}

export const INLINE_MARKDOWN_TOKEN_RE =
  /(`+)([^`]+?)\1|\[\^([^\s\]]+)\]|\[((?:\\[\[\]]|[^\[\]])+)\]\(([^)\s]+(?:\s+"[^"]*")?)\)|(https?:\/\/[^\s<>()[\]{}"'，。；：、！？）】》]+)|\*\*\*([^*\n]+?)\*\*\*|\*\*((?:[^*\n]|(?<!\*)\*(?!\*))+?)\*\*|\*([^*\n]+?)\*|~~([^~\n]+?)~~|\\([\\`*_{}[\]()#+\-.!~$])/g

/**
 * Strips inline Markdown syntax (code ticks, emphasis, links) for plain-text
 * surfaces like Table of Contents labels and `aria-label` attributes.
 */
export function stripInlineMarkdown(input: string): string {
  if (!input) return ''
  let out = normalizeMarkdownEmphasis(input)
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[((?:\\[\[\]]|[^\[\]])+)\]\([^)]+\)/g, '$1')
    .replace(/(`+)([\s\S]*?)\1/g, (_m, _ticks, code: string) => code.trim())
  // Strip nested emphasis iteratively (e.g. `**a diagram is *a functor*.**`)
  for (let i = 0; i < 3; i += 1) {
    const next = out.replace(/(\*{1,3}|~~)(.+?)\1/g, '$2')
    if (next === out) break
    out = next
  }
  return out.replace(/\\([\\`*_{}[\]()#+\-.!$])/g, '$1').trim()
}

export interface ParsedStandaloneFigure {
  alt: string
  src: string
  darkSrc?: string
  caption?: string
}

const IMAGE_DEST_PATTERN = `(?:<([^>\\n]+)>|([^)\\s]+))(?:\\s+(?:"[^"]*"|'[^']*'))?`

const STANDALONE_FIGURE_RE = new RegExp(
  `^(?:\\[\\s*)?!\\[([^\\]]*)\\]\\(${IMAGE_DEST_PATTERN}\\)(?:\\s*\\]\\([^)\\n]+\\))?(?:\\s*\\n+\\s*(?:\\*\\*([^*\\n]+)\\*\\*|__([^_\\n]+)__|\\*([^*\\n]+)\\*|_([^_\\n]+)_))?$`,
)

const STANDALONE_FIGURE_PAIR_RE = new RegExp(
  `^(?:\\[\\s*)?!\\[([^\\]]*)\\]\\(${IMAGE_DEST_PATTERN}\\)(?:\\s*\\]\\([^)\\n]+\\))?\\s+(?:\\[\\s*)?!\\[([^\\]]*)\\]\\(${IMAGE_DEST_PATTERN}\\)(?:\\s*\\]\\([^)\\n]+\\))?(?:\\s*\\n+\\s*(?:\\*\\*([^*\\n]+)\\*\\*|__([^_\\n]+)__|\\*([^*\\n]+)\\*|_([^_\\n]+)_))?$`,
)

const URL_LIGHT_THEME_HINT_RE =
  /(?:[-_.]light(?:\.[a-z0-9]+|[?#]|$)|[?&]theme=light\b|#lib-theme=light\b)/i
const URL_DARK_THEME_HINT_RE =
  /(?:[-_.]dark(?:\.[a-z0-9]+|[?#]|$)|[?&]theme=dark\b|#lib-theme=dark\b)/i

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

function extractImageStemWithoutHash(url: string): string | null {
  try {
    const pathname = new URL(url, 'https://placeholder.local').pathname
    const base = decodeURIComponent(pathname.split('/').filter(Boolean).pop() ?? '')
    if (!base) return null
    const noExt = base.replace(/\.[^.]+$/, '')
    // Strip trailing 16-hex R2 mirror content hash if present
    return noExt.replace(/-[0-9a-f]{16}$/i, '').toLowerCase() || null
  } catch {
    return null
  }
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
  if (match) {
    const [, alt = '', angleSrc, plainSrc, boldStar, boldUnder, emStar, emUnder] = match
    const src = normalizeMarkdownImageSrc(angleSrc ?? plainSrc ?? '')
    if (!src) return null
    const caption = (boldStar ?? boldUnder ?? emStar ?? emUnder)?.trim()
    return { alt: alt.trim(), src, caption: caption || undefined }
  }

  // Theme-paired light + dark images (e.g. Hugging Face Blog charts with stripped dark:hidden classes)
  const pairMatch = trimmed.match(STANDALONE_FIGURE_PAIR_RE)
  if (!pairMatch) return null
  const [
    ,
    alt1 = '',
    angleSrc1,
    plainSrc1,
    alt2 = '',
    angleSrc2,
    plainSrc2,
    boldStar,
    boldUnder,
    emStar,
    emUnder,
  ] = pairMatch
  const src1 = normalizeMarkdownImageSrc(angleSrc1 ?? plainSrc1 ?? '')
  const src2 = normalizeMarkdownImageSrc(angleSrc2 ?? plainSrc2 ?? '')
  if (!src1 || !src2 || src1 === src2) return null

  const cleanAlt1 = alt1.trim()
  const cleanAlt2 = alt2.trim()
  const is1Light = URL_LIGHT_THEME_HINT_RE.test(src1)
  const is1Dark = URL_DARK_THEME_HINT_RE.test(src1)
  const is2Light = URL_LIGHT_THEME_HINT_RE.test(src2)
  const is2Dark = URL_DARK_THEME_HINT_RE.test(src2)

  const hasExplicitThemePair = (is1Light && is2Dark) || (is1Dark && is2Light)
  const stem1 = extractImageStemWithoutHash(src1)
  const stem2 = extractImageStemWithoutHash(src2)
  // Only infer a light/dark pair from identical alt text when filenames also share the same stem
  // (avoids merging distinct side-by-side diagrams that reuse the article title as alt, e.g. WordPress)
  const hasMatchingAltPair =
    cleanAlt1.length > 0 && cleanAlt1 === cleanAlt2 && Boolean(stem1 && stem1 === stem2)
  if (!hasExplicitThemePair && !hasMatchingAltPair) return null

  const swapOrder = is1Dark && !is2Dark
  const caption = (boldStar ?? boldUnder ?? emStar ?? emUnder)?.trim()
  return {
    alt: (swapOrder ? cleanAlt2 : cleanAlt1) || cleanAlt1 || cleanAlt2,
    src: swapOrder ? src2 : src1,
    darkSrc: swapOrder ? src1 : src2,
    caption: caption || undefined,
  }
}

export interface ResolvedStandaloneFigureBlock {
  src: string
  darkSrc?: string
  alt: string
  enAlt?: string
  zhCaption?: string
  enCaption?: string
}

/**
 * Resolves a bilingual (or untranslated English-only) `biParagraph` block into a
 * standalone figure descriptor so both translated and untranslated captioned figures
 * render via `BilingualFigureView` with full figure pinning support.
 */
export function resolveStandaloneFigureBlock(
  zh?: string | null,
  en?: string | null,
): ResolvedStandaloneFigureBlock | null {
  const hasZh = Boolean(zh && zh.trim())
  const hasEn = Boolean(en && en.trim())
  const zhFig = hasZh ? parseStandaloneFigureMarkdown(zh) : null
  const enFig = hasEn ? parseStandaloneFigureMarkdown(en) : null

  if (
    zhFig &&
    (!hasEn ||
      (enFig &&
        enFig.src === zhFig.src &&
        enFig.darkSrc === zhFig.darkSrc))
  ) {
    return {
      src: zhFig.src,
      darkSrc: zhFig.darkSrc ?? enFig?.darkSrc,
      alt: zhFig.alt,
      enAlt: enFig?.alt,
      zhCaption: zhFig.caption,
      enCaption: enFig?.caption,
    }
  }

  if (!hasZh && enFig) {
    return {
      src: enFig.src,
      darkSrc: enFig.darkSrc,
      alt: enFig.alt,
      enAlt: enFig.alt,
      zhCaption: enFig.caption,
      enCaption: undefined,
    }
  }

  return null
}

/**
 * Computes responsive width classes for `<FigureBlockView>` so viewBox-only SVGs
 * without explicit width/height attributes do not collapse to 0px inside a `w-fit` wrapper.
 */
export function getFigureSizingClasses(params: {
  isSvg: boolean
  hasDimensions: boolean
  isLoading: boolean
}): { wrapperWidthClass: string; imageWidthClass: string } {
  const { isSvg, hasDimensions, isLoading } = params
  if (!hasDimensions && isLoading) {
    return {
      wrapperWidthClass: 'min-h-[200px] w-full sm:min-h-[260px]',
      imageWidthClass: isSvg ? 'w-full' : 'w-auto',
    }
  }
  if (isSvg && !hasDimensions) {
    return {
      wrapperWidthClass: 'w-full',
      imageWidthClass: 'w-full',
    }
  }
  return {
    wrapperWidthClass: 'w-fit max-w-full',
    imageWidthClass: 'w-auto',
  }
}

/**
 * Computes dark-mode & lightbox backdrop classes for figures so transparent
 * diagrams (both SVGs and transparent-background PNG/WebP charts) stay legible
 * on dark surfaces without adding padding or borders around opaque images or
 * overriding dedicated dark-mode image variants (`darkSrc`).
 */
export function getFigureBackdropClasses(params: {
  isSvg: boolean
  isDarkVariant?: boolean
  isLoading?: boolean
  svgPaddingClass?: string
}): { wrapperClass: string; imageClass: string; lightboxImageClass: string } {
  const {
    isSvg,
    isDarkVariant = false,
    isLoading = false,
    svgPaddingClass = 'dark:p-3',
  } = params

  const lightboxImageClass = isSvg
    ? 'bg-[#f4f1ea] p-4'
    : !isDarkVariant
      ? 'bg-[#f4f1ea]'
      : ''

  if (isLoading || isDarkVariant) {
    return {
      wrapperClass: '',
      imageClass: '',
      lightboxImageClass,
    }
  }

  if (isSvg) {
    return {
      wrapperClass: `dark:bg-[#f4f1ea] ${svgPaddingClass}`,
      imageClass: '',
      lightboxImageClass,
    }
  }

  return {
    wrapperClass: '',
    imageClass: 'dark:bg-[#f4f1ea]',
    lightboxImageClass,
  }
}

/**
 * Computes classes for inline Markdown `<img>` elements (e.g. inside paragraphs
 * or anchors). Linked images navigate on click instead of opening the lightbox,
 * so they should advertise `cursor-pointer` rather than `cursor-zoom-in`.
 */
export function getInlineImageClasses(params: {
  isSvg: boolean
  isInsideLink: boolean
}): string {
  const classes = [
    'my-4 max-h-[540px] max-w-full rounded-lg border border-border/60 object-contain dark:bg-[#f4f1ea]',
    params.isInsideLink ? 'cursor-pointer' : 'cursor-zoom-in',
  ]
  if (params.isSvg) {
    classes.push('dark:p-2')
  }
  return classes.join(' ')
}

export interface FigureDisplayProfile {
  variant: 'default' | 'banner' | 'compact-portrait' | 'compact-square' | 'tall-diagram'
  wrapperExtraClass: string
  imageMaxHeightClass: string
  borderless: boolean
}

/**
 * Classifies non-SVG images by natural dimensions & aspect ratio so editorial
 * banners, small portrait/near-square spot illustrations, and tall vertical
 * flowcharts/diagrams each render at legible, balanced proportions.
 */
export function getFigureDisplayProfile(params: {
  naturalWidth?: number | null
  naturalHeight?: number | null
  isSvg: boolean
  hasCaption: boolean
}): FigureDisplayProfile {
  const { naturalWidth, naturalHeight, isSvg, hasCaption } = params
  const defaultProfile: FigureDisplayProfile = {
    variant: 'default',
    wrapperExtraClass: '',
    imageMaxHeightClass: 'max-h-[540px]',
    borderless: false,
  }
  if (
    isSvg ||
    !naturalWidth ||
    !naturalHeight ||
    naturalWidth <= 0 ||
    naturalHeight <= 0
  ) {
    return defaultProfile
  }

  const ratio = naturalWidth / naturalHeight

  // Tall vertical flowchart / architecture diagram (e.g. 543x1206 or 1086x2412)
  // Needs width-bounded rendering without a tight height cap so diagram labels stay legible inline
  if (ratio < 0.65 && naturalHeight > 900) {
    return {
      variant: 'tall-diagram',
      wrapperExtraClass: 'max-w-[540px]',
      imageMaxHeightClass: 'max-h-none',
      borderless: false,
    }
  }

  if (hasCaption) {
    return defaultProfile
  }

  // Ultra-wide uncaptioned decorative banner (e.g. 1720x223 column header strip)
  if (ratio >= 5) {
    return {
      variant: 'banner',
      wrapperExtraClass: 'max-w-[560px]',
      imageMaxHeightClass: 'max-h-[160px]',
      borderless: true,
    }
  }

  // Small uncaptioned portrait spot illustration (e.g. 414x686 sidebar spot illustration)
  if (ratio < 0.85 && naturalWidth <= 600 && naturalHeight <= 900) {
    return {
      variant: 'compact-portrait',
      wrapperExtraClass: '',
      imageMaxHeightClass: 'max-h-[300px] sm:max-h-[340px]',
      borderless: false,
    }
  }

  // Uncaptioned modest-resolution near-square image (e.g. 900x745 or 880x811 spot illustration)
  if (ratio >= 0.85 && ratio <= 1.35 && naturalWidth <= 1000) {
    return {
      variant: 'compact-square',
      wrapperExtraClass: '',
      imageMaxHeightClass: 'max-h-[320px] sm:max-h-[360px]',
      borderless: false,
    }
  }

  return defaultProfile
}

const LIB_FIGURE_WIDTH_HINT_RE = /[#&]lib-w=(\d{1,3})(?:&|$)/i

/**
 * Extracts an optional relative max-width percentage hint (`#lib-w=NN`, 20–85)
 * attached by the importer for intentionally narrow figures (e.g. Webflow `max-width: 30%`).
 */
export function parseFigureWidthPercentHint(src?: string | null): number | null {
  if (!src) return null
  const match = src.trim().match(LIB_FIGURE_WIDTH_HINT_RE)
  if (!match?.[1]) return null
  const pct = Number.parseInt(match[1], 10)
  return pct >= 20 && pct <= 85 ? pct : null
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

/**
 * Normalizes secondary bilingual Markdown relative to `primary`: removes
 * duplicate images and `<audio>` players already rendered in `primary`, and
 * returns `''` when the remaining secondary content is empty or identical to
 * `primary` (e.g. untranslated proper nouns, formulas, or standalone media).
 */
export function resolveDistinctSecondaryMarkdown(
  secondary: string,
  primary: string,
): string {
  const trimmedSecondary = secondary.trim()
  const trimmedPrimary = primary.trim()
  if (!trimmedSecondary) return ''
  if (trimmedPrimary && trimmedSecondary === trimmedPrimary) return ''

  const deduped = stripDuplicateAudioFromMarkdown(
    stripDuplicateImagesFromMarkdown(secondary, primary),
    primary,
  )
  const trimmedDeduped = deduped.trim()
  if (!trimmedDeduped || (trimmedPrimary && trimmedDeduped === trimmedPrimary)) {
    return ''
  }
  return deduped
}

export const DEFAULT_EMBED_FRAME_HEIGHT = 600
export const MIN_EMBED_FRAME_HEIGHT = 120
export const MAX_EMBED_FRAME_HEIGHT = 2400
const EXPLICIT_EMBED_HEIGHT_BUFFER_PX = 64

/**
 * Resolves the initial display height for an embedded `<iframe>`.
 * Author-provided heights are typically tuned for wider blog layouts (840–960px),
 * so adding a modest buffer prevents narrow vertical scrollbars caused by 1–2
 * wrapped caption lines inside Lib's 760px reading column.
 */
export function resolveInitialEmbedHeight(height?: number): number {
  if (!height || !Number.isFinite(height)) return DEFAULT_EMBED_FRAME_HEIGHT
  return Math.min(
    MAX_EMBED_FRAME_HEIGHT,
    Math.max(MIN_EMBED_FRAME_HEIGHT, Math.round(height) + EXPLICIT_EMBED_HEIGHT_BUFFER_PX),
  )
}

export interface ParsedStandaloneIframe {
  src: string
  hostname?: string
  title?: string
  height?: number
  themeHint?: 'light' | 'dark'
  isAllowedHost: boolean
  isCorruptedSrc: boolean
}

function detectElementThemeHint(attrs: string, url?: string): 'light' | 'dark' | undefined {
  const className = readHtmlAttr(attrs, 'class') ?? ''
  if (/\bhidden\b/.test(className) && /\bdark:(?:block|inline|inline-block|flex|grid)\b/.test(className)) {
    return 'dark'
  }
  if (/\bdark:hidden\b/.test(className)) {
    return 'light'
  }
  if (url) {
    try {
      const parsed = new URL(url)
      const themeParam = parsed.searchParams.get('theme')?.toLowerCase()
      if (themeParam === 'light' || themeParam === 'dark') return themeParam
    } catch {
      // ignore invalid URL
    }
    if (URL_DARK_THEME_HINT_RE.test(url)) return 'dark'
    if (URL_LIGHT_THEME_HINT_RE.test(url)) return 'light'
  }
  return undefined
}

export function getIframePairingKey(src: string): string | null {
  try {
    const parsed = new URL(src)
    parsed.searchParams.delete('theme')
    parsed.searchParams.sort()
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/'
    const query = parsed.searchParams.toString()
    return `${parsed.origin}${pathname}${query ? `?${query}` : ''}`
  } catch {
    return null
  }
}

const STANDALONE_IFRAME_RE = /^<iframe\b([^>]*?)(?:\/>|>\s*<\/iframe>)$/i

const ALLOWED_EMBED_HOST_SUFFIXES = [
  'hf.space',
  'huggingface.co',
  'codepen.io',
  'codesandbox.io',
  'stackblitz.com',
  'jsfiddle.net',
  'observablehq.com',
  'desmos.com',
  'geogebra.org',
  'distill.pub',
  'wandb.ai',
  'youtube.com',
  'youtube-nocookie.com',
  'player.vimeo.com',
  'player.bilibili.com',
] as const

export function isAllowedEmbedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/\.$/, '')
  return ALLOWED_EMBED_HOST_SUFFIXES.some(
    (suffix) => lower === suffix || lower.endsWith(`.${suffix}`),
  )
}

function readHtmlAttr(attrs: string, name: string): string | undefined {
  const quoted = attrs.match(
    new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'),
  )
  if (quoted) return (quoted[1] ?? quoted[2] ?? '').trim()
  const unquoted = attrs.match(new RegExp(`\\b${name}\\s*=\\s*([^\\s"'>]+)`, 'i'))
  return unquoted?.[1]?.trim()
}

function parsePixelHeight(raw?: string): number | undefined {
  if (!raw) return undefined
  const match = raw.trim().match(/^(\d+(?:\.\d+)?)(?:px)?$/i)
  if (!match) return undefined
  const value = Number.parseFloat(match[1]!)
  return Number.isFinite(value) && value > 0 ? Math.round(value) : undefined
}

function parseStylePixelHeight(style?: string): number | undefined {
  if (!style) return undefined
  const match = style.match(/(?:^|;)\s*(?:min-)?height\s*:\s*(\d+(?:\.\d+)?)\s*px\b/i)
  if (!match) return undefined
  const value = Number.parseFloat(match[1]!)
  return Number.isFinite(value) && value > 0 ? Math.round(value) : undefined
}

/**
 * Parses a standalone `<iframe ...></iframe>` block (commonly used in Hugging Face
 * Blog posts for interactive charts and visualizations) so the reader can render a
 * safe sandboxed embed frame or a clean fallback link card instead of raw HTML text.
 */
export function parseStandaloneIframeMarkdown(
  raw?: string | null,
): ParsedStandaloneIframe | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed.startsWith('<iframe') && !trimmed.startsWith('<IFRAME')) return null

  const match = trimmed.match(STANDALONE_IFRAME_RE)
  if (!match) return null

  const attrs = match[1] ?? ''
  const title = readHtmlAttr(attrs, 'title') || undefined

  const height =
    parsePixelHeight(readHtmlAttr(attrs, 'height')) ??
    parseStylePixelHeight(readHtmlAttr(attrs, 'style'))

  // Detect corrupted src from legacy placeholder leaks like `src="\uE0000\uE001 width="100%"`
  const rawSrcToken = attrs.match(/\bsrc\s*=\s*(?:"([^"\s]*)|'([^'\s]*)|([^\s>]+))/i)
  const candidateSrc = (
    rawSrcToken?.[1] ??
    rawSrcToken?.[2] ??
    rawSrcToken?.[3] ??
    ''
  ).trim()

  if (!candidateSrc || /[\uE000-\uF8FF]/.test(candidateSrc)) {
    return {
      src: '',
      title,
      height,
      isAllowedHost: false,
      isCorruptedSrc: true,
    }
  }

  try {
    const parsed = new URL(candidateSrc)
    if (parsed.protocol !== 'https:') {
      return {
        src: '',
        title,
        height,
        isAllowedHost: false,
        isCorruptedSrc: true,
      }
    }
    let normalizedSrc = parsed.toString()
    const host = parsed.hostname.toLowerCase()
    if (
      (host === 'desmos.com' || host === 'www.desmos.com') &&
      /^\/(?:calculator|geometry|3d)\/[^/]+/i.test(parsed.pathname) &&
      !parsed.searchParams.has('embed')
    ) {
      normalizedSrc = parsed.search
        ? `${parsed.origin}${parsed.pathname}${parsed.search}&embed${parsed.hash}`
        : `${parsed.origin}${parsed.pathname}?embed${parsed.hash}`
    }
    return {
      src: normalizedSrc,
      hostname: parsed.hostname,
      title,
      height,
      themeHint: detectElementThemeHint(attrs, normalizedSrc),
      isAllowedHost: isAllowedEmbedHost(parsed.hostname),
      isCorruptedSrc: false,
    }
  } catch {
    return {
      src: '',
      title,
      height,
      isAllowedHost: false,
      isCorruptedSrc: true,
    }
  }
}

export interface ParsedStandaloneVideo {
  src: string
  darkSrc?: string
  poster?: string
  darkPoster?: string
  width?: number
  height?: number
  ariaLabel?: string
  caption?: string
  autoPlay: boolean
  loop: boolean
  muted: boolean
  playsInline: boolean
  controls: boolean
  isCorruptedSrc: boolean
}

const STANDALONE_VIDEO_BLOCK_RE =
  /^((?:<video\b[^>]*>(?:[\s\S]*?<\/video>)?\s*)+?)(?:\s*\n+\s*(?:\*\*((?:\\\*|[^*\n])+)\*\*|__((?:\\_|[^_\n])+)__|\*((?:\\\*|[^*\n])+)\*|_((?:\\_|[^_\n])+)_))?$/i
const SINGLE_VIDEO_TAG_RE = /<video\b([^>]*)>([\s\S]*?)<\/video>|<video\b([^>]*?)\/>/gi

function sanitizeHttpsUrl(raw?: string): string | undefined {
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

function hasHtmlBoolAttr(attrs: string, name: string): boolean {
  return new RegExp(`(?:^|\\s)${name}(?:\\s*=|\\s|$)`, 'i').test(attrs)
}

function parsePositivePixelAttr(raw?: string): number | undefined {
  if (!raw) return undefined
  const match = raw.trim().match(/^(\d+(?:\.\d+)?)(?:px)?$/i)
  if (!match) return undefined
  const value = Math.round(Number.parseFloat(match[1]!))
  if (!Number.isFinite(value) || value <= 0 || value > 10000) return undefined
  return value
}

/**
 * Parses one or more standalone `<video ...></video>` tags inside a block.
 * Explicit light/dark theme pairs (`class="block dark:hidden"` + `class="hidden dark:block"`,
 * or matching light/dark URL hints) are merged into a single theme-aware descriptor;
 * unrelated sibling videos are returned as separate descriptors so none are dropped.
 */
export function parseStandaloneVideosMarkdown(
  raw?: string | null,
): ParsedStandaloneVideo[] | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!/^<video\b/i.test(trimmed)) return null
  const blockMatch = trimmed.match(STANDALONE_VIDEO_BLOCK_RE)
  if (!blockMatch) return null
  const videoMarkup = (blockMatch[1] ?? '').trim()
  const caption =
    (blockMatch[2] ?? blockMatch[3] ?? blockMatch[4] ?? blockMatch[5])?.trim() || undefined

  interface VideoCandidate {
    src?: string
    poster?: string
    width?: number
    height?: number
    ariaLabel?: string
    themeHint?: 'light' | 'dark'
    autoPlay: boolean
    loop: boolean
    muted: boolean
    playsInline: boolean
    controls: boolean
  }

  const candidates: VideoCandidate[] = []
  SINGLE_VIDEO_TAG_RE.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = SINGLE_VIDEO_TAG_RE.exec(videoMarkup)) !== null) {
    const attrs = match[1] ?? match[3] ?? ''
    const inner = match[2] ?? ''
    let rawSrc = readHtmlAttr(attrs, 'src')
    if (!rawSrc && inner) {
      const sourceMatch = inner.match(/<source\b([^>]*)>/i)
      if (sourceMatch) rawSrc = readHtmlAttr(sourceMatch[1] ?? '', 'src')
    }
    const src = sanitizeHttpsUrl(rawSrc)
    const poster = sanitizeHttpsUrl(readHtmlAttr(attrs, 'poster'))
    const width = parsePositivePixelAttr(readHtmlAttr(attrs, 'width'))
    const height = parsePositivePixelAttr(readHtmlAttr(attrs, 'height'))
    const ariaLabel =
      readHtmlAttr(attrs, 'aria-label') || readHtmlAttr(attrs, 'title') || undefined
    const themeHint = detectElementThemeHint(attrs, src)
    candidates.push({
      src,
      poster,
      width,
      height,
      ariaLabel,
      themeHint,
      autoPlay: hasHtmlBoolAttr(attrs, 'autoplay'),
      loop: hasHtmlBoolAttr(attrs, 'loop'),
      muted: hasHtmlBoolAttr(attrs, 'muted') || hasHtmlBoolAttr(attrs, 'autoplay'),
      playsInline: hasHtmlBoolAttr(attrs, 'playsinline') || true,
      controls: hasHtmlBoolAttr(attrs, 'controls') || true,
    })
  }

  if (candidates.length === 0) return null

  const validCandidates = candidates.filter((c): c is VideoCandidate & { src: string } =>
    Boolean(c.src),
  )
  if (validCandidates.length === 0) {
    const first = candidates[0]!
    return [
      {
        src: '',
        width: first.width,
        height: first.height,
        ariaLabel: first.ariaLabel,
        ...(caption ? { caption } : {}),
        autoPlay: first.autoPlay,
        loop: first.loop,
        muted: first.muted,
        playsInline: first.playsInline,
        controls: first.controls,
        isCorruptedSrc: true,
      },
    ]
  }

  if (validCandidates.length === 1) {
    const only = validCandidates[0]!
    return [
      {
        src: only.src,
        poster: only.poster,
        width: only.width,
        height: only.height,
        ariaLabel: only.ariaLabel,
        ...(caption ? { caption } : {}),
        autoPlay: only.autoPlay,
        loop: only.loop,
        muted: only.muted,
        playsInline: only.playsInline,
        controls: only.controls,
        isCorruptedSrc: false,
      },
    ]
  }

  if (validCandidates.length === 2) {
    const light = validCandidates.find((c) => c.themeHint === 'light')
    const dark = validCandidates.find((c) => c.themeHint === 'dark' && c !== light)
    if (light && dark) {
      return [
        {
          src: light.src,
          darkSrc: dark.src !== light.src ? dark.src : undefined,
          poster: light.poster,
          darkPoster: dark.poster,
          width: light.width ?? dark.width,
          height: light.height ?? dark.height,
          ariaLabel: light.ariaLabel ?? dark.ariaLabel,
          ...(caption ? { caption } : {}),
          autoPlay: light.autoPlay || dark.autoPlay,
          loop: light.loop || dark.loop,
          muted: light.muted || dark.muted,
          playsInline: light.playsInline,
          controls: light.controls,
          isCorruptedSrc: false,
        },
      ]
    }
  }

  return validCandidates.map((candidate, idx) => ({
    src: candidate.src,
    poster: candidate.poster,
    width: candidate.width,
    height: candidate.height,
    ariaLabel: candidate.ariaLabel,
    ...(caption && idx === validCandidates.length - 1 ? { caption } : {}),
    autoPlay: candidate.autoPlay,
    loop: candidate.loop,
    muted: candidate.muted,
    playsInline: candidate.playsInline,
    controls: candidate.controls,
    isCorruptedSrc: false,
  }))
}

/**
 * Parses a standalone `<video ...></video>` block (or explicit light/dark pair)
 * into a single video descriptor. Returns `null` when multiple distinct videos
 * are present so callers can handle them via `parseStandaloneVideosMarkdown`.
 */
export function parseStandaloneVideoMarkdown(
  raw?: string | null,
): ParsedStandaloneVideo | null {
  const videos = parseStandaloneVideosMarkdown(raw)
  if (!videos || videos.length !== 1) return null
  return videos[0]!
}

const CALLOUT_BOLD_SUMMARY_RE = /^\*\*([^\n]+?)\*\*[ \t]*(?:\n{2,}([\s\S]*))?$/
const FENCED_CODE_START_RE = /(?:^|\n)(?:`{3,}|~{3,})/

/**
 * Splits a `<details>`-originated callout's leading standalone bold line (`**Summary**`)
 * into a header summary and the remaining body Markdown so collapsible callouts don't
 * repeat their title inside the expanded body.
 */
export function extractCollapsibleCalloutParts(markdown?: string | null): {
  summary: string | null
  body: string
} {
  const trimmed = markdown?.trim() ?? ''
  if (!trimmed) return { summary: null, body: '' }

  const match = trimmed.match(CALLOUT_BOLD_SUMMARY_RE)
  if (!match) return { summary: null, body: trimmed }

  const candidateSummary = match[1]?.trim() ?? ''
  // Guard against lines with multiple separate bold segments like `**A** and **B**`
  if (!candidateSummary || candidateSummary.includes('**')) {
    return { summary: null, body: trimmed }
  }

  return {
    summary: candidateSummary,
    body: (match[2] ?? '').trim(),
  }
}

/**
 * Determines whether a callout block should render as a collapsible (default-collapsed)
 * disclosure card. Honors explicit `collapsible` flags, and gracefully detects legacy
 * `<details>` code examples imported before the `collapsible` field existed.
 */
export function isCollapsibleCalloutBlock(block: {
  variant?: string | null
  collapsible?: boolean | null
  zh?: string | null
  en?: string | null
}): boolean {
  if (block.collapsible === true) return true
  if (block.collapsible === false) return false
  if ((block.variant ?? 'note') !== 'note') return false

  const texts = [block.zh, block.en].filter(
    (v): v is string => typeof v === 'string' && v.trim().length > 0,
  )
  return texts.some((text) => {
    const { summary, body } = extractCollapsibleCalloutParts(text)
    return Boolean(summary && body && FENCED_CODE_START_RE.test(body))
  })
}

export interface ExtractedCalloutCodeBlock {
  language: string
  code: string
  caption?: string
}

const GENERIC_CODE_CALLOUT_LABEL_RE =
  /^(?:(?:show|view|see|expand|toggle|click\s+to\s+(?:show|view|expand))\s+)?(?:the\s+)?(?:full\s+|complete\s+|source\s+)?(?:code(?:\s+(?:snippet|example|block|listing))?|代码|源码|源代码|查看代码|展开代码|完整代码)\s*[:：…]?$/i

function parseSingleCodeBlockMarkdown(
  raw?: string | null,
): { language: string; code: string; label?: string } | null {
  if (!raw) return null
  const lines = raw.replace(/\r\n/g, '\n').trim().split('\n')
  if (lines.length === 0) return null

  let idx = 0
  let label: string | undefined

  const firstLine = lines[idx]!.trim()
  if (!/^(`{3,}|~{3,})/.test(firstLine)) {
    const boldMatch = firstLine.match(/^\*\*([^*\n]+)\*\*$/)
    const headingMatch = firstLine.match(/^#{1,6}\s+([^\n]+)$/)
    const matchedLabel = (boldMatch?.[1] ?? headingMatch?.[1])?.trim()
    if (!matchedLabel) return null
    label = matchedLabel
    idx += 1
    while (idx < lines.length && !lines[idx]!.trim()) {
      idx += 1
    }
    if (idx >= lines.length) return null
  }

  const fenceMatch = lines[idx]!.trim().match(/^(`{3,}|~{3,})([^\n]*)$/)
  if (!fenceMatch) return null
  const fenceChar = fenceMatch[1]![0]!
  const fenceLen = fenceMatch[1]!.length
  const info = fenceMatch[2]!.trim()
  const language = info.split(/\s+/)[0] || 'text'
  const closeRe = new RegExp(`^${fenceChar}{${fenceLen},}\\s*$`)

  idx += 1
  const codeLines: string[] = []
  let closed = false
  while (idx < lines.length) {
    if (closeRe.test(lines[idx]!.trim())) {
      closed = true
      idx += 1
      break
    }
    codeLines.push(lines[idx]!)
    idx += 1
  }
  if (!closed) return null

  while (idx < lines.length) {
    if (lines[idx]!.trim()) return null
    idx += 1
  }

  return {
    language,
    code: codeLines.join('\n'),
    ...(label ? { label } : {}),
  }
}

/**
 * Detects legacy `note` callouts produced from `<details><summary>Code</summary>`
 * wrappers whose entire body is a single fenced code block (with an optional bold/heading label),
 * so the reader can render them directly as standalone code blocks instead of double-boxed callouts.
 */
export function extractStandaloneCodeFromCallout(
  variant: string | undefined | null,
  zh?: string | null,
  en?: string | null,
  preferEnglish = false,
): ExtractedCalloutCodeBlock | null {
  if ((variant || 'note') !== 'note') return null
  const hasZh = Boolean(zh?.trim())
  const hasEn = Boolean(en?.trim())
  if (!hasZh && !hasEn) return null

  const parsedZh = hasZh ? parseSingleCodeBlockMarkdown(zh) : null
  const parsedEn = hasEn ? parseSingleCodeBlockMarkdown(en) : null

  if ((hasZh && !parsedZh) || (hasEn && !parsedEn)) return null

  const primary = preferEnglish ? (parsedEn ?? parsedZh) : (parsedZh ?? parsedEn)
  if (!primary) return null

  const rawLabel = primary.label?.trim()
  const caption =
    rawLabel && !GENERIC_CODE_CALLOUT_LABEL_RE.test(rawLabel) ? rawLabel : undefined

  return {
    language: primary.language,
    code: primary.code,
    caption,
  }
}
