'use client'

import { Languages, Pin } from 'lucide-react'
import * as React from 'react'

import {
  type BilingualMode,
  useBilingualMode,
} from '@/components/bilingual/BilingualProvider'
import { useOptionalAnnotationTapGuard } from '@/components/reader/AnnotationProvider'
import { FootnoteSecondaryScope } from '@/components/reader/FootnoteAnchor'
import { useOptionalGlossary } from '@/components/reader/GlossaryHighlightLayer'
import { useOptionalBlockPin } from '@/components/reader/PinnedBlocksProvider'
import { useReaderPreferences } from '@/components/reader/ReaderPreferencesProvider'
import { cn } from '@/lib/utils'

const EMPHASIS_CLASS =
  '[&_.bi-prose_strong]:font-semibold [&_.bi-prose_strong]:text-foreground [&_.bi-prose_em]:font-semibold [&_.bi-prose_em]:not-italic [&_.bi-prose_em]:text-foreground'

const LIST_BLOCK_RE = /^\s*(?:[-*+]\s+|\d+[.)]\s+)/

interface BiParagraphViewProps {
  blockId?: string
  zhNode: React.ReactNode
  enNode?: React.ReactNode
  translatorNoteNode?: React.ReactNode
  hasEn: boolean
  pinContent?: {
    zh: string
    en?: string | null
    translatorNote?: string | null
  }
}

function BiParagraphViewInner({
  blockId,
  zhNode,
  enNode,
  translatorNoteNode,
  hasEn,
  pinContent,
}: BiParagraphViewProps) {
  const { mode } = useBilingualMode()
  const { bilingualLayout } = useReaderPreferences()
  const annotationTapGuard = useOptionalAnnotationTapGuard()
  const glossaryCtx = useOptionalGlossary()
  const pinnedCtx = useOptionalBlockPin()
  const [expandedForMode, setExpandedForMode] = React.useState<BilingualMode | null>(null)
  if (expandedForMode !== null && expandedForMode !== mode) {
    setExpandedForMode(null)
  }
  const expanded = expandedForMode === mode
  const modeRef = React.useRef(mode)
  modeRef.current = mode
  const didMountExpandRef = React.useRef(false)
  const pinned = Boolean(blockId && pinnedCtx?.isPinned(blockId))
  const canPin = Boolean(blockId && pinnedCtx && pinContent)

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
    if (!didMountExpandRef.current) {
      didMountExpandRef.current = true
      return
    }
    window.dispatchEvent(new Event('lib:block-expanded'))
  }, [expanded])

  const canToggle = (mode === 'zh' || mode === 'en') && hasEn
  const englishFirst = mode === 'en' || mode === 'en-zh'
  const renderEnglishPrimary = englishFirst && hasEn && Boolean(enNode)
  const showSecondary = englishFirst
    ? mode === 'en-zh' || (mode === 'en' && expanded)
    : mode === 'zh-en' || (mode === 'zh' && expanded)
  const isSplitBilingual =
    bilingualLayout === 'split' &&
    hasEn &&
    Boolean(enNode) &&
    (mode === 'zh-en' || mode === 'en-zh')

  const handleMobileTap = (event: React.MouseEvent<HTMLDivElement>) => {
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

  const chineseBlock = (
    <div
      data-ann-block={blockId}
      data-ann-lang={blockId ? 'zh' : undefined}
      data-reader-prose={
        englishFirst ? (isSplitBilingual ? 'split-secondary' : 'secondary') : 'primary'
      }
      className={cn(
        englishFirst
          ? isSplitBilingual
            ? 'text-[15px] leading-[1.92] tracking-[0.005em] text-foreground/80 sm:text-[15.5px] [&_.bi-prose]:text-[15px] [&_.bi-prose]:leading-[1.92] [&_.bi-prose]:text-foreground/80 sm:[&_.bi-prose]:text-[15.5px] [&_.bi-prose_p]:leading-[1.92] [&_.bi-prose_p]:text-foreground/80 [&_.bi-prose_strong]:text-foreground [&_.bi-prose_em]:text-foreground'
            : 'text-sm leading-[1.8] text-muted-foreground [&_.bi-prose]:text-sm [&_.bi-prose]:text-muted-foreground [&_.bi-prose_p]:my-1 [&_.bi-prose_p]:text-sm [&_.bi-prose_p]:text-muted-foreground [&_.bi-prose_strong]:text-foreground [&_.bi-prose_em]:text-foreground'
          : 'text-[15.5px] leading-[1.95] tracking-[0.005em] text-foreground/95 sm:text-[16px]',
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
      data-reader-prose={
        englishFirst ? 'primary' : isSplitBilingual ? 'split-secondary' : 'secondary'
      }
      className={cn(
        englishFirst
          ? 'font-sans text-[15.5px] leading-[1.82] tracking-[-0.012em] text-foreground/95 sm:text-[16px] [&_.bi-prose]:text-foreground [&_.bi-prose_p]:leading-[1.82] [&_.bi-prose_p]:text-foreground'
          : isSplitBilingual
            ? 'font-sans text-[15px] leading-[1.88] tracking-[-0.01em] text-foreground/80 sm:text-[15.5px] [&_.bi-prose]:text-[15px] [&_.bi-prose]:leading-[1.88] [&_.bi-prose]:text-foreground/80 sm:[&_.bi-prose]:text-[15.5px] [&_.bi-prose_p]:leading-[1.88] [&_.bi-prose_p]:text-foreground/80 [&_.bi-prose_strong]:text-foreground [&_.bi-prose_em]:text-foreground'
            : 'font-sans text-sm leading-[1.75] tracking-[-0.01em] text-muted-foreground [&_.bi-prose]:text-sm [&_.bi-prose]:text-muted-foreground [&_.bi-prose_p]:my-1 [&_.bi-prose_p]:leading-[1.75] [&_.bi-prose_p]:text-sm [&_.bi-prose_p]:text-muted-foreground [&_.bi-prose_strong]:text-foreground [&_.bi-prose_em]:text-foreground',
        EMPHASIS_CLASS,
      )}
    >
      {enNode}
    </div>
  )

  const isListBlock = Boolean(pinContent?.zh && LIST_BLOCK_RE.test(pinContent.zh))

  return (
    <div
      data-block-id={blockId}
      className={cn(
        'group relative scroll-mt-28',
        isListBlock
          ? mode === 'en' || mode === 'zh'
            ? 'my-2.5'
            : 'my-3.5'
          : mode === 'en'
            ? 'my-4'
            : mode === 'zh'
              ? 'my-6'
              : 'my-7',
      )}
    >
      <div
        onClick={handleMobileTap}
        data-bilingual-split={isSplitBilingual ? 'true' : undefined}
        className={cn(
          'relative',
          canToggle && 'max-lg:cursor-pointer',
          isSplitBilingual && 'lg:grid lg:grid-cols-2 lg:items-start lg:gap-7',
        )}
      >
        {isSplitBilingual ? (
          <>
            <div className="min-w-0">
              {englishFirst ? englishBlock : chineseBlock}
            </div>
            <div
              data-bilingual-split-right="true"
              className="mt-1 min-w-0 lg:mt-0 lg:border-l lg:border-border/80 lg:pl-6"
            >
              <FootnoteSecondaryScope>
                {englishFirst ? chineseBlock : englishBlock}
              </FootnoteSecondaryScope>
            </div>
          </>
        ) : (
          <>
            {renderEnglishPrimary ? <div className="mb-1">{englishBlock}</div> : chineseBlock}
          </>
        )}

        {(canToggle || canPin) && (
          <div className="lib-print-hidden absolute right-full top-0.5 hidden flex-col gap-0.5 pr-2 lg:inline-flex">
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
                  'inline-flex h-[22px] w-[22px] items-center justify-center rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                  expanded
                    ? 'bg-primary/[0.09] text-primary opacity-100'
                    : 'text-muted-foreground/65 opacity-0 hover:bg-muted/70 hover:text-foreground group-hover:opacity-100 focus-visible:opacity-100',
                )}
              >
                <Languages aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.7} />
              </button>
            )}

            {canPin && blockId && pinnedCtx && pinContent && (
              <button
                type="button"
                onClick={() =>
                  pinnedCtx.togglePin({
                    blockId,
                    kind: 'paragraph',
                    label: '段落',
                    payload: {
                      kind: 'paragraph',
                      zh: pinContent.zh,
                      en: pinContent.en,
                      translatorNote: pinContent.translatorNote,
                    },
                  })
                }
                aria-pressed={pinned}
                aria-label={pinned ? '取消钉住段落' : '钉住段落以便对照'}
                title={pinned ? '取消钉住' : '钉住对照'}
                className={cn(
                  'inline-flex h-[22px] w-[22px] items-center justify-center rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                  pinned
                    ? 'bg-primary/[0.09] text-primary opacity-100'
                    : 'text-muted-foreground/65 opacity-0 hover:bg-muted/70 hover:text-primary group-hover:opacity-100 focus-visible:opacity-100',
                )}
              >
                <Pin aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.7} />
              </button>
            )}
          </div>
        )}
      </div>

      {enNode && !isSplitBilingual && (
        <div
          onClick={handleMobileTap}
          data-ann-collapsed={showSecondary ? undefined : 'true'}
          className={cn(
            'bi-collapse-transition grid transition-[grid-template-rows,opacity] duration-200 ease-out',
            canToggle && showSecondary && 'max-lg:cursor-pointer',
            showSecondary ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
          )}
        >
          <div className="overflow-hidden">
            <div className="mt-1">
              <FootnoteSecondaryScope>
                {englishFirst ? chineseBlock : englishBlock}
              </FootnoteSecondaryScope>
            </div>
          </div>
        </div>
      )}

      {translatorNoteNode && (
        <aside
          data-reader-prose="note"
          className="lib-plate mt-2.5 rounded-lg px-3.5 py-2 text-[13.5px] leading-[1.75] text-muted-foreground"
        >
          <span className="mr-1.5 text-xs font-medium text-foreground/80">
            译者注：
          </span>
          <div
            data-ann-block={blockId}
            data-ann-lang={blockId ? 'note' : undefined}
            className="inline [&_.bi-prose]:inline [&_.bi-prose>p]:inline [&_.bi-prose_code]:text-[0.85em]"
          >
            {translatorNoteNode}
          </div>
        </aside>
      )}
    </div>
  )
}

export const BiParagraphView = React.memo(BiParagraphViewInner)
