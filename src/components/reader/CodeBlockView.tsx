'use client'

import { Check, Copy, FileCode2 } from 'lucide-react'
import * as React from 'react'

const LANGUAGE_LABELS: Record<string, string> = {
  ts: 'TypeScript',
  typescript: 'TypeScript',
  tsx: 'TSX',
  js: 'JavaScript',
  javascript: 'JavaScript',
  jsx: 'JSX',
  py: 'Python',
  python: 'Python',
  cpp: 'C++',
  'c++': 'C++',
  c: 'C',
  cs: 'C#',
  csharp: 'C#',
  rs: 'Rust',
  rust: 'Rust',
  go: 'Go',
  java: 'Java',
  sh: 'Shell',
  bash: 'Bash',
  zsh: 'Zsh',
  json: 'JSON',
  yaml: 'YAML',
  yml: 'YAML',
  toml: 'TOML',
  sql: 'SQL',
  html: 'HTML',
  css: 'CSS',
  scss: 'SCSS',
  md: 'Markdown',
  markdown: 'Markdown',
  glsl: 'GLSL',
  wgsl: 'WGSL',
  hlsl: 'HLSL',
  cuda: 'CUDA',
  tex: 'LaTeX',
  latex: 'LaTeX',
  text: 'Text',
  plaintext: 'Text',
  txt: 'Text',
}

function formatLanguageLabel(language?: string): string {
  const clean = language?.trim()
  if (!clean) return 'Code'
  return LANGUAGE_LABELS[clean.toLowerCase()] ?? clean
}

interface CodeBlockViewProps {
  html?: string | null
  rawCode: string
  language: string
  filename?: string | null
  caption?: string | null
}

export function CodeBlockView({
  html,
  rawCode,
  language,
  filename,
  caption,
}: CodeBlockViewProps) {
  const [copied, setCopied] = React.useState(false)
  const [highlightedHtml, setHighlightedHtml] = React.useState<string | null>(html || null)
  const [shouldHighlight, setShouldHighlight] = React.useState(Boolean(html))
  const figureRef = React.useRef<HTMLElement | null>(null)

  React.useEffect(() => {
    if (html || shouldHighlight || !rawCode) return
    const el = figureRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldHighlight(true)
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShouldHighlight(true)
          observer.disconnect()
        }
      },
      { rootMargin: '400px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [html, shouldHighlight, rawCode])

  React.useEffect(() => {
    if (html) {
      setHighlightedHtml(html)
      return
    }
    if (!shouldHighlight || !rawCode) {
      return
    }

    let cancelled = false
    void import('@/lib/shiki')
      .then(({ highlightCode }) => highlightCode(rawCode, language))
      .then((rendered) => {
        if (!cancelled) {
          setHighlightedHtml(rendered)
        }
      })
      .catch(() => {
        // Keep plain code fallback on error
      })

    return () => {
      cancelled = true
    }
  }, [html, shouldHighlight, rawCode, language])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawCode)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <figure
      ref={figureRef}
      className="my-6 overflow-hidden rounded-xl bg-card ring-1 ring-border/75"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/50 bg-muted/35 px-3.5 py-2 text-xs sm:px-4">
        <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
          <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-75" strokeWidth={1.65} />
          {filename ? (
            <span className="truncate font-mono text-[12px] font-medium text-foreground/90">
              {filename}
            </span>
          ) : (
            <span className="lib-meta-tag bg-background/85 dark:bg-background/40">
              {formatLanguageLabel(language)}
            </span>
          )}
          {filename && language && (
            <span className="lib-meta-tag bg-background/85 dark:bg-background/40">
              {formatLanguageLabel(language)}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          aria-label="复制代码"
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.8} />
              <span className="text-emerald-600 dark:text-emerald-400">已复制</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" strokeWidth={1.65} />
              <span>复制</span>
            </>
          )}
        </button>
      </div>

      {highlightedHtml ? (
        <div
          className="shiki-wrapper"
          dangerouslySetInnerHTML={{ __html: highlightedHtml }}
        />
      ) : (
        <div className="shiki-wrapper">
          <pre className="shiki text-[#24292e] dark:text-[#e1e4e8]">
            <code>{rawCode}</code>
          </pre>
        </div>
      )}

      {caption && (
        <figcaption className="border-t border-border/60 bg-muted/30 px-4 py-2 text-xs text-muted-foreground">
          {caption}
        </figcaption>
      )}
    </figure>
  )
}
