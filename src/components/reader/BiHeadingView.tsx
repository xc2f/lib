'use client'

import { Check, Hash, Languages, Pin } from 'lucide-react'
import * as React from 'react'

import {
  type BilingualMode,
  useBilingualMode,
} from '@/components/bilingual/BilingualProvider'
import { useOptionalAnnotationTapGuard } from '@/components/reader/AnnotationProvider'
import { useOptionalBlockPin } from '@/components/reader/PinnedBlocksProvider'
import { stripInlineMarkdown } from '@/lib/markdown'
import { cn } from '@/lib/utils'
import type { HeadingLevel } from '@/types/cms'

const QUANTITY_WORD_AFTER_SINGLE_INT_RE =
  /^(?:[个种步项大条篇天年月日次倍位类层]|分钟|小时|秒|weeks?|days?|hours?|minutes?|years?|months?|things?|ways?|tips?|steps?|reasons?|lessons?|rules?|principles?|mistakes?|myths?|facts?|signs?|examples?|patterns?|tools?|libs?|libraries)\b/i

/**
 * Splits a leading academic section/appendix prefix (e.g. `1 引言`, `3.1 Mechanisms`,
 * `A.1 Appendix`, `附录 G 引擎指南`, `Appendix G Guide`) from a heading title while
 * avoiding false positives on dates (`2026 ...`) or quantity titles (`5 种方法`).
 */
export function splitHeadingNumber(
  text: string,
): { prefix: string; rest: string } | null {
  const trimmed = text.trim()

  const appendixMatch = trimmed.match(
    /^((?:附录|Appendix)\s*[A-Z](?:\.\d{1,2})?)\s+(.+)$/i,
  )
  if (appendixMatch) {
    return { prefix: appendixMatch[1]!, rest: appendixMatch[2]! }
  }

  const match = trimmed.match(/^((?:\d{1,2}(?:\.\d{1,2}){0,3}|[A-Z]\.\d{1,2})\.?)\s+(.+)$/)
  if (!match) return null

  const prefix = match[1]!
  const rest = match[2]!

  // For bare single integers without a dot (e.g. `5 种方法`, `3 ways`), guard against quantity phrases
  if (/^\d{1,2}$/.test(prefix) && QUANTITY_WORD_AFTER_SINGLE_INT_RE.test(rest)) {
    return null
  }

  return { prefix, rest }
}

interface BiHeadingViewProps {
  blockId?: string
  level: HeadingLevel
  zh: string
  en?: string | null
  zhNode?: React.ReactNode
  enNode?: React.ReactNode
  anchor: string
  followsHeading?: boolean
}

function BiHeadingViewInner({
  blockId,
  level,
  zh,
  en,
  zhNode,
  enNode,
  anchor,
  followsHeading = false,
}: BiHeadingViewProps) {
  const { mode } = useBilingualMode()
  const annotationTapGuard = useOptionalAnnotationTapGuard()
  const pinnedCtx = useOptionalBlockPin()
  const [expandedForMode, setExpandedForMode] = React.useState<BilingualMode | null>(null)
  if (expandedForMode !== null && expandedForMode !== mode) {
    setExpandedForMode(null)
  }
  const expanded = expandedForMode === mode
  const modeRef = React.useRef(mode)
  modeRef.current = mode
  const didMountExpandRef = React.useRef(false)
  const [copied, setCopied] = React.useState(false)
  const pinned = Boolean(blockId && pinnedCtx?.isPinned(blockId))
  const canPin = Boolean(blockId && pinnedCtx)

  const toggleExpanded = React.useCallback(() => {
    setExpandedForMode((prev) => (prev === modeRef.current ? null : modeRef.current))
  }, [])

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

  const Tag = level === 'h4' ? 'h4' : level === 'h3' ? 'h3' : 'h2'

  const wrapperMarginClass = followsHeading
    ? level === 'h2'
      ? 'mt-5 mb-4 sm:mt-6 sm:mb-5'
      : level === 'h3'
        ? 'mt-4 mb-2.5 sm:mt-5 sm:mb-3'
        : 'mt-3 mb-2 sm:mt-4'
    : level === 'h2'
      ? 'mt-11 mb-4 sm:mt-14 sm:mb-5'
      : level === 'h3'
        ? 'mt-8 mb-2.5 sm:mt-10 sm:mb-3'
        : 'mt-7 mb-2 sm:mt-8'

  const sizeClass =
    level === 'h2'
      ? 'font-serif pb-2.5 border-b border-border text-[1.35rem] font-semibold tracking-[-0.015em] sm:text-[1.52rem]'
      : level === 'h3'
        ? 'text-[1.125rem] font-semibold tracking-tight sm:text-[1.2rem]'
        : 'text-[1.02rem] font-semibold sm:text-[1.05rem]'

  const canToggle = (mode === 'zh' || mode === 'en') && Boolean(en)
  const englishFirst = mode === 'en' || mode === 'en-zh'
  const renderEnglishPrimary = englishFirst && Boolean(enNode ?? en)
  const showSecondary = englishFirst
    ? mode === 'en-zh' || (mode === 'en' && expanded)
    : mode === 'zh-en' || (mode === 'zh' && expanded)
  const plainZh = stripInlineMarkdown(zh)
  const mainHeading = renderEnglishPrimary ? enNode ?? en : zhNode ?? zh
  const secondaryHeading = englishFirst ? zhNode ?? zh : enNode ?? en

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
    toggleExpanded()
  }

  return (
    <div
      id={anchor}
      data-block-id={blockId}
      onClick={handleMobileTap}
      className={cn(
        'group relative scroll-mt-24',
        canToggle && 'cursor-pointer lg:cursor-auto',
        wrapperMarginClass,
        'first:mt-0 sm:first:mt-0',
      )}
    >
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
                    ? '收起中文标题'
                    : '展开中文标题'
                  : expanded
                    ? '收起原文标题'
                    : '展开原文标题'
              }
              title={
                mode === 'en'
                  ? expanded
                    ? '收起中文标题'
                    : '展开中文标题'
                  : expanded
                    ? '收起原文标题'
                    : '展开原文标题'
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

          {canPin && blockId && pinnedCtx && (
            <button
              type="button"
              onClick={() =>
                pinnedCtx.togglePin({
                  blockId,
                  kind: 'heading',
                  label: '小节',
                  payload: {
                    kind: 'heading',
                    level,
                    zh,
                    en,
                  },
                })
              }
              aria-pressed={pinned}
              aria-label={pinned ? '取消钉住标题' : '钉住标题以便对照'}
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

      <Tag
        data-reader-heading={level}
        className={cn('relative flex items-baseline gap-2 text-foreground', sizeClass)}
      >
        <span
          data-ann-block={blockId}
          data-ann-lang={blockId ? (englishFirst ? 'en' : 'zh') : undefined}
        >
          {mainHeading}
        </span>
        <a
          href={`#${anchor}`}
          onClick={handleCopyAnchor}
          aria-label={`复制章节「${plainZh}」链接`}
          title={copied ? '已复制小节链接' : '复制小节链接'}
          className={cn(
            'lib-print-hidden inline-flex items-center transition-colors',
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
      </Tag>

      {en && (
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

export const BiHeadingView = React.memo(BiHeadingViewInner)
