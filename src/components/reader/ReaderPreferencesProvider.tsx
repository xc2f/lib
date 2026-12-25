'use client'

import * as React from 'react'

import { cn } from '@/lib/utils'

export type ReaderFontSize = 'sm' | 'md' | 'lg'
export type BilingualLayout = 'stacked' | 'split'

interface ReaderPreferences {
  fontSize: ReaderFontSize
  bilingualLayout: BilingualLayout
}

interface ReaderPreferencesContextValue extends ReaderPreferences {
  setFontSize: (size: ReaderFontSize) => void
  setBilingualLayout: (layout: BilingualLayout) => void
}

const STORAGE_KEY = 'lib-reader-prefs'

const DEFAULT_PREFS: ReaderPreferences = {
  fontSize: 'md',
  bilingualLayout: 'stacked',
}

const ReaderPreferencesContext =
  React.createContext<ReaderPreferencesContextValue>({
    ...DEFAULT_PREFS,
    setFontSize: () => {},
    setBilingualLayout: () => {},
  })

function applyFontSizeToDom(size: ReaderFontSize) {
  if (typeof document === 'undefined') return
  if (size === 'md') {
    document.documentElement.removeAttribute('data-reader-font')
  } else {
    document.documentElement.setAttribute('data-reader-font', size)
  }
}

export function ReaderPreferencesProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [prefs, setPrefs] = React.useState<ReaderPreferences>(DEFAULT_PREFS)

  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as Partial<ReaderPreferences>
      const fontSize: ReaderFontSize =
        parsed.fontSize === 'sm' || parsed.fontSize === 'lg' ? parsed.fontSize : 'md'
      const bilingualLayout: BilingualLayout =
        parsed.bilingualLayout === 'split' ? 'split' : 'stacked'
      setPrefs({ fontSize, bilingualLayout })
      applyFontSizeToDom(fontSize)
    } catch {
      // Ignore storage errors
    }
  }, [])

  const updatePrefs = React.useCallback((next: Partial<ReaderPreferences>) => {
    setPrefs((prev) => {
      const merged: ReaderPreferences = { ...prev, ...next }
      applyFontSizeToDom(merged.fontSize)
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged))
      } catch {
        // Ignore storage errors
      }
      return merged
    })
  }, [])

  const setFontSize = React.useCallback(
    (fontSize: ReaderFontSize) => updatePrefs({ fontSize }),
    [updatePrefs],
  )

  const setBilingualLayout = React.useCallback(
    (bilingualLayout: BilingualLayout) => updatePrefs({ bilingualLayout }),
    [updatePrefs],
  )

  const value = React.useMemo(
    () => ({
      ...prefs,
      setFontSize,
      setBilingualLayout,
    }),
    [prefs, setFontSize, setBilingualLayout],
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

export function ReaderPreferencesControls({ className }: { className?: string }) {
  const { fontSize, setFontSize } = useReaderPreferences()

  return (
    <div
      className={cn(
        'mt-2 flex items-center justify-between gap-2 text-[11px]',
        className,
      )}
    >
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
  )
}
