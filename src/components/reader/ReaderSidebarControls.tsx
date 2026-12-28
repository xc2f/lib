'use client'

import { Columns2, Maximize2, Rows2, SlidersHorizontal } from 'lucide-react'
import * as React from 'react'

import { useBilingualMode } from '@/components/bilingual/BilingualProvider'
import {
  type ReaderFontSize,
  useReaderPreferences,
} from '@/components/reader/ReaderPreferencesProvider'
import { cn } from '@/lib/utils'

const READING_SCOPES = [
  { value: 'original', label: '原文' },
  { value: 'translation', label: '中文' },
  { value: 'bilingual', label: '双语' },
] as const

const FONT_OPTIONS: Array<{ value: ReaderFontSize; label: string }> = [
  { value: 'sm', label: '小' },
  { value: 'md', label: '中' },
  { value: 'lg', label: '大' },
]

interface ReaderSidebarControlsProps {
  hasBilingual?: boolean
  className?: string
}

export function ReaderSidebarControls({
  hasBilingual = true,
  className,
}: ReaderSidebarControlsProps) {
  const { mode, lastBilingualMode, setMode } = useBilingualMode()
  const {
    fontSize,
    setFontSize,
    bilingualLayout,
    setBilingualLayout,
    focusMode,
    toggleFocusMode,
  } = useReaderPreferences()

  const [open, setOpen] = React.useState(false)
  const containerRef = React.useRef<HTMLDivElement>(null)

  const scope = mode === 'zh' ? 'translation' : mode === 'en' ? 'original' : 'bilingual'
  const isSplit = bilingualLayout === 'split'
  const bilingualOrderOptions = isSplit
    ? ([
        { value: 'en-zh', label: '原文在左' },
        { value: 'zh-en', label: '中文在左' },
      ] as const)
    : ([
        { value: 'en-zh', label: '原文在上' },
        { value: 'zh-en', label: '中文在上' },
      ] as const)

  const selectScope = (next: (typeof READING_SCOPES)[number]['value']) => {
    if (next === 'translation') setMode('zh')
    else if (next === 'original') setMode('en')
    else if (mode !== 'en-zh' && mode !== 'zh-en') {
      setMode(lastBilingualMode)
    }
  }

  React.useEffect(() => {
    if (!open) return

    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
      }
    }

    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div
      ref={containerRef}
      data-annotation-ui="true"
      className={cn('relative flex items-center gap-1.5', className)}
    >
      {hasBilingual ? (
        <div
          role="radiogroup"
          aria-label="显示范围"
          className="lib-surface-recessed grid min-w-0 flex-1 grid-cols-3 gap-0.5 rounded-lg p-0.5"
        >
          {READING_SCOPES.map((item) => {
            const active = scope === item.value
            return (
              <button
                key={item.value}
                type="button"
                role="radio"
                aria-checked={active}
                title={`${item.label}（快捷键 B 切换）`}
                onClick={() => selectScope(item.value)}
                className={cn(
                  'h-7 rounded-[6px] px-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                  active
                    ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(28,24,18,0.09)] ring-1 ring-border/80'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item.label}
              </button>
            )
          })}
        </div>
      ) : (
        <div
          role="radiogroup"
          aria-label="正文字号"
          className="lib-surface-recessed grid min-w-0 flex-1 grid-cols-3 gap-0.5 rounded-lg p-0.5"
        >
          {FONT_OPTIONS.map((opt) => {
            const active = fontSize === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={active}
                title={`字号：${opt.label}`}
                onClick={() => setFontSize(opt.value)}
                className={cn(
                  'h-7 rounded-[6px] px-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                  active
                    ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(28,24,18,0.09)] ring-1 ring-border/80'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      )}

      <div className="flex shrink-0 items-center gap-0.5">
        {hasBilingual && (
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-expanded={open}
            aria-haspopup="dialog"
            aria-label="阅读显示设置"
            title="阅读显示设置"
            className={cn(
              'inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
              open
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setOpen(false)
            toggleFocusMode()
          }}
          aria-pressed={focusMode}
          aria-label={focusMode ? '退出专注阅读' : '专注阅读'}
          title={focusMode ? '退出专注阅读 (F)' : '专注阅读 (F)'}
          className={cn(
            'hidden h-7 w-7 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 lg:inline-flex',
            focusMode
              ? 'bg-primary/[0.08] text-primary'
              : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
          )}
        >
          <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      </div>

      {hasBilingual && open && (
        <div
          role="dialog"
          aria-label="阅读显示设置"
          className="lib-surface-popover absolute right-0 top-full z-40 mt-2 w-[240px] rounded-xl bg-card p-3 text-xs animate-in fade-in-0 zoom-in-95 duration-150"
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="shrink-0 text-[11.5px] text-muted-foreground">字号</span>
              <div
                role="radiogroup"
                aria-label="正文字号"
                className="lib-surface-recessed grid w-[148px] grid-cols-3 gap-0.5 rounded-md p-0.5"
              >
                {FONT_OPTIONS.map((opt) => {
                  const active = fontSize === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setFontSize(opt.value)}
                      className={cn(
                        'h-6 rounded-[5px] text-[11.5px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                        active
                          ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(28,24,18,0.09)] ring-1 ring-border/80'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {scope === 'bilingual' && (
              <>
                <div className="flex items-center justify-between gap-3">
                  <span className="shrink-0 text-[11.5px] text-muted-foreground">排版</span>
                  <div
                    role="radiogroup"
                    aria-label="双语排版"
                    className="lib-surface-recessed grid w-[148px] grid-cols-2 gap-0.5 rounded-md p-0.5"
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={bilingualLayout === 'stacked'}
                      onClick={() => setBilingualLayout('stacked')}
                      className={cn(
                        'inline-flex h-6 items-center justify-center gap-1 rounded-[5px] text-[11.5px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                        bilingualLayout === 'stacked'
                          ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(28,24,18,0.09)] ring-1 ring-border/80'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <Rows2 className="h-3 w-3" strokeWidth={1.75} />
                      <span>上下</span>
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={bilingualLayout === 'split'}
                      onClick={() => setBilingualLayout('split')}
                      className={cn(
                        'inline-flex h-6 items-center justify-center gap-1 rounded-[5px] text-[11.5px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                        bilingualLayout === 'split'
                          ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(28,24,18,0.09)] ring-1 ring-border/80'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <Columns2 className="h-3 w-3" strokeWidth={1.75} />
                      <span>分栏</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="shrink-0 text-[11.5px] text-muted-foreground">顺序</span>
                  <div
                    role="radiogroup"
                    aria-label="双语顺序"
                    className="lib-surface-recessed grid w-[148px] grid-cols-2 gap-0.5 rounded-md p-0.5"
                  >
                    {bilingualOrderOptions.map((item) => {
                      const active = mode === item.value
                      return (
                        <button
                          key={item.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setMode(item.value)}
                          className={cn(
                            'h-6 whitespace-nowrap rounded-[5px] px-1 text-[11px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                            active
                              ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(28,24,18,0.09)] ring-1 ring-border/80'
                              : 'text-muted-foreground hover:text-foreground',
                          )}
                        >
                          {item.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-border/75 pt-2 text-[11px] text-muted-foreground/85">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-border bg-muted/70 px-1 py-[1px] font-mono text-[10px] leading-none shadow-[0_1px_0_hsl(var(--border))]">
                B
              </kbd>
              <span>切换视图</span>
            </span>
            <span className="hidden items-center gap-1 lg:inline-flex">
              <kbd className="rounded border border-border bg-muted/70 px-1 py-[1px] font-mono text-[10px] leading-none shadow-[0_1px_0_hsl(var(--border))]">
                F
              </kbd>
              <span>专注阅读</span>
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
