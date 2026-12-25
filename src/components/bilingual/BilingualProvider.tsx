'use client'

import * as React from 'react'

import { useReaderPreferences } from '@/components/reader/ReaderPreferencesProvider'
import { cn } from '@/lib/utils'

export type BilingualMode = 'zh' | 'en' | 'en-zh' | 'zh-en'

export const BEFORE_BILINGUAL_MODE_CHANGE_EVENT = 'lib:before-bilingual-mode-change'
export const SCROLL_ANCHOR_ADJUSTED_EVENT = 'lib:scroll-anchor-adjusted'

const STORAGE_KEY = 'lib-bilingual-mode'
const BILINGUAL_ORDER_STORAGE_KEY = 'lib-bilingual-order'

const READING_SCOPES = [
  { value: 'original', label: '原文' },
  { value: 'translation', label: '中文' },
  { value: 'bilingual', label: '双语' },
] as const

const BILINGUAL_ORDERS = [
  { value: 'en-zh', label: '原文在上' },
  { value: 'zh-en', label: '中文在上' },
] as const

export type BilingualOrderMode = 'en-zh' | 'zh-en'

interface BilingualContextValue {
  mode: BilingualMode
  lastBilingualMode: BilingualOrderMode
  setMode: (mode: BilingualMode) => void
  cycleMode: () => void
  hydrated: boolean
}

const BilingualContext = React.createContext<BilingualContextValue>({
  mode: 'zh',
  lastBilingualMode: 'zh-en',
  setMode: () => {},
  cycleMode: () => {},
  hydrated: false,
})

function isValidMode(v: string | null): v is BilingualMode {
  return v === 'zh' || v === 'en' || v === 'en-zh' || v === 'zh-en'
}

function isBilingualOrderMode(v: string | null): v is BilingualOrderMode {
  return v === 'en-zh' || v === 'zh-en'
}

function browserPrefersChinese(): boolean {
  const languages =
    navigator.languages.length > 0 ? navigator.languages : [navigator.language]
  return languages.some((language) => /^zh(?:[-_]|$)/i.test(language))
}

function getBrowserDefaultMode(): BilingualMode {
  return browserPrefersChinese() ? 'zh' : 'en'
}

function getBrowserDefaultBilingualMode(): BilingualOrderMode {
  return browserPrefersChinese() ? 'zh-en' : 'en-zh'
}

export function BilingualProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = React.useState<BilingualMode>('zh')
  const [lastBilingualMode, setLastBilingualMode] =
    React.useState<BilingualOrderMode>('zh-en')
  const [hydrated, setHydrated] = React.useState(false)
  const modeRef = React.useRef<BilingualMode>(mode)
  modeRef.current = mode
  const lastBilingualModeRef = React.useRef<BilingualOrderMode>(lastBilingualMode)
  lastBilingualModeRef.current = lastBilingualMode

  React.useEffect(() => {
    const browserDefault = getBrowserDefaultMode()
    const browserDefaultBilingual = getBrowserDefaultBilingualMode()
    let resolved: BilingualMode = browserDefault
    let resolvedOrder: BilingualOrderMode = browserDefaultBilingual
    try {
      const savedOrder = window.localStorage.getItem(BILINGUAL_ORDER_STORAGE_KEY)
      if (isBilingualOrderMode(savedOrder)) {
        resolvedOrder = savedOrder
      }
      const saved = window.localStorage.getItem(STORAGE_KEY)
      if (isValidMode(saved)) {
        resolved = saved
        if (isBilingualOrderMode(saved)) {
          resolvedOrder = saved
        }
      }
    } catch {
      // Ignore storage access errors
      resolved = browserDefault
      resolvedOrder = browserDefaultBilingual
    }
    modeRef.current = resolved
    lastBilingualModeRef.current = resolvedOrder
    setModeState(resolved)
    setLastBilingualMode(resolvedOrder)
    setHydrated(true)
  }, [])

  const setMode = React.useCallback((next: BilingualMode) => {
    const prev = modeRef.current
    if (prev === next) return
    modeRef.current = next
    if (isBilingualOrderMode(next)) {
      lastBilingualModeRef.current = next
      setLastBilingualMode(next)
    }
    window.dispatchEvent(
      new CustomEvent(BEFORE_BILINGUAL_MODE_CHANGE_EVENT, {
        detail: { from: prev, to: next },
      }),
    )
    setModeState(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
      if (isBilingualOrderMode(next)) {
        window.localStorage.setItem(BILINGUAL_ORDER_STORAGE_KEY, next)
      }
    } catch {
      // Ignore storage write errors
    }
  }, [])

  const cycleMode = React.useCallback(() => {
    const prev = modeRef.current
    const next: BilingualMode =
      prev === 'en' ? 'zh' : prev === 'zh' ? lastBilingualModeRef.current : 'en'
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
    () => ({ mode, lastBilingualMode, setMode, cycleMode, hydrated }),
    [mode, lastBilingualMode, setMode, cycleMode, hydrated],
  )

  return <BilingualContext.Provider value={value}>{children}</BilingualContext.Provider>
}

export function useBilingualMode() {
  return React.useContext(BilingualContext)
}

interface BilingualModeSwitcherProps {
  className?: string
}

export function BilingualModeSwitcher({
  className,
}: BilingualModeSwitcherProps) {
  const { mode, lastBilingualMode, setMode } = useBilingualMode()
  const { bilingualLayout } = useReaderPreferences()
  const isSplit = bilingualLayout === 'split'
  const bilingualOrderOptions = isSplit
    ? ([
        { value: 'en-zh', label: '原文在左' },
        { value: 'zh-en', label: '中文在左' },
      ] as const)
    : BILINGUAL_ORDERS
  const scope = mode === 'zh' ? 'translation' : mode === 'en' ? 'original' : 'bilingual'
  const selectScope = (next: (typeof READING_SCOPES)[number]['value']) => {
    if (next === 'translation') setMode('zh')
    else if (next === 'original') setMode('en')
    else if (mode !== 'en-zh' && mode !== 'zh-en') {
      setMode(lastBilingualMode)
    }
  }

  return (
    <div
      className={cn(
        'lib-surface-recessed w-full rounded-lg p-1',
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
                  ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(28,24,18,0.09)] ring-1 ring-border/80'
                  : 'text-muted-foreground hover:bg-card/55 hover:text-foreground',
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
          className="mt-1 grid grid-cols-2 gap-1 border-t border-border/70 pt-1"
        >
          {bilingualOrderOptions.map((item) => {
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
                    ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(28,24,18,0.09)] ring-1 ring-border/80'
                    : 'text-muted-foreground hover:bg-card/55 hover:text-foreground',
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
