'use client'

import { ChevronDown, ChevronRight, ChevronsLeft, Menu, X } from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'

import { cn } from '@/lib/utils'

export interface SidebarSeriesInfo {
  title: string
  slug: string
}

export interface SidebarChapterItem {
  id: number | string
  slug: string
  title: string
}

export interface SidebarChapterGroup {
  title: string
  chapters: SidebarChapterItem[]
}

interface SeriesSidebarProps {
  series: SidebarSeriesInfo
  groups: SidebarChapterGroup[]
  currentChapterSlug: string
  onCollapseDesktop?: () => void
  desktopCollapsed?: boolean
}

function SidebarContent({
  series,
  groups,
  currentChapterSlug,
  onNavigate,
  onCollapseDesktop,
}: SeriesSidebarProps & { onNavigate?: () => void }) {
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({})

  const toggleGroup = (title: string) => {
    setCollapsed((prev) => ({ ...prev, [title]: !prev[title] }))
  }

  return (
    <div className="space-y-5">
      {!onNavigate && <div className="flex items-center justify-between gap-2 border-b border-border/70 pb-3">
        <Link
          href={`/series/${series.slug}`}
          prefetch={false}
          onClick={onNavigate}
          className="line-clamp-2 text-sm font-semibold leading-snug text-foreground hover:text-primary"
        >
          {series.title}
        </Link>
        {onCollapseDesktop && (
          <button
            type="button"
            onClick={onCollapseDesktop}
            aria-label="收起章节目录"
            title="收起章节目录"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground/70 transition-colors hover:bg-muted/80 hover:text-foreground"
          >
            <ChevronsLeft className="h-3.5 w-3.5" strokeWidth={1.65} />
          </button>
        )}
      </div>}

      <nav aria-label="章节目录" className="space-y-4">
        {groups.map((group) => {
          const isCollapsed = Boolean(collapsed[group.title])
          const showGroupHeader = groups.length > 1 || group.title !== '全部章节'

          return (
            <div key={group.title} className="space-y-1">
              {showGroupHeader && (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.title)}
                  className="flex w-full items-center justify-between py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  <span className="truncate">{group.title}</span>
                  {isCollapsed ? (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                  )}
                </button>
              )}

              {!isCollapsed && (
                <ul className="space-y-0.5 border-l border-border/60 pl-2.5">
                  {group.chapters.map((chapter) => {
                    const active = chapter.slug === currentChapterSlug
                    return (
                      <li key={chapter.id}>
                        <Link
                          href={`/series/${series.slug}/${chapter.slug}`}
                          prefetch={false}
                          onClick={onNavigate}
                          className={cn(
                            'block rounded py-1.5 text-[13.5px] leading-snug transition-colors',
                            active
                              ? 'font-medium text-primary'
                              : 'text-muted-foreground hover:text-foreground',
                          )}
                        >
                          <span className="line-clamp-2">{chapter.title}</span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )
        })}
      </nav>
    </div>
  )
}

export function SeriesSidebar({
  series,
  groups,
  currentChapterSlug,
  onCollapseDesktop,
  desktopCollapsed = false,
}: SeriesSidebarProps) {
  const [mobileOpen, setMobileOpen] = React.useState(false)

  return (
    <>
      <div className="mb-1 flex items-center justify-between border-b border-border pb-2 lg:hidden">
        <span className="truncate text-xs font-medium text-foreground">
          {series.title}
        </span>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <Menu className="h-3.5 w-3.5" />
          <span>目录</span>
        </button>
      </div>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-border bg-background p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="truncate text-xs font-medium text-muted-foreground">{series.title}</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="关闭目录"
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="lib-scrollbar flex-1 overflow-y-auto pr-1">
              <SidebarContent
                series={series}
                groups={groups}
                currentChapterSlug={currentChapterSlug}
                onNavigate={() => setMobileOpen(false)}
              />
            </div>
          </div>
        </div>
      )}

      {!desktopCollapsed && (
        <aside className="hidden h-full lg:block">
          <div className="lib-scrollbar sticky top-[100px] max-h-[calc(100vh-7.5rem)] overflow-y-auto pr-3">
            <SidebarContent
              series={series}
              groups={groups}
              currentChapterSlug={currentChapterSlug}
              onCollapseDesktop={onCollapseDesktop}
            />
          </div>
        </aside>
      )}
    </>
  )
}
