'use client'

import { Languages, MessageSquareQuote } from 'lucide-react'
import * as React from 'react'

import { useBilingualMode } from '@/components/bilingual/BilingualProvider'
import { useOptionalAnnotations } from '@/components/reader/AnnotationProvider'
import { cn } from '@/lib/utils'

const EMPHASIS_CLASS =
  '[&_.bi-prose_strong]:font-semibold [&_.bi-prose_strong]:text-foreground [&_.bi-prose_em]:font-semibold [&_.bi-prose_em]:not-italic [&_.bi-prose_em]:text-foreground'

interface BiParagraphViewProps {
  blockId?: string
  zhNode: React.ReactNode
  enNode?: React.ReactNode
  translatorNoteNode?: React.ReactNode
  hasEn: boolean
}

export function BiParagraphView({
  blockId,
  zhNode,
  enNode,
  translatorNoteNode,
  hasEn,
}: BiParagraphViewProps) {
  const { mode } = useBilingualMode()
  const annotationCtx = useOptionalAnnotations()
  const [expanded, setExpanded] = React.useState(false)

  React.useEffect(() => {
    setExpanded(false)
  }, [mode])

  React.useEffect(() => {
    if (!blockId) return
    const onExpand = (event: Event) => {
      const detail = (event as CustomEvent<{ blockId?: string }>).detail
      if (detail?.blockId === blockId) {
        setExpanded(true)
      }
    }
    window.addEventListener('lib:expand-block', onExpand)
    return () => window.removeEventListener('lib:expand-block', onExpand)
  }, [blockId])

  React.useEffect(() => {
    window.dispatchEvent(new Event('lib:block-expanded'))
  }, [expanded])

  const canToggle = (mode === 'zh' || mode === 'en') && hasEn
  const englishFirst = mode === 'en' || mode === 'en-zh'
  const showZh = mode !== 'en' || expanded
  const showEn = hasEn && (mode !== 'zh' || expanded)
  const showSecondary = englishFirst
    ? mode === 'en-zh' || (mode === 'en' && expanded)
    : mode === 'zh-en' || (mode === 'zh' && expanded)

  const handleMobileTap = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!canToggle) return
    if (window.matchMedia('(min-width: 1024px)').matches) return
    const target = event.target as HTMLElement | null
    if (target?.closest('a, button, input, textarea, select, summary, [role="button"]')) {
      return
    }
    const selection = window.getSelection()
    if (selection && !selection.isCollapsed && selection.toString().trim().length > 0) {
      return
    }
    if (annotationCtx?.activePopover || annotationCtx?.pendingSelection) {
      return
    }
    if (annotationCtx?.hasClickableHighlightAtPoint(event.clientX, event.clientY)) {
      return
    }
    setExpanded((prev) => !prev)
  }

  const chineseBlock = (
    <div
      data-ann-block={blockId}
      data-ann-lang={blockId ? 'zh' : undefined}
      className={cn(
        englishFirst
          ? 'text-sm leading-[1.6] text-muted-foreground lg:leading-[1.8] [&_.bi-prose]:text-sm [&_.bi-prose]:text-muted-foreground [&_.bi-prose_p]:my-1 [&_.bi-prose_p]:leading-[1.6] lg:[&_.bi-prose_p]:leading-[1.8] [&_.bi-prose_p]:text-sm [&_.bi-prose_p]:text-muted-foreground [&_.bi-prose_strong]:text-foreground [&_.bi-prose_em]:text-foreground'
          : 'text-[15.5px] leading-[1.65] tracking-[0.005em] text-foreground/95 sm:text-[16px] lg:leading-[1.9]',
        EMPHASIS_CLASS,
      )}
    >
      {zhNode}
    </div>
  )
  const englishBlock = (
    <div
      data-ann-block={blockId}
      data-ann-lang={blockId ? 'en' : undefined}
      className={cn(
        englishFirst
          ? 'font-sans text-[15.5px] leading-[1.6] tracking-[-0.012em] text-foreground/95 sm:text-[16px] lg:leading-[1.82] [&_.bi-prose]:text-foreground [&_.bi-prose_p]:leading-[1.6] lg:[&_.bi-prose_p]:leading-[1.82] [&_.bi-prose_p]:text-foreground'
          : 'font-sans text-sm leading-[1.58] tracking-[-0.01em] text-muted-foreground lg:leading-[1.75] [&_.bi-prose]:text-sm [&_.bi-prose]:text-muted-foreground [&_.bi-prose_p]:my-1 [&_.bi-prose_p]:leading-[1.58] lg:[&_.bi-prose_p]:leading-[1.75] [&_.bi-prose_p]:text-sm [&_.bi-prose_p]:text-muted-foreground [&_.bi-prose_strong]:text-foreground [&_.bi-prose_em]:text-foreground',
        EMPHASIS_CLASS,
      )}
    >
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
      <div
        onClick={handleMobileTap}
        className={cn('relative pr-0 lg:pr-10', canToggle && 'cursor-pointer lg:cursor-auto')}
      >
        {englishFirst && showEn && enNode ? <div className="mb-1">{englishBlock}</div> : null}
        {!englishFirst && showZh ? chineseBlock : null}

        {canToggle && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            aria-label={expanded ? '收起中文' : mode === 'en' ? '展开中文' : '展开英文原文'}
            title={expanded ? '收起中文' : mode === 'en' ? '展开中文' : '展开英文原文'}
            className={cn(
              'hidden lg:inline-flex absolute right-0 top-1 h-7 w-7 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
              expanded
                ? 'border-primary/35 bg-primary/[0.08] text-primary opacity-100'
                : 'border-border/60 bg-background/70 text-muted-foreground/75 opacity-0 hover:border-primary/35 hover:bg-primary/[0.05] hover:text-primary group-hover:opacity-100 focus-visible:opacity-100',
            )}
          >
            <Languages aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.7} />
          </button>
        )}
      </div>

      {enNode && (
        <div
          onClick={handleMobileTap}
          data-ann-collapsed={showSecondary ? undefined : 'true'}
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-200 ease-out',
            canToggle && showSecondary && 'cursor-pointer lg:cursor-auto',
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
            <div
              data-ann-block={blockId}
              data-ann-lang={blockId ? 'note' : undefined}
              className="inline [&_.bi-prose]:inline [&_.bi-prose>p]:inline"
            >
              {translatorNoteNode}
            </div>
          </div>
        </aside>
      )}
    </div>
  )
}
