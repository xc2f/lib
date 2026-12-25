'use client'

import { Check, Copy, FileCode2, Pin, WrapText } from 'lucide-react'
import * as React from 'react'

import { useOptionalPinnedBlocks } from '@/components/reader/PinnedBlocksProvider'
import { cn } from '@/lib/utils'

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
  blockId?: string
  html?: string | null
  rawCode: string
  language: string
  filename?: string | null
  caption?: string | null
}

export function CodeBlockView({
  blockId,
  html,
  rawCode,
  language,
  filename,
  caption,
}: CodeBlockViewProps) {
  const pinnedCtx = useOptionalPinnedBlocks()
  const [copied, setCopied] = React.useState(false)
  const [wrapped, setWrapped] = React.useState(false)
  const [highlightedHtml, setHighlightedHtml] = React.useState<string | null>(html || null)
  const [shouldHighlight, setShouldHighlight] = React.useState(Boolean(html))
  const figureRef = React.useRef<HTMLElement | null>(null)
  const pinned = Boolean(blockId && pinnedCtx?.isPinned(blockId))
  const highlightedMarkup = React.useMemo(
    () => (highlightedHtml ? { __html: highlightedHtml } : null),
    [highlightedHtml],
  )

  const handleTogglePin = () => {
    if (!blockId || !pinnedCtx) return
    pinnedCtx.togglePin({
      blockId,
      kind: 'code',
      label: '代码',
      payload: {
        kind: 'code',
        rawCode,
        language,
        filename,
        caption,
      },
    })
  }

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
    const onPreparePrint = () => {
      setShouldHighlight(true)
      observer.disconnect()
    }
    window.addEventListener('beforeprint', onPreparePrint)
    window.addEventListener('lib:prepare-print', onPreparePrint)
    return () => {
      observer.disconnect()
      window.removeEventListener('beforeprint', onPreparePrint)
      window.removeEventListener('lib:prepare-print', onPreparePrint)
    }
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
      data-block-id={blockId}
      className="lib-surface my-6 scroll-mt-28 overflow-hidden rounded-xl"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/80 bg-muted/55 px-3.5 py-2 text-xs sm:px-4 dark:bg-muted/45">
        <div className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
          <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-75" strokeWidth={1.65} />
          {filename ? (
            <span className="truncate font-mono text-[12px] font-medium text-foreground/90">
              {filename}
            </span>
          ) : (
            <span className="font-mono text-[11.5px] font-medium">
              {formatLanguageLabel(language)}
            </span>
          )}
          {filename && language && (
            <>
              <span aria-hidden="true" className="hidden text-muted-foreground/45 sm:inline">
                ·
              </span>
              <span className="hidden shrink-0 font-mono text-[11px] text-muted-foreground/80 sm:inline">
                {formatLanguageLabel(language)}
              </span>
            </>
          )}
        </div>

        <div className="lib-print-hidden flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setWrapped((prev) => !prev)}
            aria-pressed={wrapped}
            aria-label={wrapped ? '关闭自动换行' : '开启自动换行'}
            title={wrapped ? '关闭自动换行' : '开启自动换行'}
            className={cn(
              'inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors',
              wrapped
                ? 'bg-primary/[0.09] text-primary'
                : 'text-muted-foreground hover:bg-background hover:text-foreground',
            )}
          >
            <WrapText className="h-3.5 w-3.5" strokeWidth={1.7} />
            <span className="hidden sm:inline">{wrapped ? '已换行' : '换行'}</span>
          </button>

          {blockId && pinnedCtx && (
            <button
              type="button"
              onClick={handleTogglePin}
              aria-pressed={pinned}
              aria-label={pinned ? '取消钉住代码块' : '钉住代码块以便对照'}
              title={pinned ? '取消钉住' : '钉住对照'}
              className={cn(
                'inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors',
                pinned
                  ? 'bg-primary/[0.09] text-primary'
                  : 'text-muted-foreground hover:bg-background hover:text-foreground',
              )}
            >
              <Pin className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span>{pinned ? '已钉' : '钉住'}</span>
            </button>
          )}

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
      </div>

      {highlightedMarkup ? (
        <div
          className={cn('shiki-wrapper', wrapped && 'shiki-wrapper--wrap')}
          dangerouslySetInnerHTML={highlightedMarkup}
        />
      ) : (
        <div className={cn('shiki-wrapper', wrapped && 'shiki-wrapper--wrap')}>
          <pre className="shiki text-[#24292e] dark:text-[#e1e4e8]">
            <code>{rawCode}</code>
          </pre>
        </div>
      )}

      {caption && (
        <figcaption className="border-t border-border/80 bg-muted/40 px-3.5 py-2 text-xs text-muted-foreground sm:px-4">
          {caption}
        </figcaption>
      )}
    </figure>
  )
}
