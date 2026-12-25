'use client'

import { Download, Loader2, Lock, LockOpen, Trash2 } from 'lucide-react'
import * as React from 'react'

import { useAnnotations } from '@/components/reader/AnnotationProvider'
import { InlineMarkdown } from '@/components/reader/InlineMarkdown'
import {
  ANNOTATION_LANG_LABELS,
  formatAnnotationsAsMarkdown,
  getAnnotationColorMeta,
  PRIVATE_BAR_STRIPE_STYLE,
} from '@/lib/annotations'
import { cn } from '@/lib/utils'
import type { LibAnnotation } from '@/types/cms'

function wrapInlineCode(code: string): string {
  const compact = code.replace(/\s+/g, ' ').trim()
  if (!compact) return ''
  const truncated = compact.length > 48 ? `${compact.slice(0, 48)}…` : compact
  const ticks = truncated.match(/`+/g)
  const maxTicks = ticks ? Math.max(...ticks.map((m) => m.length)) : 0
  const fence = '`'.repeat(maxTicks + 1)
  const needsPad = truncated.startsWith('`') || truncated.endsWith('`')
  return needsPad ? `${fence} ${truncated} ${fence}` : `${fence}${truncated}${fence}`
}

/**
 * Flatten block-level Markdown into a compact single-paragraph inline preview
 * while preserving inline code, emphasis, and KaTeX math ($...$ / $$...$$).
 */
function toInlineNotePreview(raw: string): string {
  const codePlaceholders: string[] = []
  let text = raw.replace(/```[^\n]*\n?([\s\S]*?)```/g, (_match, body: string) => {
    const inlineCode = wrapInlineCode(body)
    if (!inlineCode) return ' '
    const token = `\uE000CODE${codePlaceholders.length}\uE001`
    codePlaceholders.push(inlineCode)
    return ` ${token} `
  })

  text = text.replace(/(`+)([^`\n]+?)\1/g, (match) => {
    const token = `\uE000CODE${codePlaceholders.length}\uE001`
    codePlaceholders.push(match)
    return token
  })

  const mathPlaceholders: string[] = []
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, (_match, expr: string) => {
    const compact = expr.replace(/\s+/g, ' ').trim()
    if (!compact) return ' '
    const token = `\uE000MATH${mathPlaceholders.length}\uE001`
    mathPlaceholders.push(`$${compact}$`)
    return ` ${token} `
  })

  text = text.replace(/\$([^$\n]+?)\$/g, (match) => {
    const token = `\uE000MATH${mathPlaceholders.length}\uE001`
    mathPlaceholders.push(match)
    return token
  })

  text = text
    .replace(/^\s*[-*_]{3,}\s*$/gm, '')
    .replace(/^\s*\|?[\s:-]+(?:\|[\s:-]+)+\|?\s*$/gm, '')
    .replace(/^\s*\|(.*)\|\s*$/gm, (_m, cells: string) =>
      cells
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean)
        .join(' · '),
    )
    .replace(/^\s{0,3}(?:>+\s?|#{1,6}\s+|(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?)/gm, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, (_m, alt: string) => alt.trim() || '[图片]')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()

  text = text.replace(
    /\uE000MATH(\d+)\uE001/g,
    (_m, idx: string) => mathPlaceholders[Number(idx)] ?? '',
  )
  text = text.replace(
    /\uE000CODE(\d+)\uE001/g,
    (_m, idx: string) => codePlaceholders[Number(idx)] ?? '',
  )

  return text
}

interface AnnotationListProps {
  onNavigate?: () => void
  className?: string
}

export function AnnotationList({ onNavigate, className }: AnnotationListProps) {
  const {
    entrySlug,
    entryTitle,
    annotations,
    orphanedIds,
    unlocked,
    configured,
    unlock,
    lock,
    deleteAnnotation,
    scrollToAnnotation,
  } = useAnnotations()

  const [unlockOpen, setUnlockOpen] = React.useState(false)
  const [passcode, setPasscode] = React.useState('')
  const [unlockError, setUnlockError] = React.useState<string | null>(null)
  const [unlocking, setUnlocking] = React.useState(false)
  const [locking, setLocking] = React.useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null)
  const [deletingId, setDeletingId] = React.useState<string | null>(null)
  const confirmTimerRef = React.useRef<number | null>(null)

  React.useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current)
      }
    }
  }, [])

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
      await deleteAnnotation(id)
    } finally {
      setDeletingId((prev) => (prev === id ? null : prev))
    }
  }

  const activeItems = React.useMemo(
    () => annotations.filter((item) => !orphanedIds.has(item.id)),
    [annotations, orphanedIds],
  )
  const orphanedItems = React.useMemo(
    () => annotations.filter((item) => orphanedIds.has(item.id)),
    [annotations, orphanedIds],
  )

  const handleUnlockSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!passcode.trim() || unlocking) return
    setUnlocking(true)
    setUnlockError(null)
    const result = await unlock(passcode)
    setUnlocking(false)
    if (result.ok) {
      setPasscode('')
      setUnlockOpen(false)
    } else {
      setUnlockError(result.error || '口令错误')
    }
  }

  const handleLock = async () => {
    if (locking) return
    setLocking(true)
    try {
      await lock()
    } finally {
      setLocking(false)
    }
  }

  const handleExportMarkdown = () => {
    if (annotations.length === 0) return
    const pageUrl = typeof window !== 'undefined' ? window.location.href : ''
    const md = formatAnnotationsAsMarkdown(entryTitle, pageUrl, annotations)
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${entrySlug}-notes.md`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  const handleSelectItem = (item: LibAnnotation, isOrphaned: boolean) => {
    if (isOrphaned) return
    const openPopover = item.note.trim().length > 0
    if (onNavigate) {
      onNavigate()
      window.requestAnimationFrame(() => {
        scrollToAnnotation(item, { openPopover })
      })
      return
    }
    scrollToAnnotation(item, { openPopover })
  }

  const renderItem = (item: LibAnnotation, isOrphaned: boolean) => {
    const colorMeta = getAnnotationColorMeta(item.color)
    const hasNote = item.note.trim().length > 0
    const notePreview = hasNote ? toInlineNotePreview(item.note) : ''
    const showLangBadge = item.anchor.lang === 'note'

    return (
      <li key={item.id} className="group relative">
        <div
          role={isOrphaned ? undefined : 'button'}
          tabIndex={isOrphaned ? undefined : 0}
          onClick={() => handleSelectItem(item, isOrphaned)}
          onKeyDown={(e) => {
            if (isOrphaned) return
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              handleSelectItem(item, isOrphaned)
            }
          }}
          className={cn(
            'relative rounded-lg px-2 py-2 transition-colors',
            !isOrphaned && 'cursor-pointer hover:bg-muted/55',
          )}
        >
          <div className="flex items-stretch gap-2.5">
            <span
              className={cn(
                'my-0.5 shrink-0 rounded-full',
                item.visibility === 'private'
                  ? cn('w-[3px]', colorMeta.softBgClass, colorMeta.barTextClass)
                  : cn('w-[2.5px]', colorMeta.barClass),
              )}
              style={item.visibility === 'private' ? PRIVATE_BAR_STRIPE_STYLE : undefined}
              title={item.visibility === 'private' ? '私有笔记' : undefined}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-start gap-1.5">
                <p
                  className={cn(
                    'min-w-0 flex-1 line-clamp-2 break-words [overflow-wrap:anywhere] text-[12px] leading-[1.6]',
                    hasNote ? 'text-muted-foreground/85' : 'text-foreground/80',
                  )}
                >
                  {item.anchor.exact}
                </p>

                {unlocked && (
                  <button
                    type="button"
                    disabled={deletingId !== null}
                    onClick={(e) => {
                      e.stopPropagation()
                      void handleDeleteClick(item.id)
                    }}
                    title={confirmDeleteId === item.id ? '再次点击确认删除' : '删除笔记'}
                    aria-label={confirmDeleteId === item.id ? '确认删除笔记' : '删除笔记'}
                    aria-busy={deletingId === item.id}
                    className={cn(
                      '-mr-0.5 mt-px inline-flex h-5 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md transition-all disabled:opacity-60',
                      confirmDeleteId === item.id || deletingId === item.id
                        ? 'bg-red-500/15 px-1.5 text-[10.5px] font-medium text-red-600 opacity-100 hover:bg-red-500/25 dark:text-red-400'
                        : 'w-5 text-muted-foreground/70 opacity-75 hover:bg-red-500/10 hover:text-red-600 focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100 dark:hover:text-red-400',
                    )}
                  >
                    {deletingId === item.id ? (
                      <>
                        <Loader2 className="h-2.5 w-2.5 animate-spin" strokeWidth={2.2} />
                        <span>删除中</span>
                      </>
                    ) : confirmDeleteId === item.id ? (
                      <span>确认删除</span>
                    ) : (
                      <Trash2 className="h-3 w-3" strokeWidth={1.75} />
                    )}
                  </button>
                )}
              </div>

              {notePreview && (
                <div className="line-clamp-3 break-words [overflow-wrap:anywhere] text-[12.5px] leading-[1.65] text-foreground/95">
                  <InlineMarkdown
                    content={notePreview}
                    inline
                    className="[&_a]:pointer-events-none [&_code]:bg-muted/80 [&_code]:px-1 [&_code]:py-px [&_code]:text-[0.86em] [&_code]:font-normal [&_.katex]:text-[1.04em]"
                  />
                </div>
              )}

              {showLangBadge && (
                <div className="flex items-center gap-1.5 pt-0.5">
                  <span className="lib-meta-tag">{ANNOTATION_LANG_LABELS[item.anchor.lang]}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </li>
    )
  }

  return (
    <div className={cn('flex flex-col', className)} data-annotation-ui="true">
      <div className="lib-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain pr-1">
        {annotations.length === 0 ? (
          <p className="py-3 text-xs leading-relaxed text-muted-foreground/80">
            {unlocked
              ? '选中正文任意文字即可划线或添加批注。'
              : '本文暂无公开划线笔记。'}
          </p>
        ) : (
          <div className="space-y-3 pb-1">
            {activeItems.length > 0 && (
              <ul className="space-y-1">
                {activeItems.map((item) => renderItem(item, false))}
              </ul>
            )}

            {orphanedItems.length > 0 && (
              <div className="space-y-1.5 border-t border-border/60 pt-3">
                <div className="text-[11px] font-medium text-muted-foreground/75">
                  原文已变更 ({orphanedItems.length})
                </div>
                <ul className="space-y-1 opacity-70">
                  {orphanedItems.map((item) => renderItem(item, true))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mt-2 shrink-0 space-y-2.5 border-t border-border/60 pt-2.5">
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

        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          <button
            type="button"
            disabled={annotations.length === 0}
            onClick={handleExportMarkdown}
            className="inline-flex items-center gap-1 transition-colors hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
          >
            <Download className="h-3 w-3" strokeWidth={1.75} />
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
                    <Loader2 className="h-3 w-3 animate-spin" strokeWidth={2} />
                    <span>锁定中</span>
                  </>
                ) : (
                  <>
                    <LockOpen className="h-3 w-3" strokeWidth={1.75} />
                    <span>已解锁</span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setUnlockOpen((prev) => !prev)}
                title="解锁划线编辑"
                aria-label="解锁划线编辑"
                className="inline-flex items-center gap-1 text-muted-foreground/70 transition-colors hover:text-foreground"
              >
                <Lock className="h-3 w-3" strokeWidth={1.75} />
              </button>
            )
          )}
        </div>
      </div>
    </div>
  )
}
