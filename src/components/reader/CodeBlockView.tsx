'use client'

import { Check, ChevronDown, ChevronRight, Copy, FileCode2, Pin, WrapText } from 'lucide-react'
import * as React from 'react'

import { useOptionalBlockPin } from '@/components/reader/PinnedBlocksProvider'
import { observeNearViewport } from '@/lib/lazyViewport'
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
  php: 'PHP',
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
  bib: 'BibTeX',
  bibtex: 'BibTeX',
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
  rawCode: string
  language: string
  filename?: string | null
  highlightLines?: string | null
  caption?: string | null
  collapsible?: boolean
  collapseTitle?: React.ReactNode
  embedded?: boolean
}

function CodeBlockViewInner({
  blockId,
  rawCode,
  language,
  filename,
  highlightLines,
  caption,
  collapsible = false,
  collapseTitle,
  embedded = false,
}: CodeBlockViewProps) {
  const pinnedCtx = useOptionalBlockPin()
  const [isOpen, setIsOpen] = React.useState(!collapsible)
  const [copied, setCopied] = React.useState(false)
  const [wrapped, setWrapped] = React.useState(false)
  const [highlightedHtml, setHighlightedHtml] = React.useState<string | null>(null)
  const [shouldHighlight, setShouldHighlight] = React.useState(false)
  const figureRef = React.useRef<HTMLElement | null>(null)
  const pinned = Boolean(blockId && pinnedCtx?.isPinned(blockId))
  const showBody = !collapsible || isOpen
  const lineCount = React.useMemo(
    () => (rawCode ? rawCode.split('\n').length : 0),
    [rawCode],
  )
  const highlightedMarkup = React.useMemo(
    () => (highlightedHtml ? { __html: highlightedHtml } : null),
    [highlightedHtml],
  )

  React.useEffect(() => {
    if (!collapsible) setIsOpen(true)
  }, [collapsible])

  React.useEffect(() => {
    if (!blockId || !collapsible) return
    const onExpand = (event: Event) => {
      const detail = (event as CustomEvent<{ blockId?: string }>).detail
      if (detail?.blockId === blockId) {
        setIsOpen(true)
      }
    }
    window.addEventListener('lib:expand-block', onExpand)
    return () => window.removeEventListener('lib:expand-block', onExpand)
  }, [blockId, collapsible])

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
        highlightLines,
        caption,
      },
    })
  }

  React.useEffect(() => {
    if (shouldHighlight || !rawCode) return
    return observeNearViewport(
      figureRef.current,
      () => setShouldHighlight(true),
      '400px 0px',
    )
  }, [shouldHighlight, rawCode])

  React.useEffect(() => {
    if (!shouldHighlight || !rawCode) {
      return
    }

    let cancelled = false
    void import('@/lib/shiki')
      .then(({ highlightCode }) => highlightCode(rawCode, language, highlightLines))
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
  }, [shouldHighlight, rawCode, language, highlightLines])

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
      onClick={embedded ? (e) => e.stopPropagation() : undefined}
      className={cn(
        'not-prose scroll-mt-28 overflow-hidden',
        embedded
          ? 'my-3 rounded-lg border border-border/65 bg-background/60'
          : 'lib-surface my-6 rounded-xl',
      )}
    >
      <div
        className={cn(
          'flex min-h-[40px] items-center justify-between gap-2 border-b px-3.5 py-2 text-xs transition-colors duration-200 sm:px-4',
          embedded
            ? 'bg-muted/35 dark:bg-muted/25'
            : 'bg-muted/55 dark:bg-muted/45',
          showBody ? 'border-border/80' : 'border-transparent',
        )}
      >
        {collapsible ? (
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-expanded={isOpen}
            className="flex min-w-0 flex-1 items-center gap-1.5 py-0.5 text-left text-[13px] font-medium text-foreground/90 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            {isOpen ? (
              <ChevronDown
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-muted-foreground"
                strokeWidth={1.75}
              />
            ) : (
              <ChevronRight
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-muted-foreground"
                strokeWidth={1.75}
              />
            )}
            {collapseTitle ? (
              <>
                <span className="min-w-0 truncate leading-snug">{collapseTitle}</span>
                <span aria-hidden="true" className="shrink-0 text-muted-foreground/45">
                  ·
                </span>
                <span className="shrink-0 font-mono text-[11px] font-normal text-muted-foreground">
                  {formatLanguageLabel(language)}
                </span>
              </>
            ) : (
              <>
                <span className="font-mono text-[12px] font-medium">
                  {formatLanguageLabel(language)}
                </span>
                {lineCount > 0 && (
                  <>
                    <span aria-hidden="true" className="shrink-0 text-muted-foreground/45">
                      ·
                    </span>
                    <span className="shrink-0 text-[11.5px] font-normal tabular-nums text-muted-foreground">
                      {lineCount} 行
                    </span>
                  </>
                )}
              </>
            )}
          </button>
        ) : (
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
        )}

        <div
          aria-hidden={!showBody}
          className={cn(
            'lib-print-hidden flex shrink-0 items-center gap-1 transition-opacity duration-200',
            showBody ? 'opacity-100' : 'pointer-events-none opacity-0',
          )}
        >
          <button
            type="button"
            tabIndex={showBody ? 0 : -1}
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
              tabIndex={showBody ? 0 : -1}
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
            tabIndex={showBody ? 0 : -1}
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

      <div
        className={cn(
          'bi-collapse-transition grid transition-[grid-template-rows,opacity] duration-200 ease-out print:!grid-rows-[1fr] print:!opacity-100',
          showBody ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="min-h-0 overflow-hidden">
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
        </div>
      </div>
    </figure>
  )
}

export const CodeBlockView = React.memo(CodeBlockViewInner)
