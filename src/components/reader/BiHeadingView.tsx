'use client'

import { Check, Hash, Languages } from 'lucide-react'
import * as React from 'react'

import {
  type BilingualMode,
  useBilingualMode,
} from '@/components/bilingual/BilingualProvider'
import { useOptionalAnnotations } from '@/components/reader/AnnotationProvider'
import { stripInlineMarkdown } from '@/lib/markdown'
import { cn } from '@/lib/utils'
import type { HeadingLevel } from '@/types/cms'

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

export function BiHeadingView({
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
  const annotationCtx = useOptionalAnnotations()
  const [expandedForMode, setExpandedForMode] = React.useState<BilingualMode | null>(null)
  if (expandedForMode !== null && expandedForMode !== mode) {
    setExpandedForMode(null)
  }
  const expanded = expandedForMode === mode
  const modeRef = React.useRef(mode)
  modeRef.current = mode
  const [copied, setCopied] = React.useState(false)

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
      ? 'pb-2 border-b border-border/70 text-[1.3rem] font-semibold tracking-tight sm:text-[1.45rem]'
      : level === 'h3'
        ? 'text-[1.125rem] font-semibold tracking-tight sm:text-[1.2rem]'
        : 'text-[1.02rem] font-semibold sm:text-[1.05rem]'

  const canToggle = (mode === 'zh' || mode === 'en') && Boolean(en)
  const englishFirst = mode === 'en' || mode === 'en-zh'
  const showSecondary = englishFirst
    ? mode === 'en-zh' || (mode === 'en' && expanded)
    : mode === 'zh-en' || (mode === 'zh' && expanded)
  const plainZh = stripInlineMarkdown(zh)
  const mainHeading = englishFirst ? enNode ?? en : zhNode ?? zh
  const secondaryHeading = englishFirst ? zhNode ?? zh : enNode ?? en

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
    toggleExpanded()
  }

  return (
    <div
      id={anchor}
      data-block-id={blockId}
      onClick={handleMobileTap}
      className={cn(
        'group scroll-mt-24',
        canToggle && 'cursor-pointer lg:cursor-auto',
        wrapperMarginClass,
        'first:mt-0 sm:first:mt-0',
      )}
    >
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
        {canToggle && (
          <button
            type="button"
            onClick={toggleExpanded}
            aria-expanded={expanded}
            aria-label={expanded ? '收起中文标题' : mode === 'en' ? '展开中文标题' : '展开英文标题'}
            title={expanded ? '收起中文标题' : mode === 'en' ? '展开中文标题' : '展开英文标题'}
            className={cn(
              'lib-print-hidden ml-auto hidden h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 lg:inline-flex',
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
