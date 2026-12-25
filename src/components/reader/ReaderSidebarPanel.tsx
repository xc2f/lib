'use client'

import { ChevronDown, ListTree } from 'lucide-react'
import * as React from 'react'

import {
  BilingualModeSwitcher,
  useBilingualMode,
} from '@/components/bilingual/BilingualProvider'
import { AnnotationList } from '@/components/reader/AnnotationList'
import { useOptionalAnnotations } from '@/components/reader/AnnotationProvider'
import { useOptionalPinnedBlocks } from '@/components/reader/PinnedBlocksProvider'
import { PinnedReferenceList } from '@/components/reader/PinnedReferenceList'
import { ReaderPreferencesControls } from '@/components/reader/ReaderPreferencesProvider'
import { TableOfContents } from '@/components/reader/TableOfContents'
import { stripInlineMarkdown } from '@/lib/markdown'
import { cn } from '@/lib/utils'
import type { TocItem } from '@/types/cms'

interface MobileReaderBarProps {
  toc: TocItem[]
  className?: string
}

export function MobileReaderBar({ toc, className }: MobileReaderBarProps) {
  const { mode } = useBilingualMode()
  const annotationCtx = useOptionalAnnotations()
  const [tocOpen, setTocOpen] = React.useState(false)

  const hasToc = toc.length > 0
  const showOriginal = mode === 'en' || mode === 'en-zh'
  const showBilingual = mode === 'en-zh' || mode === 'zh-en'
  const noteCount = annotationCtx?.annotations.length ?? 0
  const unlocked = annotationCtx?.unlocked ?? false

  return (
    <div
      className={cn(
        'overflow-hidden rounded-lg border border-border/75 bg-muted/20 text-xs',
        className,
      )}
    >
      <div className="flex items-center divide-x divide-border/60">
        {hasToc && (
          <button
            type="button"
            onClick={() => setTocOpen((prev) => !prev)}
            aria-expanded={tocOpen}
            className="flex min-h-10 flex-1 items-center justify-between gap-2 px-3 py-2 text-left font-medium text-foreground/85 transition-colors hover:bg-muted/35 hover:text-foreground"
          >
            <span className="inline-flex items-center gap-1.5">
              <ListTree className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1.7} />
              <span>目录</span>
            </span>
            <ChevronDown
              className={cn(
                'h-3.5 w-3.5 text-muted-foreground transition-transform duration-200',
                tocOpen && 'rotate-180',
              )}
              strokeWidth={1.75}
            />
          </button>
        )}

        {annotationCtx && (
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('lib:open-annotations-drawer'))}
            className={cn(
              'flex min-h-10 items-center justify-center gap-1.5 px-3.5 py-2 font-medium text-foreground/85 transition-colors hover:bg-muted/35 hover:text-foreground',
              hasToc ? 'shrink-0' : 'flex-1 justify-between',
            )}
          >
            <span className="inline-flex items-center gap-1.5">
              <span>笔记</span>
              {noteCount > 0 && (
                <span className="tabular-nums text-[11px] font-normal text-muted-foreground">
                  {noteCount}
                </span>
              )}
              {unlocked && (
                <span
                  className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                  aria-label="已解锁编辑"
                />
              )}
            </span>
          </button>
        )}
      </div>

      {hasToc && (
        <div
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-200 ease-out',
            tocOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
          )}
        >
          <div className="overflow-hidden">
            <ul className="lib-scrollbar max-h-[50vh] space-y-0.5 overflow-y-auto overscroll-contain border-t border-border/60 px-3 py-2.5 text-[13px]">
              {toc.map((item) => {
                const chineseTitle = stripInlineMarkdown(item.zh)
                const englishTitle = item.en?.trim()
                  ? stripInlineMarkdown(item.en)
                  : null
                const primaryTitle = showOriginal
                  ? englishTitle ?? chineseTitle
                  : chineseTitle
                const secondaryTitle = showBilingual
                  ? showOriginal
                    ? englishTitle
                      ? chineseTitle
                      : null
                    : englishTitle
                  : null

                return (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      onClick={() => setTocOpen(false)}
                      className={cn(
                        'block rounded-md py-1.5 text-muted-foreground transition-colors hover:text-foreground',
                        item.level === 'h3' && 'pl-3 text-[12.5px]',
                        item.level === 'h4' && 'pl-6 text-[12px]',
                      )}
                    >
                      <span className="block leading-snug">{primaryTitle}</span>
                      {secondaryTitle && (
                        <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground/75">
                          {secondaryTitle}
                        </span>
                      )}
                    </a>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}

interface ReaderSidebarPanelProps {
  toc: TocItem[]
  className?: string
}

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect

function getSidebarTabStorageKey(scopeKey: string): string {
  return `lib-sidebar-tab:${scopeKey}`
}

export function ReaderSidebarPanel({ toc, className }: ReaderSidebarPanelProps) {
  const annotationCtx = useOptionalAnnotations()
  const pinnedCtx = useOptionalPinnedBlocks()
  const hasToc = toc.length > 0
  const [activeTab, setActiveTabState] = React.useState<'toc' | 'notes' | 'pins'>(
    hasToc ? 'toc' : annotationCtx ? 'notes' : 'pins',
  )
  const restoredPinsTabRef = React.useRef(false)

  const noteCount = annotationCtx?.annotations.length ?? 0
  const pinCount = pinnedCtx?.items.length ?? 0
  const seriesScopeKey = pinnedCtx?.scope === 'series' ? pinnedCtx.scopeKey : null
  const floatingOpen = pinnedCtx?.floatingOpen ?? false

  const setActiveTab = React.useCallback(
    (next: 'toc' | 'notes' | 'pins') => {
      setActiveTabState(next)
      if (!seriesScopeKey) return
      try {
        if (next === 'pins') {
          window.sessionStorage.setItem(getSidebarTabStorageKey(seriesScopeKey), 'pins')
        } else {
          window.sessionStorage.removeItem(getSidebarTabStorageKey(seriesScopeKey))
        }
      } catch {
        // Ignore storage errors
      }
    },
    [seriesScopeKey],
  )

  // Keep the pinned sidebar tab open when switching chapters in the same series (unless floating panel is open)
  useIsomorphicLayoutEffect(() => {
    if (!seriesScopeKey || pinCount === 0 || restoredPinsTabRef.current) return
    restoredPinsTabRef.current = true
    if (floatingOpen) return
    try {
      if (window.sessionStorage.getItem(getSidebarTabStorageKey(seriesScopeKey)) === 'pins') {
        setActiveTabState('pins')
      }
    } catch {
      // Ignore storage errors
    }
  }, [seriesScopeKey, pinCount, floatingOpen])

  React.useEffect(() => {
    if (!pinnedCtx) return
    const onPinnedAdded = () => {
      setActiveTab('pins')
    }
    window.addEventListener('lib:pinned-added', onPinnedAdded)
    return () => window.removeEventListener('lib:pinned-added', onPinnedAdded)
  }, [pinnedCtx, setActiveTab])

  if (!annotationCtx && !pinnedCtx) {
    return <TableOfContents items={toc} variant="sidebar" className={className} />
  }

  return (
    <aside className={cn('flex max-h-[calc(100vh-7.5rem)] flex-col', className)}>
      <div className="shrink-0">
        <BilingualModeSwitcher variant="panel" />
        <ReaderPreferencesControls />
      </div>

      <div className="mt-4 flex min-h-0 flex-1 flex-col">
        <div
          role="tablist"
          aria-label="侧栏视图切换"
          className="mb-3 flex shrink-0 items-center gap-4 border-b border-border/60 text-xs"
        >
          {hasToc && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'toc'}
              onClick={() => setActiveTab('toc')}
              className={cn(
                '-mb-px inline-flex items-center border-b-[1.5px] pb-2 pt-0.5 font-medium transition-colors',
                activeTab === 'toc'
                  ? 'border-foreground text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              <span>目录</span>
            </button>
          )}

          {annotationCtx && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'notes'}
              onClick={() => setActiveTab('notes')}
              className={cn(
                '-mb-px inline-flex items-center gap-1 border-b-[1.5px] pb-2 pt-0.5 font-medium transition-colors',
                activeTab === 'notes'
                  ? 'border-foreground text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              <span>笔记</span>
              {noteCount > 0 && (
                <span
                  className={cn(
                    'tabular-nums text-[10.5px] font-normal',
                    activeTab === 'notes'
                      ? 'text-foreground/65'
                      : 'text-muted-foreground/70',
                  )}
                >
                  {noteCount}
                </span>
              )}
            </button>
          )}

          {pinnedCtx && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'pins'}
              onClick={() => setActiveTab('pins')}
              className={cn(
                '-mb-px inline-flex items-center gap-1 border-b-[1.5px] pb-2 pt-0.5 font-medium transition-colors',
                activeTab === 'pins'
                  ? 'border-foreground text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              <span>钉住</span>
              {pinCount > 0 && (
                <span
                  className={cn(
                    'tabular-nums text-[10.5px] font-normal',
                    activeTab === 'pins'
                      ? 'text-foreground/65'
                      : 'text-muted-foreground/70',
                  )}
                >
                  {pinCount}
                </span>
              )}
            </button>
          )}
        </div>

        {activeTab === 'toc' && hasToc ? (
          <div className="lib-scrollbar min-h-0 flex-1 overflow-y-auto pr-1">
            <TableOfContents items={toc} variant="sidebar" bare />
          </div>
        ) : activeTab === 'pins' && pinnedCtx ? (
          <PinnedReferenceList variant="sidebar" className="min-h-0 flex-1" />
        ) : (
          <AnnotationList className="min-h-0 flex-1" />
        )}
      </div>
    </aside>
  )
}
