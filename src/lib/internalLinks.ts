import type { ContentBlock, LibEntry } from '@/types/cms'

const MARKDOWN_LINK_REGEX = /(?<!!)\[([^\]]+)\]\(([^)\s]+)((?:\s+"[^"]*")?)\)/g

const ORIGINAL_SOURCE_LINK_LABEL_REGEX =
  /^(?:查看原文|前往原文(?:查看)?|前往原站体验|原文(?:链接|地址|演示)?|view\s+in\s+original(?:\s+article)?|try\s+on\s+original\s+page|view\s+original|original\s+(?:article|post|source|demo))$/i

const INTERACTIVE_DEMO_CALLOUT_REGEX = /(?:interactive\s+demo|交互(?:式)?演示)/i

function normalizePathSegments(rawPath: string): string {
  let decoded = rawPath
  try {
    decoded = decodeURIComponent(rawPath)
  } catch {
    // keep raw path if malformed percent-encoding
  }

  return decoded
    .replace(/\/+$/, '')
    .replace(/\.(?:html?|mdx?|markdown)$/i, '')
    .replace(/\/index$/i, '')
    .toLowerCase()
}

function toKebabSegment(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const TS_HANDBOOK_V2_FILENAME_ALIASES: Record<string, string> = {
  basics: 'basic-types',
  'object-types': 'objects',
  'creating-types-from-types': 'types-from-types',
  'keyof-type-operator': 'keyof-types',
  'typeof-type-operator': 'typeof-types',
}

function extractGitHubSource(
  host: string,
  pathname: string,
): { owner: string; repo: string; filePath: string } | null {
  if (host === 'github.com') {
    const match = pathname.match(/^\/([^/]+)\/([^/]+)\/(?:blob|raw)\/([^/]+)\/(.+)$/i)
    if (!match) return null
    return {
      owner: match[1]!.toLowerCase(),
      repo: match[2]!.toLowerCase(),
      filePath: normalizePathSegments('/' + match[4]!).replace(/^\/+/, ''),
    }
  }

  if (host === 'raw.githubusercontent.com') {
    const match = pathname.match(/^\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/i)
    if (!match) return null
    return {
      owner: match[1]!.toLowerCase(),
      repo: match[2]!.toLowerCase(),
      filePath: normalizePathSegments('/' + match[4]!).replace(/^\/+/, ''),
    }
  }

  return null
}

/**
 * Generates normalized lookup keys for a source URL so equivalent forms
 * (http/https, www/non-www, trailing slash, `.html`/`.md`, GitHub blob/raw)
 * resolve to the same internal entry.
 */
function buildSourceLinkKeys(rawUrl: string, entrySlug?: string | null): string[] {
  const trimmed = rawUrl.trim()
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return []

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return []
  }

  const keys = new Set<string>()
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '')
  const normPath = normalizePathSegments(parsed.pathname)

  keys.add(`${host}${normPath}`)

  // GitHub blob / raw URL normalization -> github:<owner>/<repo>/<path>
  const githubSource = extractGitHubSource(host, parsed.pathname)
  if (githubSource) {
    const { owner, repo, filePath } = githubSource
    keys.add(`github:${owner}/${repo}/${filePath}`)

    // TypeScript Handbook repo -> typescriptlang.org/docs/handbook/2/<slug>
    if (owner === 'microsoft' && repo === 'typescript-website') {
      const handbookMatch = filePath.match(
        /^packages\/documentation\/copy\/en\/handbook-v2\/(?:.*\/)?([^/]+)$/,
      )
      if (handbookMatch?.[1]) {
        const fileSlug = toKebabSegment(handbookMatch[1])
        if (fileSlug) {
          keys.add(`typescriptlang.org/docs/handbook/2/${fileSlug}`)
          const aliasSlug = TS_HANDBOOK_V2_FILENAME_ALIASES[fileSlug]
          if (aliasSlug) {
            keys.add(`typescriptlang.org/docs/handbook/2/${aliasSlug}`)
          }
        }
        const normalizedEntrySlug = entrySlug ? toKebabSegment(entrySlug) : ''
        if (normalizedEntrySlug) {
          keys.add(`typescriptlang.org/docs/handbook/2/${normalizedEntrySlug}`)
        }
      }
    }
  }

  return Array.from(keys)
}

export function getEntryInternalPath(entry: Pick<LibEntry, 'slug' | 'entryType' | 'series'>): string | null {
  const slug = entry.slug?.trim()
  if (!slug) return null

  if (entry.entryType === 'tutorial') {
    const seriesSlug =
      entry.series && typeof entry.series === 'object' && 'slug' in entry.series
        ? entry.series.slug?.trim()
        : null
    if (seriesSlug) {
      return `/series/${seriesSlug}/${slug}`
    }
  }

  return `/articles/${slug}`
}

export function buildSourceLinkMap(
  entries: Array<Pick<LibEntry, 'slug' | 'entryType' | 'series' | 'sourceMeta'>>,
): Map<string, string> {
  const map = new Map<string, string>()

  for (const entry of entries) {
    const internalPath = getEntryInternalPath(entry)
    if (!internalPath) continue

    const urls = [entry.sourceMeta?.canonicalUrl?.trim(), entry.sourceMeta?.sourceUrl?.trim()].filter(
      (url): url is string => Boolean(url),
    )

    for (const rawUrl of urls) {
      for (const key of buildSourceLinkKeys(rawUrl, entry.slug)) {
        if (!map.has(key)) {
          map.set(key, internalPath)
        }
      }
    }
  }

  return map
}

export function resolveInternalHref(
  href: string,
  linkMap: Map<string, string>,
): string | null {
  const trimmed = href.trim()
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return null

  let hash = ''
  try {
    const parsed = new URL(trimmed)
    hash = parsed.hash || ''
  } catch {
    return null
  }

  for (const key of buildSourceLinkKeys(trimmed)) {
    const target = linkMap.get(key)
    if (target) {
      return `${target}${hash}`
    }
  }

  return null
}

/**
 * Rewrites external Markdown links `[text](https://...)` to internal `/series/...`
 * or `/articles/...` paths when a matching published entry exists in `linkMap`.
 * Fenced code blocks, inline code spans, and images (`![alt](...)`) are left untouched.
 */
function rewriteMarkdownInternalLinks(
  text: string,
  linkMap: Map<string, string>,
): string {
  if (!text || linkMap.size === 0 || !text.includes('](http')) {
    return text
  }

  const stashed: string[] = []
  const stash = (segment: string) => {
    const idx = stashed.length
    stashed.push(segment)
    return `\uE030${idx}\uE031`
  }

  const protectedText = text
    .replace(/(^|\n)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\2(?=\n|$)/g, (m) => stash(m))
    .replace(/(`+)([\s\S]*?)\1/g, (m) => stash(m))

  let changed = false
  const rewritten = protectedText.replace(
    MARKDOWN_LINK_REGEX,
    (full, label: string, href: string, titlePart: string) => {
      if (ORIGINAL_SOURCE_LINK_LABEL_REGEX.test(label.trim())) {
        return full
      }
      const internalHref = resolveInternalHref(href, linkMap)
      if (!internalHref) return full
      changed = true
      return `[${label}](${internalHref}${titlePart})`
    },
  )

  if (!changed) return text

  return rewritten.replace(/\uE030(\d+)\uE031/g, (_m, idxStr: string) => stashed[Number(idxStr)] ?? '')
}

export function blocksHaveExternalMarkdownLinks(blocks: ContentBlock[]): boolean {
  return blocks.some((block) => {
    if (
      block.blockType !== 'biParagraph' &&
      block.blockType !== 'callout' &&
      block.blockType !== 'biHeading'
    ) {
      return false
    }
    return (
      (typeof block.zh === 'string' && block.zh.includes('](http')) ||
      (typeof block.en === 'string' && block.en.includes('](http'))
    )
  })
}

export function rewriteBlocksInternalLinks(
  blocks: ContentBlock[],
  linkMap: Map<string, string>,
): ContentBlock[] {
  if (linkMap.size === 0 || blocks.length === 0) return blocks

  return blocks.map((block) => {
    if (
      block.blockType !== 'biParagraph' &&
      block.blockType !== 'callout' &&
      block.blockType !== 'biHeading'
    ) {
      return block
    }

    if (
      block.blockType === 'callout' &&
      ((typeof block.en === 'string' && INTERACTIVE_DEMO_CALLOUT_REGEX.test(block.en)) ||
        (typeof block.zh === 'string' && INTERACTIVE_DEMO_CALLOUT_REGEX.test(block.zh)))
    ) {
      return block
    }

    const nextZh =
      typeof block.zh === 'string' && block.zh.includes('](http')
        ? rewriteMarkdownInternalLinks(block.zh, linkMap)
        : block.zh
    const nextEn =
      typeof block.en === 'string' && block.en.includes('](http')
        ? rewriteMarkdownInternalLinks(block.en, linkMap)
        : block.en

    if (nextZh === block.zh && nextEn === block.en) {
      return block
    }

    return {
      ...block,
      zh: nextZh,
      en: nextEn,
    }
  })
}
