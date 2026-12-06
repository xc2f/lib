'use client'

import { MessageSquareQuote } from 'lucide-react'
import * as React from 'react'

import { useBilingualMode } from '@/components/bilingual/BilingualProvider'
import { cn } from '@/lib/utils'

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
    if (mode === 'interlinear') {
      setExpanded(false)
    }
  }, [mode])

  const showEn = hasEn && (mode === 'interlinear' || expanded)

  return (
    <div className={cn('group relative', mode === 'interlinear' ? 'my-6' : 'my-5')}>
      <div className="relative pr-0 sm:pr-10">
        <div className="text-[15.5px] leading-[1.9] tracking-[0.005em] text-foreground/95 sm:text-[16px]">
          {zhNode}
        </div>

        {mode === 'zh' && hasEn && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            title={expanded ? '收起英文原文' : '展开英文原文'}
            className={cn(
              'mt-1.5 inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wider transition-all sm:absolute sm:right-0 sm:top-1 sm:mt-0',
              expanded
                ? 'border-primary/50 bg-primary/10 text-primary opacity-100'
                : 'border-border/80 bg-muted/60 text-muted-foreground opacity-55 hover:border-primary/40 hover:bg-primary/[0.05] hover:text-primary sm:opacity-0 sm:group-hover:opacity-100',
            )}
          >
            EN
          </button>
        )}
      </div>

      {hasEn && enNode && (
        <div
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-200 ease-out',
            showEn ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
          )}
        >
          <div className="overflow-hidden">
            <div className="mt-2.5 border-l-2 border-border pl-3.5 text-[14px] leading-[1.72] tracking-[-0.005em] text-muted-foreground">
              {enNode}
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
