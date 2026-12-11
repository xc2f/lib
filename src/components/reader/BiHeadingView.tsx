'use client'

import { Check, Hash } from 'lucide-react'
import * as React from 'react'

import { useBilingualMode } from '@/components/bilingual/BilingualProvider'
import { stripInlineMarkdown } from '@/lib/markdown'
import { cn } from '@/lib/utils'
import type { HeadingLevel } from '@/types/cms'

interface BiHeadingViewProps {
  level: HeadingLevel
  zh: string
  en?: string | null
  zhNode?: React.ReactNode
  enNode?: React.ReactNode
  anchor: string
}

export function BiHeadingView({ level, zh, en, zhNode, enNode, anchor }: BiHeadingViewProps) {
  const { mode } = useBilingualMode()
  const [expanded, setExpanded] = React.useState(false)
  const [copied, setCopied] = React.useState(false)

  const handleCopyAnchor = () => {
    try {
      const url = `${window.location.origin}${window.location.pathname}#${anchor}`
      void navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // Ignore clipboard errors
    }
  }

  React.useEffect(() => {
    if (mode === 'interlinear') {
      setExpanded(false)
    }
  }, [mode])

  const Tag = level === 'h4' ? 'h4' : level === 'h3' ? 'h3' : 'h2'

  const wrapperMarginClass =
    level === 'h2' ? 'mt-12 mb-4' : level === 'h3' ? 'mt-9 mb-3' : 'mt-7 mb-2'

  const sizeClass =
    level === 'h2'
      ? 'pb-2 border-b border-border/70 text-[1.45rem] font-semibold tracking-tight'
      : level === 'h3'
        ? 'text-[1.2rem] font-semibold tracking-tight'
        : 'text-[1.05rem] font-semibold'

  const showEn = Boolean(en) && (mode === 'interlinear' || expanded)
  const plainZh = stripInlineMarkdown(zh)

  return (
    <div id={anchor} className={cn('group scroll-mt-24', wrapperMarginClass)}>
      <Tag className={cn('relative flex items-baseline gap-2 text-foreground', sizeClass)}>
        <span>{zhNode ?? zh}</span>
        <a
          href={`#${anchor}`}
          onClick={handleCopyAnchor}
          aria-label={`复制章节「${plainZh}」链接`}
          title={copied ? '已复制小节链接' : '复制小节链接'}
          className={cn(
            'inline-flex items-center transition-colors',
            copied
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-muted-foreground/0 hover:text-primary group-hover:text-muted-foreground/60',
          )}
        >
          {copied ? (
            <Check className="h-3.5 w-3.5" strokeWidth={2} />
          ) : (
            <Hash className="h-4 w-4" />
          )}
        </a>
        {mode === 'zh' && en && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            title={expanded ? '收起英文标题' : '展开英文标题'}
            className={cn(
              'ml-auto rounded border px-1.5 py-0.5 font-mono text-[10px] font-normal tracking-wider transition-all',
              expanded
                ? 'border-primary/50 bg-primary/10 text-primary opacity-100'
                : 'border-border/70 bg-muted/50 text-muted-foreground opacity-0 hover:border-primary/40 hover:bg-primary/[0.05] hover:text-primary group-hover:opacity-100',
            )}
          >
            EN
          </button>
        )}
      </Tag>

      {en && (
        <div
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-200 ease-out',
            showEn ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
          )}
        >
          <div className="overflow-hidden">
            <div
              className={cn(
                'font-sans leading-snug text-muted-foreground',
                level === 'h2'
                  ? 'pt-2 text-base font-medium'
                  : level === 'h3'
                    ? 'pt-1 text-[0.95rem] font-medium'
                    : 'pt-1 text-sm font-normal',
              )}
            >
              {enNode ?? en}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
