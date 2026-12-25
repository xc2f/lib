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
  Sparkles,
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
  PRIVATE_BAR_STRIPE_STYLE,
  PRIVATE_DOT_STRIPE_STYLE,
} from '@/lib/annotations'
import { cn } from '@/lib/utils'
import type { LibAnnotation, LibAnnotationColor, LibAnnotationVisibility } from '@/types/cms'

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect

let lastUsedColor: LibAnnotationColor = 'amber'

function SelectionToolbar() {
  const {
    pendingSelection,
    clearPendingSelection,
    createAnnotation,
    setDraftHighlight,
    role,
    entryTitle,
  } = useAnnotations()
  const pinnedCtx = useOptionalPinnedBlocks()
  const [noteOpen, setNoteOpen] = React.useState(false)
  const [selectedColor, setSelectedColor] = React.useState<LibAnnotationColor>(lastUsedColor)
  const [savingColor, setSavingColor] = React.useState<LibAnnotationColor | null>(null)
  const [noteText, setNoteText] = React.useState('')
  const [visibility, setVisibility] = React.useState<LibAnnotationVisibility>('public')
  const [saving, setSaving] = React.useState(false)
  const [copied, setCopied] = React.useState(false)
  const [copiedPrompt, setCopiedPrompt] = React.useState(false)
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null)
  const copyTimerRef = React.useRef<number | null>(null)
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null)

  React.useEffect(() => {
    if (!noteOpen || !pendingSelection) {
      setDraftHighlight(null)
      return
    }
    setDraftHighlight({
      anchor: pendingSelection.anchor,
      color: selectedColor,
      visibility: role === 'member' ? 'private' : visibility,
    })
    return () => {
      setDraftHighlight(null)
    }
  }, [noteOpen, pendingSelection, selectedColor, visibility, role, setDraftHighlight])

  React.useEffect(() => {
    if (!noteOpen) return
    textareaRef.current?.focus({ preventScroll: true })
  }, [noteOpen])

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
    setCopiedPrompt(false)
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

  React.useEffect(() => {
    if (!pendingSelection) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return
      event.preventDefault()
      clearPendingSelection()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [pendingSelection, clearPendingSelection])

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
  const estimatedToolbarWidth = noteOpen
    ? Math.min(420, viewportWidth - 24)
    : pinnedCtx
      ? 248
      : 216
  const left = clamp(
    docRect.left + docRect.width / 2 - estimatedToolbarWidth / 2,
    12,
    Math.max(12, viewportWidth - estimatedToolbarWidth - 12),
  )
  const placeBelow = docRect.viewportTop < (noteOpen ? 320 : 72)
  const top = placeBelow ? docRect.bottom + 8 : docRect.top - 8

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
      blockId: anchor.blockId,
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

  const handleCopyAiPrompt = async () => {
    if (copiedPrompt) return
    const pageUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : ''
    const prompt = [
      `我正在阅读《${entryTitle}》${pageUrl ? `（${pageUrl}）` : ''}，请结合上下文帮我深入解释下面这段内容：`,
      '',
      `> ${anchor.exact.replace(/\n/g, '\n> ')}`,
      '',
      '请说明核心概念、背后的直觉以及容易忽略的细节。',
    ].join('\n')

    let ok = false
    try {
      await navigator.clipboard.writeText(prompt)
      ok = true
    } catch {
      try {
        const textarea = document.createElement('textarea')
        textarea.value = prompt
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

    setCopiedPrompt(true)
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null
      setCopiedPrompt(false)
      clearPendingSelection()
    }, 800)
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
              width: noteOpen ? estimatedToolbarWidth : 'max-content',
              transform: placeBelow ? undefined : 'translateY(-100%)',
            }
      }
      className={cn(
        'z-50',
        isMobile &&
          (noteOpen
            ? 'fixed inset-x-3 bottom-[max(1.25rem,calc(0.5rem+env(safe-area-inset-bottom)))] mx-auto max-w-md'
            : 'fixed inset-x-3 bottom-[max(1.25rem,calc(0.5rem+env(safe-area-inset-bottom)))] mx-auto w-fit max-w-[calc(100vw-1.5rem)]'),
      )}
    >
      <div
        className={cn(
          'lib-surface-popover animate-in fade-in-0 duration-100 bg-card text-card-foreground',
          isMobile
            ? noteOpen
              ? 'rounded-2xl'
              : 'rounded-xl'
            : noteOpen
              ? 'rounded-xl'
              : 'rounded-[10px]',
        )}
      >
      {!noteOpen ? (
        <div
          className={cn(
            'flex items-center',
            isMobile ? 'gap-1.5 px-2.5 py-1.5' : 'gap-1.5 px-2 py-1',
          )}
        >
          <div className={cn('flex items-center', isMobile ? 'gap-2' : 'gap-1.5 px-0.5')}>
            {ANNOTATION_COLORS.map((c) => {
              const isSavingThis = savingColor === c.id
              const isPrivateQuick = role === 'member'
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={saving}
                  onClick={() => void handleQuickHighlight(c.id)}
                  title={`使用${c.label}色划线`}
                  aria-label={`使用${c.label}色划线`}
                  aria-busy={isSavingThis}
                  style={isPrivateQuick ? PRIVATE_DOT_STRIPE_STYLE : undefined}
                  className={cn(
                    'inline-flex items-center justify-center rounded-full ring-1 ring-inset ring-black/10 transition-all hover:scale-105 active:scale-95 disabled:hover:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 dark:ring-white/15',
                    isMobile ? 'h-5 w-5' : 'h-[18px] w-[18px]',
                    isPrivateQuick ? c.privateDotClass : c.dotClass,
                    saving && !isSavingThis ? 'opacity-50' : 'opacity-90 hover:opacity-100',
                  )}
                >
                  {isSavingThis && (
                    <Loader2
                      className={cn(
                        'h-2.5 w-2.5 animate-spin',
                        isPrivateQuick
                          ? 'text-foreground drop-shadow-[0_0_2px_hsl(var(--card))]'
                          : 'text-white drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.45)]',
                      )}
                      strokeWidth={2.75}
                    />
                  )}
                </button>
              )
            })}
          </div>

          <span className="h-3.5 w-px bg-border/75" aria-hidden="true" />

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => setNoteOpen(true)}
              className={cn(
                'inline-flex items-center gap-1 text-xs font-medium text-foreground/90 transition-colors hover:bg-muted/80 hover:text-foreground active:scale-95',
                isMobile ? 'h-8 rounded-lg px-2.5' : 'h-7 rounded-md px-2',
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
                  isMobile ? 'h-8 w-8 rounded-lg' : 'h-7 w-7 rounded-md',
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
                isMobile ? 'h-8 w-8 rounded-lg' : 'h-7 w-7 rounded-md',
              )}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-[#4D8260] dark:text-[#78AE8B]" strokeWidth={2.25} />
              ) : (
                <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleCopyAiPrompt()}
              title={copiedPrompt ? '已复制 AI 提问模板' : '复制为带上下文的 AI 提问'}
              aria-label={copiedPrompt ? '已复制 AI 提问模板' : '复制为带上下文的 AI 提问'}
              className={cn(
                'inline-flex items-center justify-center text-muted-foreground transition-colors hover:bg-muted/80 hover:text-primary active:scale-95',
                isMobile ? 'h-8 w-8 rounded-lg' : 'h-7 w-7 rounded-md',
              )}
            >
              {copiedPrompt ? (
                <Check className="h-3.5 w-3.5 text-[#4D8260] dark:text-[#78AE8B]" strokeWidth={2.25} />
              ) : (
                <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
            </button>

            {isMobile && (
              <button
                type="button"
                onClick={clearPendingSelection}
                aria-label="关闭划线工具条"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground/75 transition-colors hover:bg-muted/80 hover:text-foreground active:scale-95"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={handleSaveWithNote} className={cn('space-y-3', isMobile ? 'p-4' : 'p-3.5')}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {ANNOTATION_COLORS.map((c) => {
                const isSelected = selectedColor === c.id
                const isPrivateDraft = role === 'member' || visibility === 'private'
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
                    style={isPrivateDraft ? PRIVATE_DOT_STRIPE_STYLE : undefined}
                    className={cn(
                      'inline-flex h-[18px] w-[18px] items-center justify-center rounded-full ring-1 ring-inset ring-black/10 transition-all dark:ring-white/15',
                      isPrivateDraft ? c.privateDotClass : c.dotClass,
                      isSelected
                        ? 'scale-110'
                        : 'opacity-70 hover:opacity-100',
                    )}
                  >
                    {isSelected && (
                      <Check
                        className={cn(
                          'h-2.5 w-2.5',
                          isPrivateDraft
                            ? 'text-foreground drop-shadow-[0_0_2px_hsl(var(--card))]'
                            : 'text-white drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.45)]',
                        )}
                        strokeWidth={3}
                      />
                    )}
                  </button>
                )
              })}
            </div>

            {role === 'admin' && (
              <button
                type="button"
                onClick={() =>
                  setVisibility((prev) => (prev === 'public' ? 'private' : 'public'))
                }
                title={visibility === 'public' ? '当前公开可见，点击切换私有' : '当前私有，点击切换公开'}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors',
                  visibility === 'private'
                    ? 'border-foreground/20 bg-muted/85 text-foreground'
                    : 'border-border/85 bg-muted/45 text-muted-foreground hover:bg-muted/80 hover:text-foreground',
                )}
              >
                {visibility === 'public' ? (
                  <>
                    <Eye className="h-3 w-3" strokeWidth={1.75} />
                    <span>公开</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3 w-3" strokeWidth={1.75} />
                    <span>私有</span>
                  </>
                )}
              </button>
            )}
          </div>

          {(() => {
            const selectedMeta = getAnnotationColorMeta(selectedColor)
            const isPrivateDraft = role === 'member' || visibility === 'private'
            return (
              <div className="flex items-stretch gap-2">
                <span
                  aria-hidden="true"
                  style={isPrivateDraft ? PRIVATE_BAR_STRIPE_STYLE : undefined}
                  className={cn(
                    'my-0.5 shrink-0 rounded-full transition-colors',
                    isPrivateDraft
                      ? cn('w-[3px]', selectedMeta.softBgClass, selectedMeta.barTextClass)
                      : cn('w-[2.5px]', selectedMeta.barClass),
                  )}
                />
                <p className="line-clamp-2 min-w-0 flex-1 text-xs leading-relaxed text-muted-foreground">
                  {anchor.exact}
                </p>
              </div>
            )
          })()}

          <textarea
            ref={textareaRef}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !saving) {
                e.preventDefault()
                e.currentTarget.form?.requestSubmit()
              }
            }}
            rows={5}
            maxLength={4000}
            placeholder="写下你的批注（支持 Markdown 与 $公式$）..."
            className="lib-scrollbar min-h-[124px] max-h-[40vh] w-full resize-y rounded-lg border border-border/80 bg-muted/40 px-3 py-2.5 text-[13.5px] leading-relaxed text-foreground placeholder:text-muted-foreground/65 transition-colors focus:border-primary/45 focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/10 dark:bg-background/50 dark:focus:bg-background/80"
          />

          {errorMsg && <p className="text-[11px] text-red-600 dark:text-red-400">{errorMsg}</p>}

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="hidden text-[11px] text-muted-foreground/65 sm:inline-flex sm:items-center sm:gap-1">
              <kbd className="rounded border border-border bg-muted/65 px-1 py-[1px] font-mono text-[9.5px] leading-none text-muted-foreground shadow-[0_1px_0_hsl(var(--border))]">
                ⌘/Ctrl ↵
              </kbd>
              <span>保存</span>
            </span>
            <div className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={clearPendingSelection}
                className="min-h-8 rounded-md px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground sm:min-h-0 sm:px-2.5 sm:py-1"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-8 rounded-md bg-foreground px-3.5 py-1.5 text-xs font-medium text-background shadow-[0_1px_2px_rgba(28,24,18,0.2)] transition-opacity hover:opacity-90 disabled:opacity-50 sm:min-h-0 sm:px-3 sm:py-1"
              >
                {saving ? '保存中...' : '保存'}
              </button>
            </div>
          </div>
        </form>
      )}
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(toolbar, document.body) : toolbar
}

function PopoverAnnotationItem({
  item,
  editing,
  showExcerpt,
  showCloseButton,
  onClose,
  onEditingChange,
}: {
  item: LibAnnotation
  editing: boolean
  showExcerpt?: boolean
  showCloseButton?: boolean
  onClose?: () => void
  onEditingChange: (editing: boolean) => void
}) {
  const { unlocked, role, updateAnnotation, deleteAnnotation } = useAnnotations()
  const [noteDraft, setNoteDraft] = React.useState(item.note)
  const [busy, setBusy] = React.useState(false)
  const [savingColor, setSavingColor] = React.useState<LibAnnotationColor | null>(null)
  const [savingVisibility, setSavingVisibility] = React.useState(false)
  const [deleting, setDeleting] = React.useState(false)
  const [confirmDelete, setConfirmDelete] = React.useState(false)
  const [hasBottomFade, setHasBottomFade] = React.useState(false)
  const confirmTimerRef = React.useRef<number | null>(null)
  const noteScrollRef = React.useRef<HTMLDivElement | null>(null)
  const editTextareaRef = React.useRef<HTMLTextAreaElement | null>(null)

  React.useEffect(() => {
    if (!editing) return
    editTextareaRef.current?.focus({ preventScroll: true })
  }, [editing])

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

  const colorMeta = getAnnotationColorMeta(item.color)

  const handleSaveNote = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    const updated = await updateAnnotation(item.id, { note: noteDraft })
    setBusy(false)
    if (updated) onEditingChange(false)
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
    setSavingVisibility(true)
    await updateAnnotation(item.id, {
      visibility: item.visibility === 'public' ? 'private' : 'public',
    })
    setSavingVisibility(false)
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
    setDeleting(true)
    await deleteAnnotation(item.id)
    setDeleting(false)
    setBusy(false)
  }

  const hasNote = item.note.trim().length > 0
  const isPrivate = item.visibility === 'private'

  // Compact single-row pill for a pure highlight (no note) in single-item unlocked mode
  if (!showExcerpt && !hasNote && !editing && unlocked) {
    return (
      <div className="flex items-center gap-1.5">
        <div className="flex items-center gap-1.5 px-0.5">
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
                style={isPrivate ? PRIVATE_DOT_STRIPE_STYLE : undefined}
                className={cn(
                  'inline-flex h-[18px] w-[18px] items-center justify-center rounded-full ring-1 ring-inset ring-black/10 transition-all hover:scale-105 active:scale-95 disabled:hover:scale-100 dark:ring-white/15',
                  isPrivate ? c.privateDotClass : c.dotClass,
                  isSelected || isSavingThis
                    ? 'opacity-100'
                    : 'opacity-75 hover:opacity-100',
                )}
              >
                {isSavingThis ? (
                  <Loader2
                    className={cn(
                      'h-2.5 w-2.5 animate-spin',
                      isPrivate
                        ? 'text-foreground drop-shadow-[0_0_2px_hsl(var(--card))]'
                        : 'text-white drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.45)]',
                    )}
                    strokeWidth={2.75}
                  />
                ) : isSelected ? (
                  <Check
                    className={cn(
                      'h-2.5 w-2.5',
                      isPrivate
                        ? 'text-foreground drop-shadow-[0_0_2px_hsl(var(--card))]'
                        : 'text-white drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.45)]',
                    )}
                    strokeWidth={3}
                  />
                ) : null}
              </button>
            )
          })}
        </div>

        <span className="h-3.5 w-px bg-border/75" aria-hidden="true" />

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onEditingChange(true)}
            className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs font-medium text-foreground/90 transition-colors hover:bg-muted/80 hover:text-foreground active:scale-95"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>批注</span>
          </button>
          {role === 'admin' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleToggleVisibility()}
              title={item.visibility === 'public' ? '公开可见（点击切为私有）' : '私有（点击切为公开）'}
              aria-label={item.visibility === 'public' ? '切换为私有' : '切换为公开'}
              aria-busy={savingVisibility}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground active:scale-95 disabled:opacity-60"
            >
              {savingVisibility ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
              ) : item.visibility === 'public' ? (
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
            aria-busy={deleting}
            className={cn(
              'inline-flex h-7 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md transition-colors active:scale-95 disabled:opacity-60',
              confirmDelete || deleting
                ? 'bg-red-500/15 px-2 text-[11px] font-medium text-red-600 hover:bg-red-500/20 dark:text-red-400'
                : 'w-7 text-muted-foreground hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400',
            )}
          >
            {deleting ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin" strokeWidth={2.2} />
                <span>删除中</span>
              </>
            ) : confirmDelete ? (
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
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground/75 transition-colors hover:bg-muted/80 hover:text-foreground active:scale-95"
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
              className={cn(
                'h-3 shrink-0 rounded-full',
                isPrivate
                  ? cn('w-[3px]', colorMeta.softBgClass, colorMeta.barTextClass)
                  : cn('w-[2.5px]', colorMeta.barClass),
              )}
              style={isPrivate ? PRIVATE_BAR_STRIPE_STYLE : undefined}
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
                title="私有"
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
        <form onSubmit={handleSaveNote} className="space-y-2.5">
          <textarea
            ref={editTextareaRef}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !busy) {
                e.preventDefault()
                e.currentTarget.form?.requestSubmit()
              }
            }}
            rows={5}
            maxLength={4000}
            placeholder="写下你的批注（支持 Markdown 与 $公式$）..."
            className="lib-scrollbar min-h-[124px] max-h-[40vh] w-full resize-y rounded-lg border border-border/80 bg-muted/40 px-3 py-2.5 text-[13.5px] leading-relaxed text-foreground placeholder:text-muted-foreground/65 transition-colors focus:border-primary/45 focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/10 dark:bg-background/50 dark:focus:bg-background/80"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="hidden text-[11px] text-muted-foreground/65 sm:inline-flex sm:items-center sm:gap-1">
              <kbd className="rounded border border-border bg-muted/65 px-1 py-[1px] font-mono text-[9.5px] leading-none text-muted-foreground shadow-[0_1px_0_hsl(var(--border))]">
                ⌘/Ctrl ↵
              </kbd>
              <span>保存</span>
            </span>
            <div className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setNoteDraft(item.note)
                  onEditingChange(false)
                }}
                className="rounded-md px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-foreground px-3 py-1 text-xs font-medium text-background shadow-[0_1px_2px_rgba(28,24,18,0.2)] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {busy ? '保存中...' : '保存'}
              </button>
            </div>
          </div>
        </form>
      ) : hasNote ? (
        <div>
          {!showExcerpt && showCloseButton && onClose && (
            <div className="-mr-1.5 -mt-1.5 mb-1 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭笔记"
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground/70 transition-colors hover:bg-muted/80 hover:text-foreground active:scale-95"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          )}

          <div className="relative">
            <div
              ref={noteScrollRef}
              onScroll={updateBottomFade}
              className="lib-scrollbar max-h-[220px] overflow-y-auto overscroll-contain pr-1"
            >
              <InlineMarkdown
                content={item.note}
                className="break-words [overflow-wrap:anywhere] text-[13.5px] leading-[1.7] text-foreground/95 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 prose-p:my-1.5 prose-p:text-[13.5px] prose-p:leading-[1.7] prose-ul:my-1.5 prose-ol:my-1.5 prose-li:my-0.5 prose-blockquote:my-1.5 prose-pre:my-1.5 prose-pre:overflow-x-auto prose-pre:text-xs"
              />
            </div>
            {hasBottomFade && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-card via-card/80 to-transparent"
              />
            )}
          </div>
        </div>
      ) : null}

      {/* Footer actions (unlocked only) */}
      {unlocked && !editing && (
        <div className="flex items-center justify-between border-t border-border/75 pt-2.5">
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
                  style={isPrivate ? PRIVATE_DOT_STRIPE_STYLE : undefined}
                  className={cn(
                    'inline-flex h-[18px] w-[18px] items-center justify-center rounded-full ring-1 ring-inset ring-black/10 transition-all dark:ring-white/15',
                    isPrivate ? c.privateDotClass : c.dotClass,
                    isSelected || isSavingThis
                      ? 'scale-110'
                      : 'opacity-65 hover:opacity-100',
                  )}
                >
                  {isSavingThis ? (
                    <Loader2
                      className={cn(
                        'h-2.5 w-2.5 animate-spin',
                        isPrivate
                          ? 'text-foreground drop-shadow-[0_0_2px_hsl(var(--card))]'
                          : 'text-white drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.45)]',
                      )}
                      strokeWidth={2.75}
                    />
                  ) : isSelected ? (
                    <Check
                      className={cn(
                        'h-2.5 w-2.5',
                        isPrivate
                          ? 'text-foreground drop-shadow-[0_0_2px_hsl(var(--card))]'
                          : 'text-white drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.45)]',
                      )}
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
              onClick={() => onEditingChange(true)}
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
                title={item.visibility === 'public' ? '公开可见（点击切为私有）' : '私有（点击切为公开）'}
                aria-label={item.visibility === 'public' ? '切换为私有' : '切换为公开'}
                aria-busy={savingVisibility}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-60"
              >
                {savingVisibility ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
                ) : item.visibility === 'public' ? (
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
              aria-busy={deleting}
              className={cn(
                'inline-flex h-6 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md transition-colors disabled:opacity-60',
                confirmDelete || deleting
                  ? 'bg-red-500/15 px-2 text-[11px] font-medium text-red-600 hover:bg-red-500/20 dark:text-red-400'
                  : 'w-6 text-muted-foreground hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400',
              )}
            >
              {deleting ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" strokeWidth={2.2} />
                  <span>删除中</span>
                </>
              ) : confirmDelete ? (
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
  const [editingIds, setEditingIds] = React.useState<Set<string>>(() => new Set())

  const setItemEditing = React.useCallback((id: string, isEditing: boolean) => {
    setEditingIds((prev) => {
      const has = prev.has(id)
      if (has === isEditing) return prev
      const next = new Set(prev)
      if (isEditing) next.add(id)
      else next.delete(id)
      return next
    })
  }, [])

  React.useEffect(() => {
    setEditingIds(new Set())
  }, [activePopover])

  const editingCount = editingIds.size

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
      if (event.key !== 'Escape' || event.isComposing) return
      event.preventDefault()
      closePopover()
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
    ? 230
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
      : isCompactPureHighlight
        ? docRect.viewportTop < 72
        : docRect.viewportBottom + (editingCount > 0 ? 320 : 240) < viewportHeight ||
          docRect.viewportTop < (editingCount > 0 ? 320 : 220)
  const top = placeBelow
    ? docRect.bottom + (isCompactPureHighlight ? 8 : 10)
    : docRect.top - (isCompactPureHighlight ? 8 : 10)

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
        'z-50',
        isMobile &&
          (isCompactPureHighlight
            ? 'fixed inset-x-3 bottom-[max(1.25rem,calc(0.5rem+env(safe-area-inset-bottom)))] mx-auto w-fit max-w-[calc(100vw-1.5rem)]'
            : 'fixed inset-x-3 bottom-[max(1.25rem,calc(0.5rem+env(safe-area-inset-bottom)))] mx-auto max-w-md'),
      )}
    >
      <div
        className={cn(
          'lib-surface-popover lib-scrollbar max-h-[70vh] overflow-y-auto overscroll-contain animate-in fade-in-0 duration-100 bg-card text-card-foreground',
          isMobile
            ? isCompactPureHighlight
              ? 'rounded-xl px-2.5 py-1.5'
              : 'rounded-2xl p-4'
            : isCompactPureHighlight
              ? 'rounded-[10px] px-2 py-1'
              : 'rounded-xl px-3.5 py-3',
        )}
      >
        {isMultiple && (
          <div className="mb-2 flex items-center justify-between border-b border-border/75 pb-2">
            <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
              {annotations.length} 条重叠笔记
            </span>
            <button
              type="button"
              onClick={closePopover}
              aria-label="关闭笔记"
              className="-mr-1 inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground/75 transition-colors hover:bg-muted hover:text-foreground"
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
              editing={editingIds.has(item.id)}
              showExcerpt={isMultiple}
              showCloseButton={!isMultiple && isMobile}
              onClose={closePopover}
              onEditingChange={(next) => setItemEditing(item.id, next)}
            />
          ))}
        </div>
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

  useIsomorphicLayoutEffect(() => {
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
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 backdrop-blur-[2px] sm:p-5"
        onClick={() => setOpen(false)}
      >
        <div
          className="flex max-h-[75vh] w-full flex-col rounded-t-2xl border-t border-border bg-card px-5 pb-[max(1.25rem,calc(0.75rem+env(safe-area-inset-bottom)))] pt-3.5 shadow-[0_-12px_40px_-12px_rgba(28,24,18,0.18)] animate-in fade-in-0 slide-in-from-bottom-4 duration-200 dark:shadow-[0_-16px_44px_-12px_rgba(0,0,0,0.7)] sm:max-w-lg sm:rounded-2xl sm:border sm:pb-5 sm:pt-4"
          onClick={(e) => e.stopPropagation()}
        >
          <div
            onTouchStart={handleHeaderTouchStart}
            onTouchEnd={handleHeaderTouchEnd}
            className="mb-3 shrink-0 border-b border-border/80 pb-2.5"
          >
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
                className="-mr-1.5 inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground active:scale-95"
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
