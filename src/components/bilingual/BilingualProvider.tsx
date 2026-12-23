'use client'

import * as React from 'react'

import { cn } from '@/lib/utils'

export type BilingualMode = 'zh' | 'en' | 'en-zh' | 'zh-en'

export const BEFORE_BILINGUAL_MODE_CHANGE_EVENT = 'lib:before-bilingual-mode-change'
export const SCROLL_ANCHOR_ADJUSTED_EVENT = 'lib:scroll-anchor-adjusted'

const STORAGE_KEY = 'lib-bilingual-mode'

export const BILINGUAL_MODES: Array<{
  value: BilingualMode
  label: string
  shortLabel: string
}> = [
  {
    value: 'zh',
    label: '中文',
    shortLabel: '中文',
  },
  {
    value: 'en',
    label: '原文',
    shortLabel: '原文',
  },
  {
    value: 'en-zh',
    label: '原文在上',
    shortLabel: '原文在上',
  },
  {
    value: 'zh-en',
    label: '中文在上',
    shortLabel: '中文在上',
  },
]

const READING_SCOPES = [
  { value: 'original', label: '原文' },
  { value: 'translation', label: '中文' },
  { value: 'bilingual', label: '双语' },
] as const

const BILINGUAL_ORDERS = [
  { value: 'en-zh', label: '原文在上' },
  { value: 'zh-en', label: '中文在上' },
] as const

interface BilingualContextValue {
  mode: BilingualMode
  setMode: (mode: BilingualMode) => void
  cycleMode: () => void
  hydrated: boolean
}

const BilingualContext = React.createContext<BilingualContextValue>({
  mode: 'zh',
  setMode: () => {},
  cycleMode: () => {},
  hydrated: false,
})

function isValidMode(v: string | null): v is BilingualMode {
  return v === 'zh' || v === 'en' || v === 'en-zh' || v === 'zh-en'
}

function browserPrefersChinese(): boolean {
  const languages =
    navigator.languages.length > 0 ? navigator.languages : [navigator.language]
  return languages.some((language) => /^zh(?:[-_]|$)/i.test(language))
}

function getBrowserDefaultMode(): BilingualMode {
  return browserPrefersChinese() ? 'zh' : 'en'
}

function getBrowserDefaultBilingualMode(): BilingualMode {
  return browserPrefersChinese() ? 'zh-en' : 'en-zh'
}

export function BilingualProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = React.useState<BilingualMode>('zh')
  const [hydrated, setHydrated] = React.useState(false)
  const modeRef = React.useRef<BilingualMode>(mode)
  modeRef.current = mode

  React.useEffect(() => {
    const browserDefault = getBrowserDefaultMode()
    let resolved: BilingualMode = browserDefault
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      if (isValidMode(saved)) resolved = saved
      else if (saved === 'interlinear') {
        resolved = getBrowserDefaultBilingualMode()
      }
    } catch {
      // Ignore storage access errors
      resolved = browserDefault
    }
    modeRef.current = resolved
    setModeState(resolved)
    setHydrated(true)
  }, [])

  const setMode = React.useCallback((next: BilingualMode) => {
    const prev = modeRef.current
    if (prev === next) return
    modeRef.current = next
    window.dispatchEvent(
      new CustomEvent(BEFORE_BILINGUAL_MODE_CHANGE_EVENT, {
        detail: { from: prev, to: next },
      }),
    )
    setModeState(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Ignore storage write errors
    }
  }, [])

  const cycleMode = React.useCallback(() => {
    const modes: BilingualMode[] = ['en', 'zh', 'en-zh', 'zh-en']
    const prev = modeRef.current
    const next = modes[(modes.indexOf(prev) + 1) % modes.length]
    setMode(next)
  }, [setMode])

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
      if (e.key.toLowerCase() !== 'b') return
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
      e.preventDefault()
      cycleMode()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [cycleMode])

  const value = React.useMemo(
    () => ({ mode, setMode, cycleMode, hydrated }),
    [mode, setMode, cycleMode, hydrated],
  )

  return <BilingualContext.Provider value={value}>{children}</BilingualContext.Provider>
}

export function useBilingualMode() {
  return React.useContext(BilingualContext)
}

interface BilingualModeSwitcherProps {
  variant?: 'compact' | 'panel'
  className?: string
}

export function BilingualModeSwitcher({
  variant = 'compact',
  className,
}: BilingualModeSwitcherProps) {
  const { mode, setMode } = useBilingualMode()
  const scope = mode === 'zh' ? 'translation' : mode === 'en' ? 'original' : 'bilingual'
  const selectScope = (next: (typeof READING_SCOPES)[number]['value']) => {
    if (next === 'translation') setMode('zh')
    else if (next === 'original') setMode('en')
    else if (mode !== 'en-zh' && mode !== 'zh-en') {
      setMode(getBrowserDefaultBilingualMode())
    }
  }

  if (variant === 'panel') {
    return (
      <div className={cn('space-y-1.5', className)}>
        <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
          <span>视图</span>
          <kbd
            title="按 B 键快速切换视图"
            className="rounded border border-border/70 bg-muted/45 px-1 py-[1px] font-mono text-[10px] font-normal leading-none text-muted-foreground/75"
          >
            B
          </kbd>
        </div>
        <div className="rounded-lg border border-border/50 bg-muted/35 p-0.5">
          <div
            role="radiogroup"
            aria-label="显示范围"
            className="grid grid-cols-3 gap-0.5"
          >
            {READING_SCOPES.map((item) => {
              const active = scope === item.value
              return (
                <button
                  key={item.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => selectScope(item.value)}
                  className={cn(
                    'h-7 rounded-[6px] px-2 text-xs font-medium transition-all',
                    active
                      ? 'bg-background text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06)] ring-1 ring-border/50 dark:bg-card'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {item.label}
                </button>
              )
            })}
          </div>
          {scope === 'bilingual' && (
            <div
              role="radiogroup"
              aria-label="双语顺序"
              className="mt-0.5 grid grid-cols-2 gap-0.5 border-t border-border/45 pt-0.5"
            >
              {BILINGUAL_ORDERS.map((item) => {
                const active = mode === item.value
                return (
                  <button
                    key={item.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setMode(item.value)}
                    className={cn(
                      'h-6 whitespace-nowrap rounded-[6px] px-2 text-[11px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                      active
                        ? 'bg-background text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.05)] ring-1 ring-border/45 dark:bg-card'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'w-full rounded-lg bg-muted/45 p-1',
        className,
      )}
    >
      <div
        role="radiogroup"
        aria-label="显示范围"
        className="grid grid-cols-3 gap-1"
      >
        {READING_SCOPES.map((item) => {
          const active = scope === item.value
          return (
            <button
              key={item.value}
              type="button"
              role="radio"
              aria-checked={active}
              title={item.label}
              onClick={() => selectScope(item.value)}
              className={cn(
                'min-h-10 rounded-md px-2.5 py-2 text-xs font-medium transition-colors',
                active
                  ? 'bg-background text-foreground ring-1 ring-border/50'
                  : 'text-muted-foreground hover:bg-background/50 hover:text-foreground',
              )}
            >
              {item.label}
            </button>
          )
        })}
      </div>
      {scope === 'bilingual' && (
        <div
          role="radiogroup"
          aria-label="双语顺序"
          className="mt-1 grid grid-cols-2 gap-1 border-t border-border/45 pt-1"
        >
          {BILINGUAL_ORDERS.map((item) => {
            const active = mode === item.value
            return (
              <button
                key={item.value}
                type="button"
                role="radio"
                aria-checked={active}
                title={item.label}
                onClick={() => setMode(item.value)}
                className={cn(
                  'min-h-9 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'bg-background text-foreground ring-1 ring-border/45'
                    : 'text-muted-foreground hover:bg-background/50 hover:text-foreground',
                )}
              >
                {item.label}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
