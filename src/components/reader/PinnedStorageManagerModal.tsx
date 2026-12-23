'use client'

import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Trash2,
  X,
} from 'lucide-react'
import Link from 'next/link'
import * as React from 'react'
import { createPortal } from 'react-dom'

import { useOptionalPinnedBlocks } from '@/components/reader/PinnedBlocksProvider'
import {
  formatStorageBytes,
  listAllPinnedScopes,
  type PinnedScopeSummary,
} from '@/lib/pinned-storage'
import { cn } from '@/lib/utils'

function formatRelativeUpdated(ts: number): string {
  if (!ts || ts <= 0) return '较早'
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (diffSec < 60) return '刚刚'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin} 分钟前`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour} 小时前`
  const diffDay = Math.floor(diffHour / 24)
  if (diffDay < 30) return `${diffDay} 天前`
  const diffMonth = Math.floor(diffDay / 30)
  return `${diffMonth} 个月前`
}

export function PinnedStorageManagerModal() {
  const pinnedCtx = useOptionalPinnedBlocks()
  const [scopes, setScopes] = React.useState<PinnedScopeSummary[]>([])
  const [selectedKeys, setSelectedKeys] = React.useState<Set<string>>(() => new Set())
  const [expandedKeys, setExpandedKeys] = React.useState<Set<string>>(() => new Set())
  const [confirmBatch, setConfirmBatch] = React.useState(false)
  const [confirmTarget, setConfirmTarget] = React.useState<string | null>(null)
  const confirmTimerRef = React.useRef<number | null>(null)

  const open = Boolean(pinnedCtx?.managerOpen)
  const storageRevision = pinnedCtx?.storageRevision ?? 0
  const currentStorageKey = pinnedCtx?.itemsStorageKey ?? ''

  const clearConfirmTimer = React.useCallback(() => {
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current)
      confirmTimerRef.current = null
    }
  }, [])

  React.useEffect(() => clearConfirmTimer, [clearConfirmTimer])

  // Refresh scope list whenever modal opens or storage changes
  React.useEffect(() => {
    if (!open) {
      setSelectedKeys(new Set())
      setConfirmBatch(false)
      setConfirmTarget(null)
      clearConfirmTimer()
      return
    }

    const next = listAllPinnedScopes()
    setScopes(next)
    setSelectedKeys((prev) => {
      const valid = new Set(next.map((s) => s.storageKey))
      const filtered = new Set<string>()
      prev.forEach((key) => {
        if (valid.has(key)) filtered.add(key)
      })
      return filtered
    })
  }, [open, storageRevision, clearConfirmTimer])

  // Lock body scroll & Escape to close
  React.useEffect(() => {
    if (!open || !pinnedCtx) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        pinnedCtx.setManagerOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open, pinnedCtx])

  if (!pinnedCtx || !open || typeof document === 'undefined') return null

  const {
    storageStats,
    storageFull,
    setManagerOpen,
    deleteScopeRecordsBatch,
    deleteChapterFromScope,
  } = pinnedCtx

  const allSelected = scopes.length > 0 && selectedKeys.size === scopes.length
  const selectedCount = selectedKeys.size

  const scheduleConfirmReset = () => {
    clearConfirmTimer()
    confirmTimerRef.current = window.setTimeout(() => {
      setConfirmBatch(false)
      setConfirmTarget(null)
      confirmTimerRef.current = null
    }, 3000)
  }

  const toggleSelect = (storageKey: string) => {
    setConfirmBatch(false)
    setSelectedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(storageKey)) {
        next.delete(storageKey)
      } else {
        next.add(storageKey)
      }
      return next
    })
  }

  const toggleSelectAll = () => {
    setConfirmBatch(false)
    if (allSelected) {
      setSelectedKeys(new Set())
    } else {
      setSelectedKeys(new Set(scopes.map((s) => s.storageKey)))
    }
  }

  const toggleExpand = (storageKey: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(storageKey)) {
        next.delete(storageKey)
      } else {
        next.add(storageKey)
      }
      return next
    })
  }

  const handleBatchDelete = () => {
    if (selectedCount === 0) return
    if (!confirmBatch) {
      setConfirmBatch(true)
      setConfirmTarget(null)
      scheduleConfirmReset()
      return
    }
    clearConfirmTimer()
    setConfirmBatch(false)
    deleteScopeRecordsBatch(Array.from(selectedKeys))
    setSelectedKeys(new Set())
  }

  const handleSingleScopeDelete = (storageKey: string) => {
    const token = `scope:${storageKey}`
    if (confirmTarget !== token) {
      setConfirmTarget(token)
      setConfirmBatch(false)
      scheduleConfirmReset()
      return
    }
    clearConfirmTimer()
    setConfirmTarget(null)
    deleteScopeRecordsBatch([storageKey])
  }

  const handleChapterDelete = (storageKey: string, entrySlug: string) => {
    const token = `chapter:${storageKey}:${entrySlug}`
    if (confirmTarget !== token) {
      setConfirmTarget(token)
      setConfirmBatch(false)
      scheduleConfirmReset()
      return
    }
    clearConfirmTimer()
    setConfirmTarget(null)
    deleteChapterFromScope(storageKey, entrySlug)
  }

  const modal = (
    <div
      data-annotation-ui="true"
      onClick={() => setManagerOpen(false)}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 backdrop-blur-[2px] animate-in fade-in-0 duration-150 sm:items-center sm:p-5"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="钉住存储管理"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[80vh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-border/80 bg-background shadow-[0_18px_48px_-14px_rgba(0,0,0,0.2)] animate-in fade-in-0 slide-in-from-bottom-4 duration-200 dark:bg-card dark:shadow-[0_22px_56px_-14px_rgba(0,0,0,0.72)] sm:max-w-[500px] sm:rounded-2xl sm:border sm:slide-in-from-bottom-0 sm:zoom-in-[0.98]"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-3 pt-4">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">
              钉住存储管理
            </h2>
            <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
              {scopes.length > 0
                ? `${scopes.length} 项记录 · 已用 ${formatStorageBytes(storageStats.pinnedBytes)}`
                : '本地暂无已保存的钉住记录'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setManagerOpen(false)}
            aria-label="关闭存储管理"
            className="-mr-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Quota status notice */}
        {(storageFull || storageStats.isNearLimit) && (
          <div
            className={cn(
              'mx-5 mb-2.5 flex shrink-0 items-start gap-2 rounded-lg border px-3 py-2 text-xs leading-relaxed',
              storageFull
                ? 'border-red-500/20 bg-red-500/[0.06] text-red-700 dark:text-red-300'
                : 'border-amber-500/20 bg-amber-500/[0.06] text-amber-800 dark:text-amber-300',
            )}
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
            <span>
              {storageFull
                ? '本地存储空间已满，当前改动暂未写入；删除旧记录释放空间后将自动补存。'
                : `本地存储占用较高（全站约 ${formatStorageBytes(storageStats.totalBytes)}），建议清理已读完的记录。`}
            </span>
          </div>
        )}

        {/* Batch toolbar (aligned cleanly with item checkboxes below) */}
        {scopes.length > 0 && (
          <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-y border-border/55 px-5 text-xs">
            <button
              type="button"
              onClick={toggleSelectAll}
              className="inline-flex items-center gap-2.5 text-muted-foreground transition-colors hover:text-foreground"
            >
              <span
                className={cn(
                  'inline-flex h-3.5 w-3.5 items-center justify-center rounded-[4px] border transition-colors',
                  allSelected
                    ? 'border-foreground bg-foreground text-background'
                    : 'border-foreground/25 bg-background hover:border-foreground/50',
                )}
              >
                {allSelected && <Check className="h-2.5 w-2.5" strokeWidth={2.5} />}
              </span>
              <span>{selectedCount > 0 ? `已选 ${selectedCount} 项` : '全选'}</span>
            </button>

            {selectedCount > 0 && (
              <button
                type="button"
                onClick={handleBatchDelete}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium transition-colors',
                  confirmBatch
                    ? 'bg-red-600 text-white hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600'
                    : 'bg-red-500/10 text-red-600 hover:bg-red-500/15 dark:text-red-400',
                )}
              >
                <Trash2 className="h-3 w-3" strokeWidth={1.8} />
                <span>
                  {confirmBatch ? `确认删除 (${selectedCount})` : `删除所选 (${selectedCount})`}
                </span>
              </button>
            )}
          </div>
        )}

        {/* Flat editorial scope list */}
        <div className="lib-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {scopes.length === 0 ? (
            <p className="px-5 py-10 text-center text-xs text-muted-foreground">
              当前浏览器中没有已保存的钉住内容。
            </p>
          ) : (
            <ul className="divide-y divide-border/55">
              {scopes.map((scope) => {
                const isCurrent = scope.storageKey === currentStorageKey
                const isSelected = selectedKeys.has(scope.storageKey)
                const isSeries = scope.scopeType === 'series'
                const hasChapters = isSeries && scope.chapters.length > 0
                const isExpanded = expandedKeys.has(scope.storageKey)
                const scopeConfirming = confirmTarget === `scope:${scope.storageKey}`

                return (
                  <li
                    key={scope.storageKey}
                    className={cn(
                      'transition-colors',
                      isSelected && 'bg-muted/30',
                    )}
                  >
                    <div className="flex items-start gap-2.5 px-5 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSelect(scope.storageKey)}
                        aria-label={`选择 ${scope.title}`}
                        aria-pressed={isSelected}
                        className={cn(
                          'mt-[3px] inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[4px] border transition-colors',
                          isSelected
                            ? 'border-foreground bg-foreground text-background'
                            : 'border-foreground/25 bg-background hover:border-foreground/50',
                        )}
                      >
                        {isSelected && <Check className="h-2.5 w-2.5" strokeWidth={2.5} />}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {hasChapters && (
                            <button
                              type="button"
                              onClick={() => toggleExpand(scope.storageKey)}
                              aria-expanded={isExpanded}
                              aria-label={isExpanded ? '收起章节' : '展开按章节清理'}
                              title={isExpanded ? '收起章节' : '展开按章节清理'}
                              className="-ml-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground/80 transition-colors hover:bg-muted/80 hover:text-foreground"
                            >
                              {isExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.8} />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.8} />
                              )}
                            </button>
                          )}

                          {hasChapters ? (
                            <button
                              type="button"
                              onClick={() => toggleExpand(scope.storageKey)}
                              title={isExpanded ? '收起章节' : '展开章节'}
                              className="min-w-0 cursor-pointer truncate text-left text-[13.5px] font-medium leading-snug text-foreground transition-colors hover:text-primary"
                            >
                              {scope.title}
                            </button>
                          ) : scope.href ? (
                            <Link
                              href={scope.href}
                              prefetch={false}
                              onClick={() => setManagerOpen(false)}
                              title={`前往「${scope.title}」`}
                              className="min-w-0 truncate text-left text-[13.5px] font-medium leading-snug text-foreground transition-colors hover:text-primary"
                            >
                              {scope.title}
                            </Link>
                          ) : (
                            <span
                              title={scope.title}
                              className="min-w-0 truncate text-left text-[13.5px] font-medium leading-snug text-foreground"
                            >
                              {scope.title}
                            </span>
                          )}

                          {isCurrent && (
                            <span className="shrink-0 rounded bg-primary/10 px-1.5 py-[2px] text-[10px] font-medium leading-none text-primary">
                              当前
                            </span>
                          )}
                        </div>

                        <div
                          className={cn(
                            'mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] tabular-nums text-muted-foreground/85',
                            hasChapters && 'pl-[22px]',
                          )}
                        >
                          <span>{isSeries ? '专题' : '文章'}</span>
                          <span className="text-muted-foreground/35">·</span>
                          <span>{scope.itemCount} 处</span>
                          {hasChapters && scope.chapters.length > 1 && (
                            <>
                              <span className="text-muted-foreground/35">·</span>
                              <span>{scope.chapters.length} 章</span>
                            </>
                          )}
                          <span className="text-muted-foreground/35">·</span>
                          <span>{formatStorageBytes(scope.bytes)}</span>
                          <span className="text-muted-foreground/35">·</span>
                          <span>{formatRelativeUpdated(scope.updatedAt)}</span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center pt-0.5">
                        <button
                          type="button"
                          onClick={() => handleSingleScopeDelete(scope.storageKey)}
                          title={scopeConfirming ? '再次点击确认删除' : '删除此项全部钉住'}
                          aria-label={scopeConfirming ? '确认删除' : '删除此项全部钉住'}
                          className={cn(
                            'inline-flex h-6 items-center justify-center rounded-md text-[11px] transition-colors',
                            scopeConfirming
                              ? 'bg-red-500/15 px-2 font-medium text-red-600 hover:bg-red-500/20 dark:text-red-400'
                              : 'w-6 text-muted-foreground/75 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400',
                          )}
                        >
                          {scopeConfirming ? (
                            <span>确认</span>
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Expanded per-chapter breakdown for series */}
                    {hasChapters && isExpanded && (
                      <div className="pb-3 pl-[50px] pr-5">
                        <ul className="space-y-0.5 border-l border-border/65 pl-4">
                          {scope.chapters.map((chapter) => {
                            const chConfirming =
                              confirmTarget === `chapter:${scope.storageKey}:${chapter.entrySlug}`
                            return (
                              <li
                                key={chapter.entrySlug}
                                className="group/ch flex items-center justify-between gap-2 py-1 text-xs"
                              >
                                <div className="flex min-w-0 flex-1 items-baseline gap-2">
                                  {chapter.entryHref ? (
                                    <Link
                                      href={chapter.entryHref}
                                      prefetch={false}
                                      onClick={() => setManagerOpen(false)}
                                      title={`前往「${chapter.entryTitle}」`}
                                      className="truncate text-[12.5px] text-foreground/85 transition-colors hover:text-primary"
                                    >
                                      {chapter.entryTitle}
                                    </Link>
                                  ) : (
                                    <span
                                      title={chapter.entryTitle}
                                      className="truncate text-[12.5px] text-foreground/85"
                                    >
                                      {chapter.entryTitle}
                                    </span>
                                  )}
                                  <span className="shrink-0 tabular-nums text-[11px] text-muted-foreground/75">
                                    {chapter.count} 处 · {formatStorageBytes(chapter.bytes)}
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  onClick={() =>
                                    handleChapterDelete(scope.storageKey, chapter.entrySlug)
                                  }
                                  title={
                                    chConfirming ? '再次点击确认删除本章钉住' : '删除本章钉住'
                                  }
                                  aria-label={chConfirming ? '确认删除本章钉住' : '删除本章钉住'}
                                  className={cn(
                                    'inline-flex h-6 shrink-0 items-center justify-center rounded-md text-[11px] transition-all',
                                    chConfirming
                                      ? 'bg-red-500/15 px-2 font-medium text-red-600 hover:bg-red-500/20 dark:text-red-400'
                                      : 'w-6 text-muted-foreground/65 opacity-80 hover:bg-red-500/10 hover:text-red-600 group-hover/ch:opacity-100 dark:hover:text-red-400',
                                  )}
                                >
                                  {chConfirming ? (
                                    <span>确认</span>
                                  ) : (
                                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                                  )}
                                </button>
                              </li>
                            )
                          })}
                        </ul>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 border-t border-border/55 px-5 py-2.5 text-[11px] text-muted-foreground">
          钉住数据仅保存在当前浏览器本地。
        </div>
      </div>
    </div>
  )

  return createPortal(modal, document.body)
}
