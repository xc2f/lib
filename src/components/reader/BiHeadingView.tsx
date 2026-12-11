'use client'

import { Check, Hash, Languages } from 'lucide-react'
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
    if (mode !== 'zh') {
      setExpanded(false)
    }
  }, [mode])

  const Tag = level === 'h4' ? 'h4' : level === 'h3' ? 'h3' : 'h2'

  const wrapperMarginClass =
    level === 'h2' ? 'mt-14 mb-5' : level === 'h3' ? 'mt-10 mb-3' : 'mt-8 mb-2'

  const sizeClass =
    level === 'h2'
      ? 'pb-2 border-b border-border/70 text-[1.45rem] font-semibold tracking-tight'
      : level === 'h3'
        ? 'text-[1.2rem] font-semibold tracking-tight'
        : 'text-[1.05rem] font-semibold'

  const englishFirst = mode === 'en' || mode === 'en-zh'
  const showSecondary = englishFirst
    ? mode === 'en-zh' || (mode === 'en' && expanded)
    : mode === 'zh-en' || (mode === 'zh' && expanded)
  const plainZh = stripInlineMarkdown(zh)
  const mainHeading = englishFirst ? enNode ?? en : zhNode ?? zh
  const secondaryHeading = englishFirst ? zhNode ?? zh : enNode ?? en

  return (
    <div id={anchor} className={cn('group scroll-mt-24', wrapperMarginClass)}>
      <Tag className={cn('relative flex items-baseline gap-2 text-foreground', sizeClass)}>
        <span>{mainHeading}</span>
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
        {(mode === 'zh' || mode === 'en') && en && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-label={expanded ? '收起中文标题' : mode === 'en' ? '展开中文标题' : '展开英文标题'}
            title={expanded ? '收起中文标题' : mode === 'en' ? '展开中文标题' : '展开英文标题'}
            className={cn(
              'ml-auto inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
              expanded
                ? 'border-primary/35 bg-primary/[0.08] text-primary opacity-100'
                : 'border-border/60 bg-background/70 text-muted-foreground/75 opacity-0 hover:border-primary/35 hover:bg-primary/[0.05] hover:text-primary group-hover:opacity-100 focus-visible:opacity-100',
            )}
          >
            <Languages aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.7} />
          </button>
        )}
      </Tag>

      {en && (
        <div
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-200 ease-out',
            showSecondary ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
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
              {secondaryHeading}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
