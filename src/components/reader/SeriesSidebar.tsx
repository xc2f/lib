'use client'

import { ChevronDown, ChevronRight, Menu, X } from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'

import { cn } from '@/lib/utils'
import type { ChapterGroup, LibSeries } from '@/types/cms'

interface SeriesSidebarProps {
  series: LibSeries
  groups: ChapterGroup[]
  currentChapterSlug: string
}

function SidebarContent({
  series,
  groups,
  currentChapterSlug,
  onNavigate,
}: SeriesSidebarProps & { onNavigate?: () => void }) {
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({})

  const toggleGroup = (title: string) => {
    setCollapsed((prev) => ({ ...prev, [title]: !prev[title] }))
  }

  return (
    <div className="space-y-5">
      <div className="border-b border-border/70 pb-3">
        <Link
          href={`/series/${series.slug}`}
          onClick={onNavigate}
          className="line-clamp-2 text-sm font-semibold text-foreground hover:text-primary"
        >
          {series.title}
        </Link>
      </div>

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
}: SeriesSidebarProps) {
  const [mobileOpen, setMobileOpen] = React.useState(false)

  return (
    <>
      <div className="mb-4 flex items-center justify-between border-b border-border pb-3 lg:hidden">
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
              <span className="text-xs font-medium text-muted-foreground">章节目录</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="关闭目录"
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto pr-1">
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

      <aside className="hidden lg:block">
        <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto pr-4">
          <SidebarContent
            series={series}
            groups={groups}
            currentChapterSlug={currentChapterSlug}
          />
        </div>
      </aside>
    </>
  )
}
