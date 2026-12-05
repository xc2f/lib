'use client'

import { Check, Copy, FileCode2 } from 'lucide-react'
import * as React from 'react'

interface CodeBlockViewProps {
  html: string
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
    <figure className="my-6 overflow-hidden rounded-xl bg-card ring-1 ring-border/75">
      <div className="flex items-center justify-between border-b border-border/50 bg-muted/35 px-4 py-2 text-xs">
        <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
          <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-75" strokeWidth={1.65} />
          {filename ? (
            <span className="truncate font-mono text-[12px] font-medium text-foreground/90">
              {filename}
            </span>
          ) : (
            <span className="font-mono text-[11px] uppercase tracking-wider">
              {language || 'code'}
            </span>
          )}
          {filename && language && (
            <span className="rounded border border-border/70 bg-background/80 px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
              {language}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          aria-label="复制代码"
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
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

      <div
        className="shiki-wrapper"
        dangerouslySetInnerHTML={{ __html: html }}
      />

      {caption && (
        <figcaption className="border-t border-border/60 bg-muted/30 px-4 py-2 text-xs text-muted-foreground">
          {caption}
        </figcaption>
      )}
    </figure>
  )
}
