'use client'

import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  MessageSquarePlus,
  Pencil,
  Pin,
  Trash2,
  X,
} from 'lucide-react'
import * as React from 'react'
import { createPortal } from 'react-dom'

import { AnnotationList } from '@/components/reader/AnnotationList'
import { useAnnotations } from '@/components/reader/AnnotationProvider'
import { InlineMarkdown } from '@/components/reader/InlineMarkdown'
import { useOptionalPinnedBlocks } from '@/components/reader/PinnedBlocksProvider'
import {
  ANNOTATION_COLORS,
  ANNOTATION_LANG_LABELS,
  getAnnotationColorMeta,
} from '@/lib/annotations'
import { cn } from '@/lib/utils'
import type { LibAnnotation, LibAnnotationColor, LibAnnotationVisibility } from '@/types/cms'

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

let lastUsedColor: LibAnnotationColor = 'amber'

function SelectionToolbar() {
  const { pendingSelection, clearPendingSelection, createAnnotation, role } = useAnnotations()
  const pinnedCtx = useOptionalPinnedBlocks()
  const [noteOpen, setNoteOpen] = React.useState(false)
  const [selectedColor, setSelectedColor] = React.useState<LibAnnotationColor>(lastUsedColor)
  const [savingColor, setSavingColor] = React.useState<LibAnnotationColor | null>(null)
  const [noteText, setNoteText] = React.useState('')
  const [visibility, setVisibility] = React.useState<LibAnnotationVisibility>('public')
  const [saving, setSaving] = React.useState(false)
  const [copied, setCopied] = React.useState(false)
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null)
  const copyTimerRef = React.useRef<number | null>(null)

  React.useEffect(() => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = null
    }
    setNoteOpen(false)
    setSelectedColor(lastUsedColor)
    setSavingColor(null)
    setNoteText('')
    setErrorMsg(null)
    setCopied(false)
    setVisibility(role === 'member' ? 'private' : 'public')
  }, [pendingSelection, role])

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const docRect = React.useMemo(() => {
    if (!pendingSelection || typeof window === 'undefined') return null
    const { rect } = pendingSelection
    return {
      top: rect.top + window.scrollY,
      bottom: rect.bottom + window.scrollY,
      left: rect.left + window.scrollX,
      width: rect.width,
      viewportTop: rect.top,
    }
  }, [pendingSelection])

  // Auto-close when selection scrolls out of viewport (unless actively writing a note)
  React.useEffect(() => {
    if (!docRect || noteOpen) return
    const onScroll = () => {
      const viewTop = window.scrollY + 60
      const viewBottom = window.scrollY + window.innerHeight
      if (docRect.bottom < viewTop || docRect.top > viewBottom) {
        clearPendingSelection()
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [docRect, noteOpen, clearPendingSelection])

  if (!pendingSelection || !docRect) return null

  const { anchor } = pendingSelection
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1200
  const isMobile = viewportWidth < 1024
  const panelWidth = noteOpen
    ? Math.min(420, viewportWidth - 24)
    : pinnedCtx
      ? 276
      : 244
  const left = clamp(
    docRect.left + docRect.width / 2 - panelWidth / 2,
    12,
    Math.max(12, viewportWidth - panelWidth - 12),
  )
  const placeBelow = docRect.viewportTop < (noteOpen ? 320 : 110)
  const top = placeBelow ? docRect.bottom + 10 : docRect.top - 10

  const handleQuickHighlight = async (color: LibAnnotationColor) => {
    if (saving) return
    lastUsedColor = color
    setSelectedColor(color)
    setSavingColor(color)
    setSaving(true)
    setErrorMsg(null)
    const created = await createAnnotation({
      anchor,
      color,
      visibility: role === 'member' ? 'private' : 'public',
      openPopover: {
        rect: {
          top: docRect.top - window.scrollY,
          bottom: docRect.bottom - window.scrollY,
          left: docRect.left - window.scrollX,
          width: docRect.width,
        },
        placement: placeBelow ? 'below' : 'above',
      },
    })
    setSaving(false)
    setSavingColor(null)
    if (!created) {
      setErrorMsg('保存失败，请检查登录态')
    }
  }

  const handleSaveWithNote = async (event: React.FormEvent) => {
    event.preventDefault()
    if (saving) return
    lastUsedColor = selectedColor
    setSaving(true)
    setErrorMsg(null)
    const created = await createAnnotation({
      anchor,
      color: selectedColor,
      note: noteText,
      visibility: role === 'member' ? 'private' : visibility,
    })
    setSaving(false)
    if (!created) {
      setErrorMsg('保存失败，请重试')
    }
  }

  const handlePinSelection = () => {
    if (!pinnedCtx) return
    const text = anchor.exact.trim()
    if (!text) return
    pinnedCtx.togglePin({
      blockId: `excerpt-${anchor.blockId}-${Date.now()}`,
      locateBlockId: anchor.blockId,
      kind: 'excerpt',
      label: '摘录',
      payload: {
        kind: 'excerpt',
        text,
      },
    })
    window.getSelection()?.removeAllRanges()
    clearPendingSelection()
  }

  const handleCopy = async () => {
    if (copied) return
    let ok = false
    try {
      await navigator.clipboard.writeText(anchor.exact)
      ok = true
    } catch {
      try {
        const textarea = document.createElement('textarea')
        textarea.value = anchor.exact
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        ok = document.execCommand('copy')
        document.body.removeChild(textarea)
      } catch {
        ok = false
      }
    }

    if (!ok) {
      setErrorMsg('复制失败，请手动复制')
      return
    }

    setCopied(true)
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null
      setCopied(false)
      clearPendingSelection()
    }, 700)
  }

  const toolbar = (
    <div
      data-annotation-ui="true"
      role="dialog"
      aria-label="划线笔记工具条"
      style={
        isMobile
          ? undefined
          : {
              position: 'absolute',
              top,
              left,
              width: panelWidth,
              transform: placeBelow ? undefined : 'translateY(-100%)',
            }
      }
      className={cn(
        'z-50 animate-in fade-in-0 zoom-in-[0.98] duration-150 border border-border/80 bg-background/95 text-card-foreground shadow-[0_10px_28px_-8px_rgba(0,0,0,0.14),0_2px_8px_-2px_rgba(0,0,0,0.06)] backdrop-blur-md dark:bg-card/95 dark:shadow-[0_14px_34px_-8px_rgba(0,0,0,0.58)]',
        isMobile
          ? noteOpen
            ? 'fixed inset-x-3 bottom-[max(1.25rem,calc(0.5rem+env(safe-area-inset-bottom)))] mx-auto max-w-md rounded-2xl'
            : 'fixed inset-x-3 bottom-[max(1.25rem,calc(0.5rem+env(safe-area-inset-bottom)))] mx-auto w-fit max-w-[calc(100vw-1.5rem)] rounded-full'
          : 'rounded-xl',
      )}
    >
      {!noteOpen ? (
        <div
          className={cn(
            'flex items-center',
            isMobile ? 'gap-1.5 py-1.5 pl-3 pr-1.5' : 'justify-between gap-1 px-2.5 py-1.5',
          )}
        >
          <div className={cn('flex items-center', isMobile ? 'gap-2.5' : 'gap-2')}>
            {ANNOTATION_COLORS.map((c) => {
              const isSavingThis = savingColor === c.id
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={saving}
                  onClick={() => void handleQuickHighlight(c.id)}
                  title={`使用${c.label}色划线`}
                  aria-label={`使用${c.label}色划线`}
                  aria-busy={isSavingThis}
                  className={cn(
                    'inline-flex items-center justify-center rounded-full border border-black/10 transition-transform hover:scale-110 active:scale-95 disabled:hover:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 dark:border-white/15',
                    isMobile ? 'h-[22px] w-[22px]' : 'h-5 w-5',
                    c.dotClass,
                    saving && !isSavingThis && 'opacity-55',
                  )}
                >
                  {isSavingThis && (
                    <Loader2
                      className="h-3 w-3 animate-spin text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]"
                      strokeWidth={2.75}
                    />
                  )}
                </button>
              )
            })}
          </div>

          <span className={cn('h-4 w-px bg-border/80', isMobile && 'mx-0.5')} aria-hidden="true" />

          <button
            type="button"
            disabled={saving}
            onClick={() => setNoteOpen(true)}
            className={cn(
              'inline-flex items-center gap-1 text-xs font-medium text-foreground/90 transition-colors hover:bg-muted/80 active:scale-95',
              isMobile ? 'h-8 rounded-full px-2.5' : 'rounded-md px-2 py-1',
            )}
          >
            <MessageSquarePlus className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>批注</span>
          </button>

          {pinnedCtx && (
            <button
              type="button"
              disabled={saving}
              onClick={handlePinSelection}
              title="钉住选中内容以便对照"
              aria-label="钉住选中内容以便对照"
              className={cn(
                'inline-flex items-center justify-center text-muted-foreground transition-colors hover:bg-muted/80 hover:text-primary active:scale-95',
                isMobile ? 'h-8 w-8 rounded-full' : 'h-7 w-7 rounded-md',
              )}
            >
              <Pin className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleCopy()}
            title={copied ? '已复制' : '复制选中文本'}
            aria-label={copied ? '已复制' : '复制选中文本'}
            className={cn(
              'inline-flex items-center justify-center text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground active:scale-95',
              isMobile ? 'h-8 w-8 rounded-full' : 'h-7 w-7 rounded-md',
            )}
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={2.25} />
            ) : (
              <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
          </button>

          {isMobile && (
            <button
              type="button"
              onClick={clearPendingSelection}
              aria-label="关闭划线工具条"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground/75 transition-colors hover:bg-muted/80 hover:text-foreground active:scale-95"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          )}
        </div>
      ) : (
        <form onSubmit={handleSaveWithNote} className={cn('space-y-2.5', isMobile ? 'p-3.5' : 'p-3')}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {ANNOTATION_COLORS.map((c) => {
                const isSelected = selectedColor === c.id
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedColor(c.id)
                      lastUsedColor = c.id
                    }}
                    title={c.label}
                    aria-label={`选择${c.label}色`}
                    aria-pressed={isSelected}
                    className={cn(
                      'inline-flex h-4 w-4 items-center justify-center rounded-full border border-black/10 transition-transform dark:border-white/15',
                      c.dotClass,
                      isSelected ? 'scale-110' : 'opacity-70 hover:opacity-100',
                    )}
                  >
                    {isSelected && (
                      <Check
                        className="h-2.5 w-2.5 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]"
                        strokeWidth={3}
                      />
                    )}
                  </button>
                )
              })}
            </div>

            <div className="flex items-center gap-1.5">
              {role === 'admin' && (
                <button
                  type="button"
                  onClick={() =>
                    setVisibility((prev) => (prev === 'public' ? 'private' : 'public'))
                  }
                  title={visibility === 'public' ? '当前公开可见，点击切换私有' : '当前仅站长可见，点击切换公开'}
                  className="inline-flex items-center gap-1 rounded-md border border-border/70 px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                >
                  {visibility === 'public' ? (
                    <>
                      <Eye className="h-3 w-3" />
                      <span>公开</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3 w-3" />
                      <span>私有</span>
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={clearPendingSelection}
                aria-label="关闭"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <p className="line-clamp-2 border-l-2 border-border pl-2 text-xs text-muted-foreground">
            {anchor.exact}
          </p>

          <textarea
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            rows={6}
            autoFocus
            maxLength={4000}
            placeholder="写下你的批注（支持 Markdown 与 $公式$）..."
            className="lib-scrollbar min-h-[140px] max-h-[40vh] w-full resize-y rounded-lg border border-border/80 bg-background px-3 py-2.5 text-[13.5px] leading-relaxed text-foreground placeholder:text-muted-foreground/70 focus:border-primary/60 focus:outline-none"
          />

          {errorMsg && <p className="text-[11px] text-red-600 dark:text-red-400">{errorMsg}</p>}

          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={clearPendingSelection}
              className="min-h-8 rounded-md px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground sm:min-h-0 sm:px-2.5 sm:py-1"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-8 rounded-md bg-foreground px-3.5 py-1.5 text-xs font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50 sm:min-h-0 sm:px-3 sm:py-1"
            >
              {saving ? '保存中...' : '保存'}
            </button>
          </div>
        </form>
      )}
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(toolbar, document.body) : toolbar
}

function PopoverAnnotationItem({
  item,
  showExcerpt,
  showCloseButton,
  onClose,
  onEditingChange,
}: {
  item: LibAnnotation
  showExcerpt?: boolean
  showCloseButton?: boolean
  onClose?: () => void
  onEditingChange?: (editing: boolean) => void
}) {
  const { unlocked, role, updateAnnotation, deleteAnnotation } = useAnnotations()
  const [editing, setEditing] = React.useState(false)
  const [noteDraft, setNoteDraft] = React.useState(item.note)
  const [busy, setBusy] = React.useState(false)
  const [savingColor, setSavingColor] = React.useState<LibAnnotationColor | null>(null)
  const [confirmDelete, setConfirmDelete] = React.useState(false)
  const [hasBottomFade, setHasBottomFade] = React.useState(false)
  const confirmTimerRef = React.useRef<number | null>(null)
  const noteScrollRef = React.useRef<HTMLDivElement | null>(null)

  const updateBottomFade = React.useCallback(() => {
    const el = noteScrollRef.current
    if (!el) {
      setHasBottomFade(false)
      return
    }
    setHasBottomFade(el.scrollHeight - el.scrollTop - el.clientHeight > 4)
  }, [])

  React.useEffect(() => {
    setNoteDraft(item.note)
    setConfirmDelete(false)
  }, [item.id, item.note])

  React.useEffect(() => {
    const raf = window.requestAnimationFrame(updateBottomFade)
    return () => window.cancelAnimationFrame(raf)
  }, [item.note, editing, updateBottomFade])

  React.useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current)
      }
    }
  }, [])

  React.useEffect(() => {
    onEditingChange?.(editing)
    return () => {
      if (editing) onEditingChange?.(false)
    }
  }, [editing, onEditingChange])

  const colorMeta = getAnnotationColorMeta(item.color)

  const handleSaveNote = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    const updated = await updateAnnotation(item.id, { note: noteDraft })
    setBusy(false)
    if (updated) setEditing(false)
  }

  const handleColorChange = async (color: LibAnnotationColor) => {
    if (busy || color === item.color) return
    setBusy(true)
    setSavingColor(color)
    await updateAnnotation(item.id, { color })
    setSavingColor(null)
    setBusy(false)
  }

  const handleToggleVisibility = async () => {
    if (busy || role !== 'admin') return
    setBusy(true)
    await updateAnnotation(item.id, {
      visibility: item.visibility === 'public' ? 'private' : 'public',
    })
    setBusy(false)
  }

  const handleDeleteClick = async () => {
    if (busy) return
    if (!confirmDelete) {
      setConfirmDelete(true)
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current)
      }
      confirmTimerRef.current = window.setTimeout(() => {
        setConfirmDelete(false)
        confirmTimerRef.current = null
      }, 3000)
      return
    }
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current)
      confirmTimerRef.current = null
    }
    setBusy(true)
    await deleteAnnotation(item.id)
    setBusy(false)
  }

  const hasNote = item.note.trim().length > 0

  // Compact single-row pill for a pure highlight (no note) in single-item unlocked mode
  if (!showExcerpt && !hasNote && !editing && unlocked) {
    return (
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {ANNOTATION_COLORS.map((c) => {
            const isSavingThis = savingColor === c.id
            const isSelected = savingColor === null && item.color === c.id
            return (
              <button
                key={c.id}
                type="button"
                disabled={busy}
                onClick={() => void handleColorChange(c.id)}
                title={`切换为${c.label}色`}
                aria-label={`切换为${c.label}色`}
                aria-pressed={isSelected}
                aria-busy={isSavingThis}
                className={cn(
                  'inline-flex h-4 w-4 items-center justify-center rounded-full border border-black/10 transition-transform dark:border-white/15',
                  c.dotClass,
                  isSelected || isSavingThis ? 'scale-110' : 'opacity-65 hover:opacity-100',
                )}
              >
                {isSavingThis ? (
                  <Loader2
                    className="h-2.5 w-2.5 animate-spin text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]"
                    strokeWidth={2.75}
                  />
                ) : isSelected ? (
                  <Check
                    className="h-2.5 w-2.5 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]"
                    strokeWidth={3}
                  />
                ) : null}
              </button>
            )
          })}
        </div>

        <span className="h-3.5 w-px bg-border/70" aria-hidden="true" />

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium text-foreground/85 transition-colors hover:bg-muted hover:text-foreground"
          >
            <MessageSquarePlus className="h-3 w-3" strokeWidth={1.75} />
            <span>批注</span>
          </button>
          {role === 'admin' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleToggleVisibility()}
              title={item.visibility === 'public' ? '公开可见（点击切为私有）' : '仅站长可见（点击切为公开）'}
              aria-label={item.visibility === 'public' ? '切换为私有' : '切换为公开'}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {item.visibility === 'public' ? (
                <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
              ) : (
                <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDeleteClick()}
            title={confirmDelete ? '再次点击确认删除' : '删除划线'}
            aria-label={confirmDelete ? '确认删除划线' : '删除划线'}
            className={cn(
              'inline-flex h-7 shrink-0 items-center justify-center whitespace-nowrap rounded-full transition-colors',
              confirmDelete
                ? 'bg-red-500/12 px-2.5 text-[11px] font-medium text-red-600 hover:bg-red-500/20 dark:text-red-400'
                : 'w-7 text-muted-foreground hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400',
            )}
          >
            {confirmDelete ? (
              <span>确认删除</span>
            ) : (
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
          </button>
          {showCloseButton && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground/75 transition-colors hover:bg-muted/80 hover:text-foreground active:scale-95"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-2.5 py-3 first:pt-0 last:pb-0">
      {/* Only show excerpt when multiple overlapping annotations need disambiguation */}
      {showExcerpt && (
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span
              className={cn('h-3 w-[2.5px] shrink-0 rounded-full', colorMeta.barClass)}
              aria-hidden="true"
            />
            <p className="truncate text-[11.5px] text-muted-foreground/85">
              {item.anchor.exact}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {item.anchor.lang === 'note' && (
              <span className="lib-meta-tag">{ANNOTATION_LANG_LABELS[item.anchor.lang]}</span>
            )}
            {item.visibility === 'private' && (
              <span
                title="仅站长可见"
                className="inline-flex items-center rounded bg-muted/80 px-1 py-0.5 text-[10px] text-muted-foreground"
              >
                <EyeOff className="h-2.5 w-2.5" />
              </span>
            )}
          </div>
        </div>
      )}

      {/* Note body or inline editor */}
      {editing ? (
        <form onSubmit={handleSaveNote} className="space-y-2">
          <textarea
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            rows={6}
            autoFocus
            maxLength={4000}
            placeholder="写下你的批注（支持 Markdown 与 $公式$）..."
            className="lib-scrollbar min-h-[140px] max-h-[40vh] w-full resize-y rounded-lg border border-border/80 bg-background/80 px-3 py-2.5 text-[13.5px] leading-relaxed text-foreground placeholder:text-muted-foreground/60 focus:border-primary/50 focus:outline-none"
          />
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => {
                setNoteDraft(item.note)
                setEditing(false)
              }}
              className="rounded-md px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-foreground px-3 py-1 text-xs font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {busy ? '保存中...' : '保存'}
            </button>
          </div>
        </form>
      ) : hasNote ? (
        <div className="relative">
          {!showExcerpt && (item.visibility === 'private' || (showCloseButton && onClose)) && (
            <div className="absolute -right-1 top-0 z-10 flex items-center gap-1">
              {item.visibility === 'private' && (
                <span
                  title="仅站长可见"
                  className="inline-flex h-5 items-center rounded-full bg-muted/75 px-1.5 text-[10px] text-muted-foreground"
                >
                  <EyeOff className="h-2.5 w-2.5" />
                </span>
              )}
              {showCloseButton && onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="关闭批注"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground/70 transition-colors hover:bg-muted/80 hover:text-foreground active:scale-95"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              )}
            </div>
          )}

          <div className="relative">
            <div
              ref={noteScrollRef}
              onScroll={updateBottomFade}
              className="lib-scrollbar max-h-[220px] overflow-y-auto pr-1"
            >
              {!showExcerpt && (item.visibility === 'private' || (showCloseButton && onClose)) && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'float-right ml-1.5 h-6',
                    item.visibility === 'private' && showCloseButton ? 'w-12' : 'w-6',
                  )}
                />
              )}
              <InlineMarkdown
                content={item.note}
                className="break-words [overflow-wrap:anywhere] text-[13.5px] leading-[1.7] text-foreground/95 prose-p:my-1.5 prose-p:text-[13.5px] prose-p:leading-[1.7] prose-ul:my-1.5 prose-ol:my-1.5 prose-li:my-0.5 prose-blockquote:my-1.5 prose-pre:my-1.5 prose-pre:overflow-x-auto prose-pre:text-xs"
              />
            </div>
            {hasBottomFade && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-background via-background/75 to-transparent dark:from-card dark:via-card/75"
              />
            )}
          </div>
        </div>
      ) : null}

      {/* Footer actions (unlocked only) */}
      {unlocked && !editing && (
        <div className="flex items-center justify-between border-t border-border/50 pt-2.5">
          <div className="flex items-center gap-2">
            {ANNOTATION_COLORS.map((c) => {
              const isSavingThis = savingColor === c.id
              const isSelected = savingColor === null && item.color === c.id
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void handleColorChange(c.id)}
                  title={`切换为${c.label}色`}
                  aria-label={`切换为${c.label}色`}
                  aria-pressed={isSelected}
                  aria-busy={isSavingThis}
                  className={cn(
                    'inline-flex h-4 w-4 items-center justify-center rounded-full border border-black/10 transition-transform dark:border-white/15',
                    c.dotClass,
                    isSelected || isSavingThis ? 'scale-110' : 'opacity-65 hover:opacity-100',
                  )}
                >
                  {isSavingThis ? (
                    <Loader2
                      className="h-2.5 w-2.5 animate-spin text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]"
                      strokeWidth={2.75}
                    />
                  ) : isSelected ? (
                    <Check
                      className="h-2.5 w-2.5 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]"
                      strokeWidth={3}
                    />
                  ) : null}
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <Pencil className="h-3 w-3" strokeWidth={1.75} />
              <span>{hasNote ? '编辑' : '批注'}</span>
            </button>
            {role === 'admin' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleToggleVisibility()}
                title={item.visibility === 'public' ? '公开可见（点击切为私有）' : '仅站长可见（点击切为公开）'}
                aria-label={item.visibility === 'public' ? '切换为私有' : '切换为公开'}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {item.visibility === 'public' ? (
                  <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} />
                )}
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDeleteClick()}
              title={confirmDelete ? '再次点击确认删除' : '删除划线'}
              aria-label={confirmDelete ? '确认删除划线' : '删除划线'}
              className={cn(
                'inline-flex h-6 shrink-0 items-center justify-center whitespace-nowrap rounded-md transition-colors',
                confirmDelete
                  ? 'bg-red-500/12 px-2 text-[11px] font-medium text-red-600 hover:bg-red-500/20 dark:text-red-400'
                  : 'w-6 text-muted-foreground hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400',
              )}
            >
              {confirmDelete ? (
                <span>确认删除</span>
              ) : (
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function HighlightPopover() {
  const { activePopover, closePopover } = useAnnotations()
  const [editingCount, setEditingCount] = React.useState(0)

  const handleEditingChange = React.useCallback((isEditing: boolean) => {
    setEditingCount((prev) => Math.max(0, prev + (isEditing ? 1 : -1)))
  }, [])

  React.useEffect(() => {
    setEditingCount(0)
  }, [activePopover])

  const docRect = React.useMemo(() => {
    if (!activePopover || typeof window === 'undefined') return null
    const { rect } = activePopover
    return {
      top: rect.top + window.scrollY,
      bottom: rect.bottom + window.scrollY,
      left: rect.left + window.scrollX,
      width: rect.width,
      viewportTop: rect.top,
      viewportBottom: rect.bottom,
    }
  }, [activePopover])

  React.useEffect(() => {
    if (!activePopover) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePopover()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activePopover, closePopover])

  // Auto-close when highlighted anchor scrolls out of viewport (unless editing a note)
  React.useEffect(() => {
    if (!docRect || editingCount > 0) return
    const onScroll = () => {
      const viewTop = window.scrollY + 60
      const viewBottom = window.scrollY + window.innerHeight
      if (docRect.bottom < viewTop || docRect.top > viewBottom) {
        closePopover()
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [docRect, editingCount, closePopover])

  if (!activePopover || !docRect) return null

  const { annotations } = activePopover
  const isMultiple = annotations.length > 1
  const isCompactPureHighlight =
    !isMultiple && editingCount === 0 && annotations[0].note.trim().length === 0
  const hasLongNote = annotations.some(
    (item) => item.note.trim().length > 80 || item.note.includes('\n'),
  )
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1200
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800
  const isMobile = viewportWidth < 1024
  const estimatedWidth = isCompactPureHighlight
    ? 280
    : editingCount > 0
      ? Math.min(420, viewportWidth - 24)
      : hasLongNote
        ? 384
        : 308
  const left = clamp(
    docRect.left + docRect.width / 2 - estimatedWidth / 2,
    12,
    Math.max(12, viewportWidth - estimatedWidth - 12),
  )
  const placeBelow =
    activePopover.placement !== undefined && editingCount === 0
      ? activePopover.placement === 'below'
      : docRect.viewportBottom + (editingCount > 0 ? 320 : 240) < viewportHeight ||
        docRect.viewportTop < (editingCount > 0 ? 320 : 220)
  const top = placeBelow ? docRect.bottom + 10 : docRect.top - 10

  const popover = (
    <div
      data-annotation-ui="true"
      role="dialog"
      aria-label="批注详情"
      style={
        isMobile
          ? undefined
          : {
              position: 'absolute',
              top,
              left,
              width: isCompactPureHighlight ? 'max-content' : estimatedWidth,
              transform: placeBelow ? undefined : 'translateY(-100%)',
            }
      }
      className={cn(
        'lib-scrollbar z-50 max-h-[70vh] overflow-y-auto animate-in fade-in-0 zoom-in-[0.98] duration-150 border border-border/80 bg-background/95 text-card-foreground shadow-[0_10px_30px_-8px_rgba(0,0,0,0.14),0_2px_8px_-2px_rgba(0,0,0,0.06)] backdrop-blur-md dark:bg-card/95 dark:shadow-[0_14px_34px_-8px_rgba(0,0,0,0.58)]',
        isMobile
          ? isCompactPureHighlight
            ? 'fixed inset-x-3 bottom-[max(1.25rem,calc(0.5rem+env(safe-area-inset-bottom)))] mx-auto w-fit max-w-[calc(100vw-1.5rem)] rounded-full py-1.5 pl-3 pr-1.5'
            : 'fixed inset-x-3 bottom-[max(1.25rem,calc(0.5rem+env(safe-area-inset-bottom)))] mx-auto max-w-md rounded-2xl p-4'
          : cn('rounded-xl', isCompactPureHighlight ? 'px-3 py-2' : 'px-3.5 py-3'),
      )}
    >
      {isMultiple && (
        <div className="mb-2 flex items-center justify-between border-b border-border/50 pb-2">
          <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
            {annotations.length} 条重叠批注
          </span>
          <button
            type="button"
            onClick={closePopover}
            aria-label="关闭批注"
            className="-mr-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground/75 transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      )}

      <div className="divide-y divide-border/50">
        {annotations.map((item) => (
          <PopoverAnnotationItem
            key={item.id}
            item={item}
            showExcerpt={isMultiple}
            showCloseButton={!isMultiple}
            onClose={closePopover}
            onEditingChange={handleEditingChange}
          />
        ))}
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(popover, document.body) : popover
}

function MobileAnnotationDrawer() {
  const { annotations } = useAnnotations()
  const [open, setOpen] = React.useState(false)
  const touchStartYRef = React.useRef<number | null>(null)

  React.useEffect(() => {
    const onOpen = () => setOpen(true)
    window.addEventListener('lib:open-annotations-drawer', onOpen)
    return () => window.removeEventListener('lib:open-annotations-drawer', onOpen)
  }, [])

  React.useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (!open) return null

  const handleHeaderTouchStart = (event: React.TouchEvent) => {
    touchStartYRef.current = event.touches[0]?.clientY ?? null
  }

  const handleHeaderTouchEnd = (event: React.TouchEvent) => {
    if (touchStartYRef.current === null) return
    const endY = event.changedTouches[0]?.clientY ?? touchStartYRef.current
    if (endY - touchStartYRef.current > 48) {
      setOpen(false)
    }
    touchStartYRef.current = null
  }

  return (
    <div data-annotation-ui="true">
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 backdrop-blur-[2px] sm:p-5"
        onClick={() => setOpen(false)}
      >
        <div
          className="flex max-h-[75vh] w-full flex-col rounded-t-2xl border-t border-border/80 bg-background px-5 pb-[max(1.25rem,calc(0.75rem+env(safe-area-inset-bottom)))] pt-2.5 shadow-[0_-12px_40px_-12px_rgba(0,0,0,0.16)] animate-in fade-in-0 slide-in-from-bottom-4 duration-200 dark:shadow-[0_-16px_44px_-12px_rgba(0,0,0,0.65)] sm:max-w-lg sm:rounded-2xl sm:border sm:pb-5 sm:pt-4"
          onClick={(e) => e.stopPropagation()}
        >
          <div
            onTouchStart={handleHeaderTouchStart}
            onTouchEnd={handleHeaderTouchEnd}
            className="mb-3 shrink-0 border-b border-border/60 pb-2.5"
          >
            <div
              aria-hidden="true"
              className="mx-auto mb-2.5 h-1 w-9 rounded-full bg-border/80 sm:hidden"
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                <span>笔记</span>
                {annotations.length > 0 && (
                  <span className="text-xs font-normal tabular-nums text-muted-foreground">
                    {annotations.length}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="关闭笔记"
                className="-mr-1.5 inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground active:scale-95"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>
          <AnnotationList onNavigate={() => setOpen(false)} className="min-h-0 flex-1" />
        </div>
      </div>
    </div>
  )
}

export function AnnotationLayer() {
  return (
    <>
      <SelectionToolbar />
      <HighlightPopover />
      <MobileAnnotationDrawer />
    </>
  )
}
