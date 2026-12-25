'use client'

import { Columns2, Maximize2, Minimize2, Rows2 } from 'lucide-react'
import * as React from 'react'

import {
  BEFORE_BILINGUAL_MODE_CHANGE_EVENT,
  useBilingualMode,
} from '@/components/bilingual/BilingualProvider'
import { cn } from '@/lib/utils'

export type ReaderFontSize = 'sm' | 'md' | 'lg'
export type BilingualLayout = 'stacked' | 'split'

interface ReaderPreferences {
  fontSize: ReaderFontSize
  bilingualLayout: BilingualLayout
  focusMode: boolean
}

interface ReaderPreferencesContextValue extends ReaderPreferences {
  setFontSize: (size: ReaderFontSize) => void
  setBilingualLayout: (layout: BilingualLayout) => void
  setFocusMode: (enabled: boolean) => void
  toggleFocusMode: () => void
}

const STORAGE_KEY = 'lib-reader-prefs'

const DEFAULT_PREFS: ReaderPreferences = {
  fontSize: 'md',
  bilingualLayout: 'stacked',
  focusMode: false,
}

const ReaderPreferencesContext =
  React.createContext<ReaderPreferencesContextValue>({
    ...DEFAULT_PREFS,
    setFontSize: () => {},
    setBilingualLayout: () => {},
    setFocusMode: () => {},
    toggleFocusMode: () => {},
  })

function applyPreferencesToDom(
  prefs: ReaderPreferences,
  isBilingualMode: boolean,
) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (prefs.fontSize === 'md') {
    root.removeAttribute('data-reader-font')
  } else {
    root.setAttribute('data-reader-font', prefs.fontSize)
  }
  root.classList.toggle(
    'reader-bilingual-split',
    prefs.bilingualLayout === 'split' && isBilingualMode,
  )
  root.classList.toggle('reader-focus-mode', prefs.focusMode)
}

export function ReaderPreferencesProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const { mode } = useBilingualMode()
  const isBilingualMode = mode === 'en-zh' || mode === 'zh-en'
  const isBilingualModeRef = React.useRef(isBilingualMode)
  isBilingualModeRef.current = isBilingualMode
  const [prefs, setPrefs] = React.useState<ReaderPreferences>(DEFAULT_PREFS)
  const prefsRef = React.useRef<ReaderPreferences>(prefs)
  prefsRef.current = prefs

  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as Partial<ReaderPreferences>
      const fontSize: ReaderFontSize =
        parsed.fontSize === 'sm' || parsed.fontSize === 'lg' ? parsed.fontSize : 'md'
      const bilingualLayout: BilingualLayout =
        parsed.bilingualLayout === 'split' ? 'split' : 'stacked'
      const focusMode = parsed.focusMode === true
      const loaded: ReaderPreferences = { fontSize, bilingualLayout, focusMode }
      prefsRef.current = loaded
      setPrefs(loaded)
      applyPreferencesToDom(loaded, isBilingualModeRef.current)
    } catch {
      // Ignore storage errors
    }
  }, [])

  const useIsomorphicLayoutEffect =
    typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect

  useIsomorphicLayoutEffect(() => {
    applyPreferencesToDom(prefsRef.current, isBilingualMode)
  }, [isBilingualMode])

  const updatePrefs = React.useCallback(
    (next: Partial<ReaderPreferences>, lockScrollAnchor = false) => {
      const prev = prefsRef.current
      const merged: ReaderPreferences = { ...prev, ...next }
      if (
        merged.fontSize === prev.fontSize &&
        merged.bilingualLayout === prev.bilingualLayout &&
        merged.focusMode === prev.focusMode
      ) {
        return
      }
      if (lockScrollAnchor && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(BEFORE_BILINGUAL_MODE_CHANGE_EVENT))
      }
      prefsRef.current = merged
      applyPreferencesToDom(merged, isBilingualModeRef.current)
      setPrefs(merged)
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged))
      } catch {
        // Ignore storage errors
      }
    },
    [],
  )

  const setFontSize = React.useCallback(
    (fontSize: ReaderFontSize) => updatePrefs({ fontSize }, true),
    [updatePrefs],
  )

  const setBilingualLayout = React.useCallback(
    (bilingualLayout: BilingualLayout) => updatePrefs({ bilingualLayout }, true),
    [updatePrefs],
  )

  const setFocusMode = React.useCallback(
    (focusMode: boolean) => updatePrefs({ focusMode }, true),
    [updatePrefs],
  )

  const toggleFocusMode = React.useCallback(() => {
    updatePrefs({ focusMode: !prefsRef.current.focusMode }, true)
  }, [updatePrefs])

  // Keyboard shortcut: press F on reading pages (desktop) to toggle focus mode
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
      if (e.key.toLowerCase() !== 'f') return
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      if (!document.querySelector('.bi-article-content')) return
      if (!window.matchMedia('(min-width: 1024px)').matches) return
      e.preventDefault()
      toggleFocusMode()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toggleFocusMode])

  const value = React.useMemo(
    () => ({
      ...prefs,
      setFontSize,
      setBilingualLayout,
      setFocusMode,
      toggleFocusMode,
    }),
    [prefs, setFontSize, setBilingualLayout, setFocusMode, toggleFocusMode],
  )

  return (
    <ReaderPreferencesContext.Provider value={value}>
      {children}
    </ReaderPreferencesContext.Provider>
  )
}

export function useReaderPreferences() {
  return React.useContext(ReaderPreferencesContext)
}

const FONT_OPTIONS: Array<{ value: ReaderFontSize; label: string }> = [
  { value: 'sm', label: '小' },
  { value: 'md', label: '中' },
  { value: 'lg', label: '大' },
]

interface ReaderPreferencesControlsProps {
  variant?: 'panel' | 'compact'
  className?: string
}

export function ReaderPreferencesControls({
  variant = 'panel',
  className,
}: ReaderPreferencesControlsProps) {
  const { fontSize, setFontSize, focusMode, toggleFocusMode } =
    useReaderPreferences()

  if (variant === 'compact') {
    return (
      <div className={cn('space-y-1.5', className)}>
        <div className="text-xs font-medium text-muted-foreground">字号</div>
        <div
          role="radiogroup"
          aria-label="正文字号"
          className="grid w-full grid-cols-3 gap-1 rounded-lg bg-muted/45 p-1"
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
                  'min-h-10 rounded-md px-2.5 py-2 text-xs font-medium transition-colors',
                  active
                    ? 'bg-background text-foreground ring-1 ring-border/50'
                    : 'text-muted-foreground hover:bg-background/50 hover:text-foreground',
                )}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div className={cn('mt-2.5 space-y-2 text-[11px]', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-muted-foreground">字号</span>
        <div
          role="radiogroup"
          aria-label="正文字号"
          className="inline-grid grid-cols-3 gap-0.5 rounded-lg border border-border/50 bg-muted/35 p-0.5"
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
                  'h-6 min-w-[32px] rounded-[6px] px-2 font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                  active
                    ? 'bg-background text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.05)] ring-1 ring-border/45 dark:bg-card'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="hidden items-center justify-between gap-2 lg:flex">
        <div className="flex items-center gap-1.5 font-medium text-muted-foreground">
          <span>专注</span>
          <kbd
            title="按 F 键切换专注阅读模式"
            className="rounded border border-border/70 bg-muted/45 px-1 py-[1px] font-mono text-[10px] font-normal leading-none text-muted-foreground/75"
          >
            F
          </kbd>
        </div>
        <button
          type="button"
          onClick={toggleFocusMode}
          aria-pressed={focusMode}
          title={focusMode ? '退出专注阅读模式 (F)' : '隐藏侧栏，专注阅读 (F)'}
          className={cn(
            'inline-flex h-6 items-center gap-1 rounded-[6px] border px-2 font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
            focusMode
              ? 'border-primary/35 bg-primary/[0.08] text-primary'
              : 'border-border/50 bg-muted/35 text-muted-foreground hover:border-border hover:bg-background hover:text-foreground',
          )}
        >
          <Maximize2 className="h-3 w-3" strokeWidth={1.75} />
          <span>{focusMode ? '已开启' : '沉浸宽栏'}</span>
        </button>
      </div>
    </div>
  )
}

export function ReaderFocusFloatingBar() {
  const { mode, cycleMode } = useBilingualMode()
  const { focusMode, setFocusMode, bilingualLayout, setBilingualLayout } =
    useReaderPreferences()

  if (!focusMode) return null

  const isBilingual = mode === 'en-zh' || mode === 'zh-en'
  const modeLabel =
    mode === 'en' ? '原文' : mode === 'zh' ? '中文' : mode === 'en-zh' ? '原/中' : '中/原'

  return (
    <div
      data-annotation-ui="true"
      data-print-hidden="true"
      className="lib-print-hidden fixed right-6 top-[74px] z-30 hidden items-center gap-1 rounded-lg border border-border/80 bg-background/85 px-1.5 py-1 text-[11px] text-muted-foreground shadow-sm backdrop-blur-md transition-opacity hover:border-border hover:bg-background/95 hover:text-foreground lg:inline-flex dark:bg-card/85 dark:hover:bg-card/95"
    >
      <button
        type="button"
        onClick={cycleMode}
        title="切换阅读视图 (B)"
        className="inline-flex h-6 items-center gap-1 rounded-md px-2 font-medium transition-colors hover:bg-muted hover:text-foreground"
      >
        <span>{modeLabel}</span>
        <kbd className="rounded border border-border/70 bg-muted/50 px-1 py-[1px] font-mono text-[9.5px] font-normal leading-none text-muted-foreground/80">
          B
        </kbd>
      </button>

      {isBilingual && (
        <button
          type="button"
          onClick={() =>
            setBilingualLayout(bilingualLayout === 'split' ? 'stacked' : 'split')
          }
          title={bilingualLayout === 'split' ? '切换为上下对照' : '切换为左右分栏对照'}
          aria-label={bilingualLayout === 'split' ? '切换为上下对照' : '切换为左右分栏对照'}
          className="inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground"
        >
          {bilingualLayout === 'split' ? (
            <Columns2 className="h-3.5 w-3.5" strokeWidth={1.75} />
          ) : (
            <Rows2 className="h-3.5 w-3.5" strokeWidth={1.75} />
          )}
        </button>
      )}

      <span className="h-3.5 w-px bg-border/70" aria-hidden="true" />

      <button
        type="button"
        onClick={() => setFocusMode(false)}
        title="退出专注阅读模式 (F)"
        className="inline-flex h-6 items-center gap-1 rounded-md px-2 font-medium text-foreground/85 transition-colors hover:bg-muted hover:text-foreground"
      >
        <Minimize2 className="h-3 w-3" strokeWidth={1.75} />
        <span>退出专注</span>
        <kbd className="rounded border border-border/70 bg-muted/50 px-1 py-[1px] font-mono text-[9.5px] font-normal leading-none text-muted-foreground/80">
          F
        </kbd>
      </button>
    </div>
  )
}
