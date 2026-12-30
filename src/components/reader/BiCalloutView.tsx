'use client'

import * as React from 'react'
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Feather,
  Info,
  Languages,
  Pin,
  type LucideIcon,
} from 'lucide-react'

import {
  type BilingualMode,
  useBilingualMode,
} from '@/components/bilingual/BilingualProvider'
import { useOptionalAnnotationTapGuard } from '@/components/reader/AnnotationProvider'
import { FootnoteSecondaryScope } from '@/components/reader/FootnoteAnchor'
import { useOptionalGlossary } from '@/components/reader/GlossaryHighlightLayer'
import { useOptionalBlockPin } from '@/components/reader/PinnedBlocksProvider'
import { cn } from '@/lib/utils'
import type { CalloutVariant } from '@/types/cms'

interface BiCalloutViewProps {
  blockId?: string
  variant: CalloutVariant
  collapsible?: boolean
  summaryZhNode?: React.ReactNode
  summaryEnNode?: React.ReactNode
  zhNode: React.ReactNode
  enNode?: React.ReactNode
  hasEn: boolean
  pinContent?: {
    zh: string
    en?: string | null
  }
}

export const CALLOUT_VARIANT_META: Record<
  CalloutVariant,
  { label: string; labelClass: string; Icon: LucideIcon }
> = {
  note: {
    label: '提示',
    labelClass: 'text-foreground/80',
    Icon: Info,
  },
  warning: {
    label: '注意',
    labelClass: 'text-amber-700 dark:text-amber-400',
    Icon: AlertTriangle,
  },
  translator: {
    label: '译者按',
    labelClass: 'text-foreground/80',
    Icon: Feather,
  },
}

function BiCalloutViewInner({
  blockId,
  variant,
  collapsible = false,
  summaryZhNode,
  summaryEnNode,
  zhNode,
  enNode,
  hasEn,
  pinContent,
}: BiCalloutViewProps) {
  const { mode } = useBilingualMode()
  const annotationTapGuard = useOptionalAnnotationTapGuard()
  const glossaryCtx = useOptionalGlossary()
  const pinnedCtx = useOptionalBlockPin()
  const [isOpen, setIsOpen] = React.useState(!collapsible)
  const [expandedForMode, setExpandedForMode] = React.useState<BilingualMode | null>(null)
  if (expandedForMode !== null && expandedForMode !== mode) {
    setExpandedForMode(null)
  }
  const expanded = expandedForMode === mode
  const modeRef = React.useRef(mode)
  modeRef.current = mode
  const didMountExpandRef = React.useRef(false)
  const pinned = Boolean(blockId && pinnedCtx?.isPinned(blockId))

  React.useEffect(() => {
    if (!collapsible) setIsOpen(true)
  }, [collapsible])

  const toggleExpanded = React.useCallback(() => {
    setExpandedForMode((prev) => (prev === modeRef.current ? null : modeRef.current))
  }, [])

  React.useEffect(() => {
    if (!blockId) return
    const onExpand = (event: Event) => {
      const detail = (event as CustomEvent<{ blockId?: string }>).detail
      if (detail?.blockId === blockId) {
        setIsOpen(true)
        setExpandedForMode(modeRef.current)
      }
    }
    window.addEventListener('lib:expand-block', onExpand)
    return () => window.removeEventListener('lib:expand-block', onExpand)
  }, [blockId])

  React.useEffect(() => {
    if (!didMountExpandRef.current) {
      didMountExpandRef.current = true
      return
    }
    window.dispatchEvent(new Event('lib:block-expanded'))
  }, [expanded, isOpen])

  const canToggle = (mode === 'zh' || mode === 'en') && hasEn
  const config = CALLOUT_VARIANT_META[variant] ?? CALLOUT_VARIANT_META.note
  const VariantIcon = config.Icon
  const englishFirst = mode === 'en' || mode === 'en-zh'
  const renderEnglishPrimary = englishFirst && Boolean(enNode)
  const showSecondary = englishFirst
    ? mode === 'en-zh' || (mode === 'en' && expanded)
    : mode === 'zh-en' || (mode === 'zh' && expanded)

  const handleMobileTap = (event: React.MouseEvent<HTMLElement>) => {
    if (!canToggle) return
    if (window.matchMedia('(min-width: 1024px)').matches) return
    const target = event.target as HTMLElement | null
    if (
      target?.closest(
        'a, button, input, textarea, select, summary, audio, video, iframe, [role="button"]',
      )
    ) {
      return
    }
    const selection = window.getSelection()
    if (selection && !selection.isCollapsed && selection.toString().trim().length > 0) {
      return
    }
    if (annotationTapGuard?.hasActiveInteraction()) {
      return
    }
    if (annotationTapGuard?.hasClickableHighlightAtPoint(event.clientX, event.clientY)) {
      return
    }
    if (glossaryCtx?.hasGlossaryTermAtPoint(event.clientX, event.clientY)) {
      return
    }
    toggleExpanded()
  }

  const showBody = !collapsible || isOpen
  const primarySummaryNode = renderEnglishPrimary
    ? (summaryEnNode ?? summaryZhNode)
    : (summaryZhNode ?? summaryEnNode)

  return (
    <aside
      data-block-id={blockId}
      onClick={showBody ? handleMobileTap : undefined}
      className={cn(
        'lib-surface my-6 scroll-mt-28 overflow-hidden rounded-xl',
        showBody && canToggle && 'max-lg:cursor-pointer',
      )}
    >
      <div
        className={cn(
          'flex min-h-[40px] items-center justify-between gap-2 border-b bg-muted/55 px-3.5 py-2 text-xs transition-colors duration-200 sm:px-4 dark:bg-muted/45',
          showBody ? 'border-border/80' : 'border-transparent',
        )}
      >
        {collapsible ? (
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-expanded={isOpen}
            className="flex min-w-0 flex-1 items-center gap-1.5 py-0.5 text-left text-[13.5px] font-medium text-foreground/90 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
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
            <span className="min-w-0 leading-snug">
              {primarySummaryNode ?? config.label}
            </span>
          </button>
        ) : (
          <div
            className={cn(
              'flex min-w-0 items-center gap-1.5',
              config.labelClass,
            )}
          >
            <VariantIcon
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 opacity-80"
              strokeWidth={1.7}
            />
            <span className="text-[12px] font-medium">{config.label}</span>
          </div>
        )}

        {(canToggle || (blockId && pinnedCtx && pinContent)) && (
          <div
            aria-hidden={!showBody}
            className={cn(
              'lib-print-hidden flex shrink-0 items-center gap-1 transition-opacity duration-200',
              showBody ? 'opacity-100' : 'pointer-events-none opacity-0',
            )}
          >
            {blockId && pinnedCtx && pinContent && (
              <button
                type="button"
                tabIndex={showBody ? 0 : -1}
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
                  'inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                  pinned
                    ? 'bg-primary/[0.09] text-primary'
                    : 'text-muted-foreground hover:bg-background hover:text-foreground',
                )}
              >
                <Pin aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.7} />
                <span>{pinned ? '已钉' : '钉住'}</span>
              </button>
            )}
            {canToggle && (
              <button
                type="button"
                tabIndex={showBody ? 0 : -1}
                onClick={(event) => {
                  event.stopPropagation()
                  toggleExpanded()
                }}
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
                  'inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                  expanded
                    ? 'bg-primary/[0.09] text-primary'
                    : 'text-muted-foreground hover:bg-background hover:text-foreground',
                )}
              >
                <Languages aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.7} />
                <span>
                  {mode === 'en'
                    ? expanded
                      ? '收起'
                      : '中文'
                    : expanded
                      ? '收起'
                      : '原文'}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      <div
        className={cn(
          'bi-collapse-transition grid transition-[grid-template-rows,opacity] duration-200 ease-out print:!grid-rows-[1fr] print:!opacity-100',
          showBody ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="px-3.5 py-3 text-[15px] leading-[1.85] sm:px-4 sm:py-3.5">
            {renderEnglishPrimary ? (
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
            ) : (
              <div
                data-ann-block={blockId}
                data-ann-lang={blockId ? 'zh' : undefined}
                data-reader-prose="callout-primary"
                className="text-foreground/90"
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
                    className="mt-1 border-t border-border/50 pt-2.5 text-[13.5px] leading-relaxed text-muted-foreground [&_.bi-prose]:text-muted-foreground [&_.bi-prose_p]:text-muted-foreground [&_.bi-prose_strong]:text-foreground [&_.bi-prose_em]:text-foreground"
                  >
                    <FootnoteSecondaryScope>
                      {englishFirst ? zhNode : enNode}
                    </FootnoteSecondaryScope>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </aside>
  )
}

export const BiCalloutView = React.memo(BiCalloutViewInner)
