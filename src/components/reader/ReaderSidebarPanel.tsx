'use client'

import * as React from 'react'

import { AnnotationList } from '@/components/reader/AnnotationList'
import { useOptionalAnnotations } from '@/components/reader/AnnotationProvider'
import { useOptionalPinnedBlocks } from '@/components/reader/PinnedBlocksProvider'
import { PinnedReferenceList } from '@/components/reader/PinnedReferenceList'
import { ReaderSidebarControls } from '@/components/reader/ReaderSidebarControls'
import { TableOfContents } from '@/components/reader/TableOfContents'
import { cn } from '@/lib/utils'
import type { TocItem } from '@/types/cms'

interface ReaderSidebarPanelProps {
  toc: TocItem[]
  hasBilingual?: boolean
  className?: string
}

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect

function getSidebarTabStorageKey(scopeKey: string): string {
  return `lib-sidebar-tab:${scopeKey}`
}

export function ReaderSidebarPanel({
  toc,
  hasBilingual = true,
  className,
}: ReaderSidebarPanelProps) {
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
    return <TableOfContents items={toc} hasBilingual={hasBilingual} className={className} />
  }

  return (
    <aside className={cn('flex max-h-[calc(100vh-6.75rem)] flex-col', className)}>
      <div className="shrink-0">
        <ReaderSidebarControls hasBilingual={hasBilingual} />
      </div>

      <div className="mt-4 flex min-h-0 flex-1 flex-col">
        <div
          role="tablist"
          aria-label="侧栏视图切换"
          className="mb-3 flex shrink-0 items-center gap-4 border-b border-border/85 text-xs"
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
          <div className="lib-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
            <TableOfContents items={toc} bare />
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
