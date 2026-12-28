'use client'

import {
  ArrowRight,
  Download,
  Loader2,
  Lock,
  LockOpen,
  Trash2,
} from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'

import { EmptyState } from '@/components/cards/EmptyState'
import { InlineMarkdown } from '@/components/reader/InlineMarkdown'
import { ChapterLastReadBadge } from '@/components/reader/SeriesReadingProgress'
import {
  ANNOTATION_LANG_LABELS,
  formatSeriesAnnotationsAsMarkdown,
  getAnnotationColorMeta,
  PRIVATE_BAR_STRIPE_STYLE,
} from '@/lib/annotations'
import { stripInlineMarkdown } from '@/lib/markdown'
import { cn } from '@/lib/utils'
import type { LibAnnotation } from '@/types/cms'

export interface SeriesDirectoryChapterItem {
  id: number | string
  slug: string
  title: string
  number: number
  originalTitle?: string | null
  originalOnly?: boolean
  readingTime?: number | null
  tldr?: string | null
}

export interface SeriesDirectoryGroup {
  title: string
  anchorId: string
  chapters: SeriesDirectoryChapterItem[]
}

interface SeriesDirectoryWorkspaceProps {
  seriesSlug: string
  seriesTitle: string
  groups: SeriesDirectoryGroup[]
  hasMultipleGroups: boolean
  initialAnnotations: LibAnnotation[]
}

export function SeriesDirectoryWorkspace({
  seriesSlug,
  seriesTitle,
  groups,
  hasMultipleGroups,
  initialAnnotations,
}: SeriesDirectoryWorkspaceProps) {
  const [activeTab, setActiveTabState] = React.useState<'chapters' | 'notes'>('chapters')
  const [annotations, setAnnotations] = React.useState<LibAnnotation[]>(initialAnnotations)
  const [notesFilter, setNotesFilter] = React.useState<'all' | 'noted'>('all')
  const [unlocked, setUnlocked] = React.useState(false)
  const [configured, setConfigured] = React.useState(true)
  const [unlockOpen, setUnlockOpen] = React.useState(false)
  const [passcode, setPasscode] = React.useState('')
  const [unlockError, setUnlockError] = React.useState<string | null>(null)
  const [unlocking, setUnlocking] = React.useState(false)
  const [locking, setLocking] = React.useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null)
  const [deletingId, setDeletingId] = React.useState<string | null>(null)
  const confirmTimerRef = React.useRef<number | null>(null)

  React.useEffect(() => {
    setAnnotations(initialAnnotations)
  }, [initialAnnotations, seriesSlug])

  React.useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current)
      }
    }
  }, [])

  // Restore ?tab=notes on initial mount
  React.useEffect(() => {
    if (typeof window === 'undefined') return
    const tab = new URLSearchParams(window.location.search).get('tab')
    if (tab === 'notes') {
      setActiveTabState('notes')
    }
  }, [])

  const setActiveTab = React.useCallback((next: 'chapters' | 'notes') => {
    setActiveTabState(next)
    if (typeof window === 'undefined') return
    const searchParams = new URLSearchParams(window.location.search)
    if (next === 'notes') {
      searchParams.set('tab', 'notes')
    } else {
      searchParams.delete('tab')
    }
    const nextSearch = searchParams.toString()
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`
    window.history.replaceState(window.history.state, '', nextUrl)
  }, [])

  const fetchSeriesAnnotations = React.useCallback(async () => {
    try {
      const res = await fetch(
        `/api/annotations?seriesSlug=${encodeURIComponent(seriesSlug)}`,
        { cache: 'no-store' },
      )
      if (!res.ok) return
      const data = (await res.json()) as { docs?: LibAnnotation[] }
      if (Array.isArray(data.docs)) {
        setAnnotations(data.docs)
      }
    } catch {
      // Keep current state on network failure
    }
  }, [seriesSlug])

  // Sync unlock session on mount only when hint cookie is present so anonymous visitors skip uncached auth call
  React.useEffect(() => {
    if (
      typeof document === 'undefined' ||
      !/(?:^|;\s*)lib_ann_unlocked=1(?:;|$)/.test(document.cookie)
    ) {
      return
    }
    let cancelled = false
    fetch('/api/annotations/auth', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { unlocked?: boolean; configured?: boolean } | null) => {
        if (cancelled || !data) return
        const isUnlocked = Boolean(data.unlocked)
        setUnlocked(isUnlocked)
        setConfigured(data.configured !== false)
        if (isUnlocked) {
          void fetchSeriesAnnotations()
        }
      })
      .catch(() => {
        // Ignore auth check failures
      })
    return () => {
      cancelled = true
    }
  }, [fetchSeriesAnnotations])

  const handleUnlockSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!passcode.trim() || unlocking) return
    setUnlocking(true)
    setUnlockError(null)
    try {
      const res = await fetch('/api/annotations/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        unlocked?: boolean
        error?: string
      }
      if (!res.ok || !data.unlocked) {
        setUnlockError(data.error || '口令错误')
      } else {
        setUnlocked(true)
        setPasscode('')
        setUnlockOpen(false)
        await fetchSeriesAnnotations()
      }
    } catch {
      setUnlockError('网络错误，请稍后重试')
    } finally {
      setUnlocking(false)
    }
  }

  const handleLock = async () => {
    if (locking) return
    setLocking(true)
    try {
      await fetch('/api/annotations/auth', { method: 'DELETE' })
    } finally {
      setUnlocked(false)
      setAnnotations((prev) => prev.filter((item) => item.visibility === 'public'))
      setLocking(false)
    }
  }

  const handleDeleteClick = async (id: string) => {
    if (deletingId) return
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id)
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current)
      }
      confirmTimerRef.current = window.setTimeout(() => {
        setConfirmDeleteId(null)
        confirmTimerRef.current = null
      }, 3000)
      return
    }
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current)
      confirmTimerRef.current = null
    }
    setConfirmDeleteId(null)
    setDeletingId(id)
    try {
      const res = await fetch(`/api/annotations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      if (res.ok) {
        setAnnotations((prev) => prev.filter((item) => item.id !== id))
      }
    } finally {
      setDeletingId((prev) => (prev === id ? null : prev))
    }
  }

  const flatChapters = React.useMemo(
    () => groups.flatMap((group) => group.chapters),
    [groups],
  )

  const countByChapterSlug = React.useMemo(() => {
    const map = new Map<string, number>()
    for (const item of annotations) {
      map.set(item.entrySlug, (map.get(item.entrySlug) ?? 0) + 1)
    }
    return map
  }, [annotations])

  const notedCount = React.useMemo(
    () => annotations.filter((item) => item.note.trim().length > 0).length,
    [annotations],
  )

  const effectiveFilter =
    notesFilter === 'noted' && notedCount > 0 && notedCount < annotations.length
      ? 'noted'
      : 'all'

  const allAnnotatedChapters = React.useMemo(() => {
    const bySlug = new Map<string, LibAnnotation[]>()
    for (const item of annotations) {
      const list = bySlug.get(item.entrySlug)
      if (list) {
        list.push(item)
      } else {
        bySlug.set(item.entrySlug, [item])
      }
    }

    return flatChapters
      .map((chapter) => ({
        chapter,
        items: bySlug.get(chapter.slug) ?? [],
      }))
      .filter((entry) => entry.items.length > 0)
  }, [annotations, flatChapters])

  const visibleAnnotatedChapters = React.useMemo(() => {
    if (effectiveFilter === 'all') return allAnnotatedChapters
    return allAnnotatedChapters
      .map((entry) => ({
        chapter: entry.chapter,
        items: entry.items.filter((item) => item.note.trim().length > 0),
      }))
      .filter((entry) => entry.items.length > 0)
  }, [allAnnotatedChapters, effectiveFilter])

  const handleExportMarkdown = () => {
    if (annotations.length === 0 || allAnnotatedChapters.length === 0) return
    const origin = typeof window !== 'undefined' ? window.location.origin : ''
    const seriesUrl = origin ? `${origin}/series/${seriesSlug}` : ''
    const md = formatSeriesAnnotationsAsMarkdown(
      seriesTitle,
      seriesUrl,
      allAnnotatedChapters.map(({ chapter, items }) => ({
        slug: chapter.slug,
        title: `${String(chapter.number).padStart(2, '0')} · ${chapter.title}`,
        url: origin ? `${origin}/series/${seriesSlug}/${chapter.slug}` : undefined,
        annotations: items,
      })),
    )
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${seriesSlug}-notes.md`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-12">
      <aside className="h-full">
        <div className="lib-scrollbar -mx-2 space-y-4 lg:sticky lg:top-[100px] lg:max-h-[calc(100vh-7.5rem)] lg:overflow-y-auto lg:overflow-x-hidden">
          <div className="mx-2">
            <div
              role="tablist"
              aria-label="专题视图切换"
              className="flex items-center gap-5 border-b border-border/70 text-[13.5px]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'chapters'}
                onClick={() => setActiveTab('chapters')}
                className={cn(
                  '-mb-px inline-flex items-center border-b-[1.5px] pb-2.5 pt-0.5 font-medium transition-colors',
                  activeTab === 'chapters'
                    ? 'border-foreground text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                <span>目录</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'notes'}
                onClick={() => setActiveTab('notes')}
                className={cn(
                  '-mb-px inline-flex items-center gap-1.5 border-b-[1.5px] pb-2.5 pt-0.5 font-medium transition-colors',
                  activeTab === 'notes'
                    ? 'border-foreground text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                <span>笔记</span>
                {annotations.length > 0 && (
                  <span
                    className={cn(
                      'font-mono text-[11px] font-normal tabular-nums',
                      activeTab === 'notes'
                        ? 'text-foreground/65'
                        : 'text-muted-foreground/70',
                    )}
                  >
                    {annotations.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          {activeTab === 'chapters' && hasMultipleGroups && (
            <nav aria-label="章节分组导航" className="hidden space-y-1 lg:block">
              {groups.map((group) => (
                <a
                  key={group.anchorId}
                  href={`#${group.anchorId}`}
                  className="group flex items-baseline justify-between gap-3 rounded-md px-2 py-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
                >
                  <span className="truncate">{group.title}</span>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground/65 group-hover:text-muted-foreground">
                    {group.chapters.length}
                  </span>
                </a>
              ))}
            </nav>
          )}

          {activeTab === 'notes' && (
            <div className="space-y-3.5">
              {notedCount > 0 && notedCount < annotations.length && (
                <div className="mx-2 inline-flex items-center gap-1 rounded-md bg-muted/45 p-0.5 text-[11.5px]">
                  <button
                    type="button"
                    onClick={() => setNotesFilter('all')}
                    className={cn(
                      'rounded px-2 py-0.5 transition-colors',
                      effectiveFilter === 'all'
                        ? 'bg-background font-medium text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    全部 {annotations.length}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotesFilter('noted')}
                    className={cn(
                      'rounded px-2 py-0.5 transition-colors',
                      effectiveFilter === 'noted'
                        ? 'bg-background font-medium text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    含批注 {notedCount}
                  </button>
                </div>
              )}

              {visibleAnnotatedChapters.length > 0 && (
                <nav aria-label="笔记章节导航" className="hidden space-y-0.5 lg:block">
                  {visibleAnnotatedChapters.map(({ chapter, items }) => (
                    <a
                      key={chapter.id}
                      href={`#notes-ch-${chapter.slug}`}
                      className="group flex items-baseline justify-between gap-2.5 rounded-md px-2 py-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
                    >
                      <span className="flex min-w-0 items-baseline gap-1.5">
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground/60">
                          {String(chapter.number).padStart(2, '0')}
                        </span>
                        <span className="truncate">{chapter.title}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground/65 group-hover:text-muted-foreground">
                        {items.length}
                      </span>
                    </a>
                  ))}
                </nav>
              )}

              <div className="mx-2 space-y-2.5 lg:border-t lg:border-border/60 lg:pt-3">
                {unlockOpen && !unlocked && (
                  <form
                    onSubmit={handleUnlockSubmit}
                    className="space-y-2 rounded-lg border border-border/80 bg-muted/30 p-2.5"
                  >
                    <input
                      type="password"
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      placeholder="输入编辑口令"
                      autoFocus
                      className="w-full rounded-md border border-border/80 bg-background px-2 py-1 text-xs text-foreground placeholder:text-muted-foreground/70 focus:border-primary/60 focus:outline-none"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-[11px] text-red-600 dark:text-red-400">
                        {unlockError ?? ''}
                      </p>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setUnlockOpen(false)
                            setUnlockError(null)
                          }}
                          className="rounded px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground"
                        >
                          取消
                        </button>
                        <button
                          type="submit"
                          disabled={unlocking}
                          className="rounded bg-foreground px-2.5 py-0.5 text-[11px] font-medium text-background disabled:opacity-50"
                        >
                          {unlocking ? '验证中...' : '解锁'}
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <button
                    type="button"
                    disabled={annotations.length === 0}
                    onClick={handleExportMarkdown}
                    className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
                  >
                    <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>导出 Markdown</span>
                  </button>

                  {configured && (
                    unlocked ? (
                      <button
                        type="button"
                        disabled={locking}
                        onClick={() => void handleLock()}
                        title="当前处于编辑态，点击锁定"
                        aria-busy={locking}
                        className="inline-flex items-center gap-1 text-emerald-700 transition-colors hover:text-foreground disabled:opacity-60 dark:text-emerald-400"
                      >
                        {locking ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
                            <span>锁定中</span>
                          </>
                        ) : (
                          <>
                            <LockOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span>已解锁</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setUnlockOpen((prev) => !prev)}
                        title="解锁查看与管理私有笔记"
                        aria-label="解锁查看与管理私有笔记"
                        className="inline-flex items-center gap-1 text-muted-foreground/75 transition-colors hover:text-foreground"
                      >
                        <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>

      <section className="min-w-0">
        {activeTab === 'chapters' ? (
          groups.length > 0 ? (
            <div className="space-y-10">
              {groups.map((group) => {
                const showGroupHeader = hasMultipleGroups || group.title !== '全部章节'
                return (
                  <div
                    key={group.anchorId}
                    id={group.anchorId}
                    className="scroll-mt-[100px]"
                  >
                    {showGroupHeader && (
                      <div className="flex items-baseline justify-between gap-4 border-b border-border/80 pb-2.5">
                        <h3 className="font-serif text-[16px] font-semibold tracking-[-0.015em] text-foreground">
                          {group.title}
                        </h3>
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground/75">
                          {group.chapters.length} 篇
                        </span>
                      </div>
                    )}

                    <ol
                      className={
                        showGroupHeader
                          ? 'divide-y divide-border/70'
                          : 'divide-y divide-border/70 border-t border-border/70'
                      }
                    >
                      {group.chapters.map((chapter) => {
                        const chapterNoteCount = countByChapterSlug.get(chapter.slug) ?? 0
                        return (
                          <li key={chapter.id}>
                            <Link
                              href={`/series/${seriesSlug}/${chapter.slug}`}
                              prefetch={false}
                              className="group -mx-3 flex items-start gap-4 rounded-xl px-3 py-3.5 transition-colors hover:bg-card/85"
                            >
                              <span className="w-6 shrink-0 pt-[3px] font-mono text-xs tabular-nums text-muted-foreground/70 transition-colors group-hover:text-muted-foreground">
                                {String(chapter.number).padStart(2, '0')}
                              </span>

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                                  <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5 sm:flex-nowrap">
                                    <span className="min-w-0 shrink text-[15px] font-medium leading-snug text-foreground transition-colors group-hover:text-primary sm:truncate">
                                      {chapter.title}
                                    </span>
                                    {chapter.originalOnly && (
                                      <span className="inline-flex shrink-0 items-center self-center rounded-[5px] bg-muted/85 px-1.5 py-[3px] text-[10.5px] font-medium leading-none text-muted-foreground ring-1 ring-inset ring-border/90 dark:bg-muted/70">
                                        原文
                                      </span>
                                    )}
                                    {chapter.originalTitle && (
                                      <span className="min-w-0 shrink-[999] truncate text-xs font-normal text-muted-foreground/65">
                                        {chapter.originalTitle}
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs tabular-nums text-muted-foreground/75">
                                    <ChapterLastReadBadge chapterSlug={chapter.slug} />
                                    {chapterNoteCount > 0 && (
                                      <span className="whitespace-nowrap">
                                        {chapterNoteCount} 笔记
                                      </span>
                                    )}
                                    {chapterNoteCount > 0 && chapter.readingTime ? (
                                      <span className="text-muted-foreground/40" aria-hidden="true">
                                        ·
                                      </span>
                                    ) : null}
                                    {chapter.readingTime ? (
                                      <span className="whitespace-nowrap">
                                        {chapter.readingTime} 分钟
                                      </span>
                                    ) : null}
                                  </div>
                                </div>

                                {chapter.tldr && (
                                  <p className="mt-1 text-[12.5px] leading-[1.6] text-muted-foreground/80">
                                    {stripInlineMarkdown(chapter.tldr)}
                                  </p>
                                )}
                              </div>
                            </Link>
                          </li>
                        )
                      })}
                    </ol>
                  </div>
                )
              })}
            </div>
          ) : (
            <EmptyState
              title="本专题暂无已发布章节"
              description="章节发布后会自动按顺序显示在目录中。"
            />
          )
        ) : annotations.length === 0 ? (
          <EmptyState
            title={unlocked ? '本专题暂无划线笔记' : '本专题暂无公开划线笔记'}
            description={
              unlocked
                ? '在任意章节选中正文即可划线或批注，笔记将汇集于此。'
                : '各章节公开笔记会汇集于此，解锁后可查看私有笔记。'
            }
          />
        ) : (
          <div className="space-y-8">
            {visibleAnnotatedChapters.map(({ chapter, items }) => (
              <div
                key={chapter.id}
                id={`notes-ch-${chapter.slug}`}
                className="scroll-mt-[100px]"
              >
                <div className="flex items-baseline justify-between gap-4 border-b border-border/75 pb-2.5">
                  <Link
                    href={`/series/${seriesSlug}/${chapter.slug}`}
                    prefetch={false}
                    className="group flex min-w-0 items-baseline gap-2.5"
                  >
                    <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground/70">
                      {String(chapter.number).padStart(2, '0')}
                    </span>
                    <h3 className="truncate font-serif text-[16px] font-semibold tracking-[-0.015em] text-foreground transition-colors group-hover:text-primary">
                      {chapter.title}
                    </h3>
                  </Link>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground/75">
                    {items.length} 条
                  </span>
                </div>

                <ul className="divide-y divide-border/65">
                  {items.map((item) => {
                    const colorMeta = getAnnotationColorMeta(item.color)
                    const hasNote = item.note.trim().length > 0
                    const showLangBadge = item.anchor.lang === 'note'
                    const isPrivate = item.visibility === 'private'
                    const locateHref = `/series/${seriesSlug}/${chapter.slug}?locateAnnotation=${encodeURIComponent(item.id)}`

                    return (
                      <li key={item.id}>
                        <div className="group -mx-3 flex items-start justify-between gap-4 rounded-xl px-3 py-3.5 transition-colors hover:bg-card/85">
                          <div className="flex min-w-0 flex-1 items-stretch gap-3">
                            <span
                              className={cn(
                                'my-[3px] shrink-0 rounded-full',
                                isPrivate
                                  ? cn('w-[3px]', colorMeta.softBgClass, colorMeta.barTextClass)
                                  : cn('w-[2.5px]', colorMeta.barClass),
                              )}
                              style={isPrivate ? PRIVATE_BAR_STRIPE_STYLE : undefined}
                              title={isPrivate ? '私有笔记' : undefined}
                              aria-hidden="true"
                            />
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <p
                                className={cn(
                                  'whitespace-pre-wrap break-words leading-[1.7]',
                                  hasNote
                                    ? 'text-[13px] text-muted-foreground/85'
                                    : 'text-[14px] text-foreground/90',
                                )}
                              >
                                {item.anchor.exact}
                              </p>

                              {hasNote && (
                                <InlineMarkdown
                                  content={item.note}
                                  className="break-words [overflow-wrap:anywhere] text-[14px] leading-[1.75] text-foreground/95 [&_.bi-prose]:text-[14px] [&_.bi-prose_p]:my-1.5 [&_.bi-prose_p:first-child]:mt-0 [&_.bi-prose_p:last-child]:mb-0"
                                />
                              )}

                              {showLangBadge && (
                                <div className="flex items-center gap-2 pt-0.5">
                                  <span className="lib-meta-tag">
                                    {ANNOTATION_LANG_LABELS[item.anchor.lang]}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div
                            className={cn(
                              'flex shrink-0 items-center gap-0.5 transition-opacity duration-150',
                              confirmDeleteId === item.id || deletingId === item.id
                                ? 'opacity-100'
                                : 'opacity-75 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100',
                            )}
                          >
                            {unlocked && (
                              <button
                                type="button"
                                disabled={deletingId !== null}
                                onClick={() => void handleDeleteClick(item.id)}
                                title={
                                  confirmDeleteId === item.id
                                    ? '再次点击确认删除'
                                    : '删除笔记'
                                }
                                aria-label={
                                  confirmDeleteId === item.id
                                    ? '确认删除笔记'
                                    : '删除笔记'
                                }
                                aria-busy={deletingId === item.id}
                                className={cn(
                                  'inline-flex h-6 items-center justify-center gap-1 whitespace-nowrap rounded-md transition-colors disabled:opacity-60',
                                  confirmDeleteId === item.id || deletingId === item.id
                                    ? 'bg-red-500/15 px-2 text-[11px] font-medium text-red-600 hover:bg-red-500/25 dark:text-red-400'
                                    : 'w-6 text-muted-foreground hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400',
                                )}
                              >
                                {deletingId === item.id ? (
                                  <>
                                    <Loader2 className="h-3 w-3 animate-spin" strokeWidth={2.2} />
                                    <span>删除中</span>
                                  </>
                                ) : confirmDeleteId === item.id ? (
                                  <span>确认删除</span>
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.7} />
                                )}
                              </button>
                            )}

                            <Link
                              href={locateHref}
                              prefetch={false}
                              title="定位原文"
                              aria-label="定位原文"
                              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/80 hover:text-primary"
                            >
                              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </Link>
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
