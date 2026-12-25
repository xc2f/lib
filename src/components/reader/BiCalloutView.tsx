'use client'

import * as React from 'react'
import { Languages, Pin } from 'lucide-react'

import {
  type BilingualMode,
  useBilingualMode,
} from '@/components/bilingual/BilingualProvider'
import { useOptionalAnnotations } from '@/components/reader/AnnotationProvider'
import { useOptionalGlossary } from '@/components/reader/GlossaryHighlightLayer'
import { useOptionalPinnedBlocks } from '@/components/reader/PinnedBlocksProvider'
import { cn } from '@/lib/utils'
import type { CalloutVariant } from '@/types/cms'

interface BiCalloutViewProps {
  blockId?: string
  variant: CalloutVariant
  zhNode: React.ReactNode
  enNode?: React.ReactNode
  hasEn: boolean
  pinContent?: {
    zh: string
    en?: string | null
  }
}

const VARIANT_CONFIG: Record<
  CalloutVariant,
  { label: string; borderClass: string }
> = {
  note: {
    label: '提示',
    borderClass: 'border-l-teal-700/65 dark:border-l-teal-400/65',
  },
  warning: {
    label: '注意',
    borderClass: 'border-l-amber-600/75 dark:border-l-amber-400/70',
  },
  translator: {
    label: '译者按',
    borderClass: 'border-l-foreground/45',
  },
}

export function BiCalloutView({
  blockId,
  variant,
  zhNode,
  enNode,
  hasEn,
  pinContent,
}: BiCalloutViewProps) {
  const { mode } = useBilingualMode()
  const annotationCtx = useOptionalAnnotations()
  const glossaryCtx = useOptionalGlossary()
  const pinnedCtx = useOptionalPinnedBlocks()
  const [expandedForMode, setExpandedForMode] = React.useState<BilingualMode | null>(null)
  if (expandedForMode !== null && expandedForMode !== mode) {
    setExpandedForMode(null)
  }
  const expanded = expandedForMode === mode
  const modeRef = React.useRef(mode)
  modeRef.current = mode
  const pinned = Boolean(blockId && pinnedCtx?.isPinned(blockId))

  const toggleExpanded = React.useCallback(() => {
    setExpandedForMode((prev) => (prev === modeRef.current ? null : modeRef.current))
  }, [])

  React.useEffect(() => {
    if (!blockId) return
    const onExpand = (event: Event) => {
      const detail = (event as CustomEvent<{ blockId?: string }>).detail
      if (detail?.blockId === blockId) {
        setExpandedForMode(modeRef.current)
      }
    }
    window.addEventListener('lib:expand-block', onExpand)
    return () => window.removeEventListener('lib:expand-block', onExpand)
  }, [blockId])

  React.useEffect(() => {
    window.dispatchEvent(new Event('lib:block-expanded'))
  }, [expanded])

  const canToggle = (mode === 'zh' || mode === 'en') && hasEn
  const config = VARIANT_CONFIG[variant] ?? VARIANT_CONFIG.note
  const englishFirst = mode === 'en' || mode === 'en-zh'
  const showSecondary = englishFirst
    ? mode === 'en-zh' || (mode === 'en' && expanded)
    : mode === 'zh-en' || (mode === 'zh' && expanded)

  const handleMobileTap = (event: React.MouseEvent<HTMLElement>) => {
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
    if (glossaryCtx?.hasGlossaryTermAtPoint(event.clientX, event.clientY)) {
      return
    }
    toggleExpanded()
  }

  return (
    <aside
      data-block-id={blockId}
      onClick={handleMobileTap}
      className={cn(
        'lib-plate group relative my-6 scroll-mt-28 rounded-lg border-l-[3px] px-4 py-3 text-[15px] leading-[1.85]',
        canToggle && 'max-lg:cursor-pointer',
        config.borderClass,
      )}
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground/80">
          {config.label}
        </span>

        {blockId && pinnedCtx && pinContent && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              pinnedCtx.togglePin({
                blockId,
                kind: 'callout',
                label: config.label,
                payload: {
                  kind: 'callout',
                  variant,
                  zh: pinContent.zh,
                  en: pinContent.en,
                },
              })
            }}
            aria-pressed={pinned}
            aria-label={pinned ? '取消钉住提示框' : '钉住提示框以便对照'}
            title={pinned ? '取消钉住' : '钉住对照'}
            className={cn(
              'lib-print-hidden inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 lg:hidden',
              pinned
                ? 'bg-primary/[0.08] text-primary'
                : 'text-muted-foreground/75 hover:text-primary',
            )}
          >
            <Pin aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.7} />
          </button>
        )}
      </div>

      {(canToggle || (blockId && pinnedCtx && pinContent)) && (
        <div className="lib-print-hidden absolute right-3 top-2.5 hidden items-center gap-1 lg:inline-flex">
          {blockId && pinnedCtx && pinContent && (
            <button
              type="button"
              onClick={() =>
                pinnedCtx.togglePin({
                  blockId,
                  kind: 'callout',
                  label: config.label,
                  payload: {
                    kind: 'callout',
                    variant,
                    zh: pinContent.zh,
                    en: pinContent.en,
                  },
                })
              }
              aria-pressed={pinned}
              aria-label={pinned ? '取消钉住提示框' : '钉住提示框以便对照'}
              title={pinned ? '取消钉住' : '钉住对照'}
              className={cn(
                'inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                pinned
                  ? 'bg-primary/[0.08] text-primary opacity-100'
                  : 'text-muted-foreground opacity-0 hover:text-primary group-hover:opacity-100 focus-visible:opacity-100',
              )}
            >
              <Pin aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.7} />
            </button>
          )}
          {canToggle && (
            <button
              type="button"
              onClick={toggleExpanded}
              aria-expanded={expanded}
              aria-label={
                mode === 'en'
                  ? expanded
                    ? '收起中文'
                    : '展开中文'
                  : expanded
                    ? '收起原文'
                    : '展开原文'
              }
              title={
                mode === 'en'
                  ? expanded
                    ? '收起中文'
                    : '展开中文'
                  : expanded
                    ? '收起原文'
                    : '展开原文'
              }
              className={cn(
                'inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                expanded
                  ? 'text-primary opacity-100'
                  : 'text-muted-foreground opacity-0 hover:text-primary group-hover:opacity-100 focus-visible:opacity-100',
              )}
            >
              <Languages aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.7} />
            </button>
          )}
        </div>
      )}

      {englishFirst && enNode && (
        <div
          data-ann-block={blockId}
          data-ann-lang={blockId ? 'en' : undefined}
          data-reader-prose="callout-primary"
          className={cn(
            'mb-1',
            'text-[15px] leading-[1.85] text-foreground/90 [&_.bi-prose]:text-foreground [&_.bi-prose_p]:text-foreground',
          )}
        >
          {enNode}
        </div>
      )}

      {!englishFirst && (
        <div
          data-ann-block={blockId}
          data-ann-lang={blockId ? 'zh' : undefined}
          data-reader-prose="callout-primary"
          className={cn(
            englishFirst
              ? 'mt-3 border-t border-border/50 pt-2.5 text-[13.5px] leading-relaxed text-muted-foreground [&_.bi-prose]:text-muted-foreground [&_.bi-prose_p]:text-muted-foreground [&_.bi-prose_strong]:text-foreground [&_.bi-prose_em]:text-foreground'
              : 'text-foreground/90',
          )}
        >
          {zhNode}
        </div>
      )}

      {enNode && (
        <div
          data-ann-collapsed={showSecondary ? undefined : 'true'}
          className={cn(
            'bi-collapse-transition grid transition-[grid-template-rows,opacity] duration-200 ease-out',
            showSecondary ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
          )}
        >
          <div className="overflow-hidden">
            <div
              data-ann-block={blockId}
              data-ann-lang={blockId ? (englishFirst ? 'zh' : 'en') : undefined}
              data-reader-prose="callout-secondary"
              className={cn(
                'mt-1 border-t border-border/50 pt-2.5 text-[13.5px] leading-relaxed text-muted-foreground [&_.bi-prose]:text-muted-foreground [&_.bi-prose_p]:text-muted-foreground [&_.bi-prose_strong]:text-foreground [&_.bi-prose_em]:text-foreground',
                englishFirst
                  ? '[&_.bi-prose]:text-muted-foreground [&_.bi-prose_p]:text-muted-foreground'
                  : '',
              )}
            >
              {englishFirst ? zhNode : enNode}
            </div>
          </div>
        </div>
      )}
    </aside>
  )
}
