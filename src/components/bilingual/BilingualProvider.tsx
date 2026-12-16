'use client'

import { Languages } from 'lucide-react'
import * as React from 'react'

import { cn } from '@/lib/utils'

export type BilingualMode = 'zh' | 'en' | 'en-zh' | 'zh-en'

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

  React.useEffect(() => {
    const browserDefault = getBrowserDefaultMode()
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      if (isValidMode(saved)) setModeState(saved)
      else if (saved === 'interlinear') {
        setModeState(getBrowserDefaultBilingualMode())
      }
      else setModeState(browserDefault)
    } catch {
      // Ignore storage access errors
      setModeState(browserDefault)
    }
    setHydrated(true)
  }, [])

  const setMode = React.useCallback((next: BilingualMode) => {
    setModeState(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Ignore storage write errors
    }
  }, [])

  const cycleMode = React.useCallback(() => {
    setModeState((prev) => {
      const modes: BilingualMode[] = ['en', 'zh', 'en-zh', 'zh-en']
      const next = modes[(modes.indexOf(prev) + 1) % modes.length]
      try {
        window.localStorage.setItem(STORAGE_KEY, next)
      } catch {
        // Ignore
      }
      return next
    })
  }, [])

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
      <div className={cn('space-y-2', className)}>
        <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <Languages className="h-3.5 w-3.5" />
            <span>阅读视图</span>
          </div>
          <kbd
            title="按 B 键快速切换阅读视图"
            className="rounded border border-border/80 bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted-foreground/80"
          >
            B
          </kbd>
        </div>
        <div className="space-y-1.5">
          <div
            role="radiogroup"
            aria-label="显示范围"
            className="grid grid-cols-3 gap-1 rounded-lg bg-muted/40 p-1"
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
                    'min-h-9 rounded-md px-2 py-1.5 text-xs font-medium transition-colors',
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
            <div className="flex items-center justify-between gap-2 px-0.5 pt-0.5">
              <span className="shrink-0 whitespace-nowrap text-[11px] text-muted-foreground">
                双语顺序
              </span>
              <div
                role="radiogroup"
                aria-label="双语顺序"
                className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-muted/35 p-0.5"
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
                        'min-h-7 whitespace-nowrap rounded px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                        active
                          ? 'bg-background text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {item.label}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'w-full space-y-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-3 sm:space-y-0',
        className,
      )}
    >
      <div
        role="radiogroup"
        aria-label="显示范围"
        className="flex w-full items-center gap-1 rounded-lg bg-muted/55 p-1 sm:inline-flex sm:w-auto"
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
                'min-h-10 flex-1 rounded-md px-2.5 py-2 text-xs font-medium transition-colors sm:min-h-8 sm:flex-none sm:px-2.5 sm:py-1 sm:text-xs',
                active
                  ? 'bg-background text-foreground ring-1 ring-border/50'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {item.label}
            </button>
          )
        })}
      </div>
      {scope === 'bilingual' && (
        <div className="flex items-center gap-2 px-1 pt-0.5 sm:px-0 sm:pt-0">
          <span className="shrink-0 text-[11px] text-muted-foreground">双语顺序</span>
          <div
            role="radiogroup"
            aria-label="双语顺序"
            className="flex flex-1 items-center gap-1 rounded-md bg-muted/35 p-0.5 sm:flex-none"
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
                    'min-h-9 flex-1 rounded px-2 py-1.5 text-[11px] font-medium transition-colors sm:min-h-7 sm:flex-none sm:py-1',
                    active
                      ? 'bg-background text-foreground ring-1 ring-border/50'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {item.label}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
