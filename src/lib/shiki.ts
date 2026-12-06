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
  json: () => import('shiki/langs/json.mjs'),
  yaml: () => import('shiki/langs/yaml.mjs'),
  sql: () => import('shiki/langs/sql.mjs'),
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

let highlighterPromise: Promise<HighlighterCore> | null = null
const loadedLangs = new Set<string>()
const loadingLangs = new Map<string, Promise<void>>()
const highlightCache = new Map<string, string>()

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function renderPlainCodeHtml(code: string): string {
  return `<pre class="shiki" style="color:#24292e;--shiki-dark:#e1e4e8"><code>${escapeHtml(code)}</code></pre>`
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

export function normalizeLanguage(language?: string | null): string {
  if (!language) return 'plaintext'
  const lower = language.trim().toLowerCase()
  const mapped = LANGUAGE_ALIASES[lower] ?? lower
  return mapped in LANG_LOADERS ? mapped : 'plaintext'
}

export async function highlightCode(
  code: string,
  language?: string | null,
): Promise<string> {
  const lang = normalizeLanguage(language)

  // Skip Shiki entirely for plaintext, empty blocks, or unusually huge blocks
  if (lang === 'plaintext' || !code || code.length > MAX_HIGHLIGHT_CHARS) {
    return renderPlainCodeHtml(code)
  }

  const cacheKey = code.length <= MAX_CACHED_CODE_CHARS ? `${lang}\0${code}` : null
  if (cacheKey) {
    const cached = getCachedHighlight(cacheKey)
    if (cached !== undefined) return cached
  }

  try {
    const highlighter = await getHighlighter()
    const ok = await ensureLanguageLoaded(highlighter, lang)
    if (!ok) {
      return renderPlainCodeHtml(code)
    }

    const html = highlighter.codeToHtml(code, {
      lang,
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
      defaultColor: 'light',
    })

    if (cacheKey) {
      setCachedHighlight(cacheKey, html)
    }
    return html
  } catch {
    return renderPlainCodeHtml(code)
  }
}
