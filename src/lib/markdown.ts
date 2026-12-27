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
    /\]\((?:#|https?:\/\/|\/)/i.test(trimmed) || /^\d+(?:\s*[,–-]\s*\d+)*$/.test(trimmed)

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

export interface ParsedStandaloneIframe {
  src: string
  hostname?: string
  title?: string
  height?: number
  isAllowedHost: boolean
  isCorruptedSrc: boolean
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
    return {
      src: parsed.toString(),
      hostname: parsed.hostname,
      title,
      height,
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
