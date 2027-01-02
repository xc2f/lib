import {
  createHighlighterCore,
  type HighlighterCore,
  type LanguageRegistration,
} from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import themeGithubDark from 'shiki/themes/github-dark.mjs'
import themeGithubLight from 'shiki/themes/github-light.mjs'

type LangLoader = () => Promise<{ default: LanguageRegistration[] }>

const LANG_LOADERS: Record<string, LangLoader> = {
  typescript: () => import('shiki/langs/typescript.mjs'),
  tsx: () => import('shiki/langs/tsx.mjs'),
  javascript: () => import('shiki/langs/javascript.mjs'),
  jsx: () => import('shiki/langs/jsx.mjs'),
  python: () => import('shiki/langs/python.mjs'),
  cpp: () => import('shiki/langs/cpp.mjs'),
  c: () => import('shiki/langs/c.mjs'),
  rust: () => import('shiki/langs/rust.mjs'),
  go: () => import('shiki/langs/go.mjs'),
  glsl: () => import('shiki/langs/glsl.mjs'),
  wgsl: () => import('shiki/langs/wgsl.mjs'),
  bash: () => import('shiki/langs/bash.mjs'),
  powershell: () => import('shiki/langs/powershell.mjs'),
  json: () => import('shiki/langs/json.mjs'),
  yaml: () => import('shiki/langs/yaml.mjs'),
  sql: () => import('shiki/langs/sql.mjs'),
  php: () => import('shiki/langs/php.mjs'),
  html: () => import('shiki/langs/html.mjs'),
  css: () => import('shiki/langs/css.mjs'),
  markdown: () => import('shiki/langs/markdown.mjs'),
  latex: () => import('shiki/langs/latex.mjs'),
  diff: () => import('shiki/langs/diff.mjs'),
}

const LANGUAGE_ALIASES: Record<string, string> = {
  ts: 'typescript',
  js: 'javascript',
  py: 'python',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  ps1: 'powershell',
  pwsh: 'powershell',
  yml: 'yaml',
  'c++': 'cpp',
  cc: 'cpp',
  cuda: 'cpp',
  tex: 'latex',
  md: 'markdown',
  text: 'plaintext',
  txt: 'plaintext',
  plain: 'plaintext',
}

const MAX_HIGHLIGHT_CHARS = 24_000
const MAX_CACHE_ENTRIES = 100
const MAX_CACHED_CODE_CHARS = 12_000
const MAX_HIGHLIGHTED_LINES = 500

let highlighterPromise: Promise<HighlighterCore> | null = null
const loadedLangs = new Set<string>()
const loadingLangs = new Map<string, Promise<void>>()
const highlightCache = new Map<string, string>()

export function parseHighlightLines(spec?: string | null): Set<number> {
  const result = new Set<number>()
  if (!spec) return result

  const cleaned = spec.trim().replace(/^\{|\}$/g, '').trim()
  if (!cleaned) return result

  for (const rawPart of cleaned.split(',')) {
    const part = rawPart.replace(/\s+/g, '')
    if (!part) continue
    const match = part.match(/^(\d+)(?:-(\d+))?$/)
    if (!match) continue
    const start = Number(match[1])
    const end = match[2] ? Number(match[2]) : start
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start) {
      continue
    }
    const cappedEnd = Math.min(end, start + MAX_HIGHLIGHTED_LINES - 1)
    for (let line = start; line <= cappedEnd; line += 1) {
      result.add(line)
      if (result.size >= MAX_HIGHLIGHTED_LINES) {
        return result
      }
    }
  }

  return result
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function renderPlainCodeHtml(code: string, highlightedLines?: Set<number>): string {
  if (!highlightedLines || highlightedLines.size === 0) {
    return `<pre class="shiki" style="color:#24292e;--shiki-dark:#e1e4e8"><code>${escapeHtml(code)}</code></pre>`
  }

  const linesHtml = code
    .split('\n')
    .map((line, index) => {
      const cls = highlightedLines.has(index + 1) ? 'line highlighted' : 'line'
      return `<span class="${cls}">${escapeHtml(line)}</span>`
    })
    .join('\n')

  return `<pre class="shiki has-highlighted-lines" style="color:#24292e;--shiki-dark:#e1e4e8"><code>${linesHtml}</code></pre>`
}

function getHighlighter(): Promise<HighlighterCore> {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighterCore({
      themes: [themeGithubLight, themeGithubDark],
      langs: [],
      engine: createJavaScriptRegexEngine({ forgiving: true }),
    })
  }
  return highlighterPromise
}

async function ensureLanguageLoaded(
  highlighter: HighlighterCore,
  lang: string,
): Promise<boolean> {
  if (loadedLangs.has(lang)) return true

  const loader = LANG_LOADERS[lang]
  if (!loader) return false

  let pending = loadingLangs.get(lang)
  if (!pending) {
    pending = (async () => {
      const mod = await loader()
      await highlighter.loadLanguage(mod.default)
      loadedLangs.add(lang)
    })()
    loadingLangs.set(lang, pending)
  }

  try {
    await pending
    return true
  } catch {
    return false
  } finally {
    loadingLangs.delete(lang)
  }
}

function getCachedHighlight(key: string): string | undefined {
  const hit = highlightCache.get(key)
  if (hit !== undefined) {
    // Refresh LRU order
    highlightCache.delete(key)
    highlightCache.set(key, hit)
  }
  return hit
}

function setCachedHighlight(key: string, html: string): void {
  if (highlightCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = highlightCache.keys().next().value
    if (oldestKey !== undefined) {
      highlightCache.delete(oldestKey)
    }
  }
  highlightCache.set(key, html)
}

function normalizeLanguage(language?: string | null): string {
  if (!language) return 'plaintext'
  const lower = language.trim().toLowerCase()
  const mapped = LANGUAGE_ALIASES[lower] ?? lower
  return mapped in LANG_LOADERS ? mapped : 'plaintext'
}

export async function highlightCode(
  code: string,
  language?: string | null,
  highlightLines?: string | null,
): Promise<string> {
  const lang = normalizeLanguage(language)
  const highlightedSet = parseHighlightLines(highlightLines)

  // Skip Shiki entirely for plaintext, empty blocks, or unusually huge blocks
  if (lang === 'plaintext' || !code || code.length > MAX_HIGHLIGHT_CHARS) {
    return renderPlainCodeHtml(code, highlightedSet)
  }

  const normalizedLinesKey =
    highlightedSet.size > 0
      ? Array.from(highlightedSet)
          .sort((a, b) => a - b)
          .join(',')
      : ''
  const cacheKey =
    code.length <= MAX_CACHED_CODE_CHARS
      ? `${lang}\0${normalizedLinesKey}\0${code}`
      : null
  if (cacheKey) {
    const cached = getCachedHighlight(cacheKey)
    if (cached !== undefined) return cached
  }

  try {
    const highlighter = await getHighlighter()
    const ok = await ensureLanguageLoaded(highlighter, lang)
    if (!ok) {
      return renderPlainCodeHtml(code, highlightedSet)
    }

    const html = highlighter.codeToHtml(code, {
      lang,
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
      defaultColor: 'light',
      ...(highlightedSet.size > 0
        ? {
            transformers: [
              {
                pre(node) {
                  this.addClassToHast(node, 'has-highlighted-lines')
                },
                line(node, line) {
                  if (highlightedSet.has(line)) {
                    this.addClassToHast(node, 'highlighted')
                  }
                },
              },
            ],
          }
        : {}),
    })

    if (cacheKey) {
      setCachedHighlight(cacheKey, html)
    }
    return html
  } catch {
    return renderPlainCodeHtml(code, highlightedSet)
  }
}
