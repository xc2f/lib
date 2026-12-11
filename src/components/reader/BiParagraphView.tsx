'use client'

import { Languages, MessageSquareQuote } from 'lucide-react'
import * as React from 'react'

import { useBilingualMode } from '@/components/bilingual/BilingualProvider'
import { cn } from '@/lib/utils'

const EMPHASIS_CLASS =
  '[&_.bi-prose_strong]:font-semibold [&_.bi-prose_strong]:text-foreground [&_.bi-prose_em]:font-semibold [&_.bi-prose_em]:not-italic [&_.bi-prose_em]:text-foreground'

interface BiParagraphViewProps {
  zhNode: React.ReactNode
  enNode?: React.ReactNode
  translatorNoteNode?: React.ReactNode
  hasEn: boolean
}

export function BiParagraphView({
  zhNode,
  enNode,
  translatorNoteNode,
  hasEn,
}: BiParagraphViewProps) {
  const { mode } = useBilingualMode()
  const [expanded, setExpanded] = React.useState(false)

  React.useEffect(() => {
    if (mode !== 'zh') {
      setExpanded(false)
    }
  }, [mode])

  const englishFirst = mode === 'en' || mode === 'en-zh'
  const showZh = mode !== 'en' || expanded
  const showEn = hasEn && (mode !== 'zh' || expanded)
  const showSecondary = englishFirst
    ? mode === 'en-zh' || (mode === 'en' && expanded)
    : mode === 'zh-en' || (mode === 'zh' && expanded)

  const chineseBlock = (
    <div className={cn(
      englishFirst
        ? 'text-sm leading-[1.8] text-muted-foreground [&_.bi-prose]:text-sm [&_.bi-prose]:text-muted-foreground [&_.bi-prose_p]:my-1 [&_.bi-prose_p]:text-sm [&_.bi-prose_p]:text-muted-foreground [&_.bi-prose_strong]:text-foreground [&_.bi-prose_em]:text-foreground'
        : 'text-[15.5px] leading-[1.95] tracking-[0.005em] text-foreground/95 sm:text-[16px]',
      EMPHASIS_CLASS,
    )}>
      {zhNode}
    </div>
  )
  const englishBlock = (
    <div className={cn(
      englishFirst
        ? 'font-sans text-[15.5px] leading-[1.82] tracking-[-0.012em] text-foreground/95 sm:text-[16px] [&_.bi-prose]:text-foreground [&_.bi-prose_p]:leading-[1.82] [&_.bi-prose_p]:text-foreground'
        : 'font-sans text-sm leading-[1.75] tracking-[-0.01em] text-muted-foreground [&_.bi-prose]:text-sm [&_.bi-prose]:text-muted-foreground [&_.bi-prose_p]:my-1 [&_.bi-prose_p]:leading-[1.75] [&_.bi-prose_p]:text-sm [&_.bi-prose_p]:text-muted-foreground [&_.bi-prose_strong]:text-foreground [&_.bi-prose_em]:text-foreground',
      EMPHASIS_CLASS,
    )}>
      {enNode}
    </div>
  )

  return (
    <div
      className={cn(
        'group relative',
        mode === 'en' ? 'my-4' : mode === 'zh' ? 'my-6' : 'my-7',
      )}
    >
      <div className="relative pr-0 sm:pr-10">
        {englishFirst && showEn && enNode ? <div className="mb-1">{englishBlock}</div> : null}
        {!englishFirst && showZh ? chineseBlock : null}

        {(mode === 'zh' || mode === 'en') && hasEn && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            aria-label={expanded ? '收起中文' : mode === 'en' ? '展开中文' : '展开英文原文'}
            title={expanded ? '收起中文' : mode === 'en' ? '展开中文' : '展开英文原文'}
            className={cn(
              'mt-1.5 inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:absolute sm:right-0 sm:top-1 sm:mt-0',
              expanded
                ? 'border-primary/35 bg-primary/[0.08] text-primary opacity-100'
                : 'border-border/60 bg-background/70 text-muted-foreground/75 hover:border-primary/35 hover:bg-primary/[0.05] hover:text-primary sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100',
            )}
          >
            <Languages aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.7} />
          </button>
        )}
      </div>

      {enNode && (
        <div
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-200 ease-out',
            showSecondary ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
          )}
        >
          <div className="overflow-hidden">
            <div className="mt-1">
              {englishFirst ? chineseBlock : englishBlock}
            </div>
          </div>
        </div>
      )}

      {translatorNoteNode && (
        <aside className="mt-3 flex gap-2.5 rounded-lg border border-amber-200/70 bg-amber-50/50 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-amber-950/90 dark:border-amber-900/50 dark:bg-amber-950/25 dark:text-amber-200/90">
          <MessageSquareQuote className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="min-w-0 flex-1">
            <span className="mr-1.5 font-semibold text-amber-800 dark:text-amber-300">
              译者注：
            </span>
            <div className="inline [&_.bi-prose]:inline [&_.bi-prose>p]:inline">
              {translatorNoteNode}
            </div>
          </div>
        </aside>
      )}
    </div>
  )
}
