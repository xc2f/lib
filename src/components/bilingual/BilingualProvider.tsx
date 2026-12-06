'use client'

import { Languages } from 'lucide-react'
import * as React from 'react'

import { cn } from '@/lib/utils'

export type BilingualMode = 'zh' | 'interlinear'

const STORAGE_KEY = 'lib-bilingual-mode'

export const BILINGUAL_MODES: Array<{
  value: BilingualMode
  label: string
  shortLabel: string
  description: string
}> = [
  {
    value: 'zh',
    label: '中文',
    shortLabel: '中文',
    description: '仅看中文，点击段落右侧 EN 可展开原文',
  },
  {
    value: 'interlinear',
    label: '双语',
    shortLabel: '双语',
    description: '每段下方附带英文原文',
  },
]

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
  return v === 'zh' || v === 'interlinear'
}

export function BilingualProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = React.useState<BilingualMode>('zh')
  const [hydrated, setHydrated] = React.useState(false)

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      if (isValidMode(saved)) {
        setModeState(saved)
      }
    } catch {
      // Ignore storage access errors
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
      const next: BilingualMode = prev === 'zh' ? 'interlinear' : 'zh'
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
        <div
          role="radiogroup"
          aria-label="双语阅读模式"
          className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/50 p-1"
        >
          {BILINGUAL_MODES.map((item) => {
            const active = mode === item.value
            return (
              <button
                key={item.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setMode(item.value)}
                className={cn(
                  'rounded-md px-2 py-1.5 text-xs font-medium transition-all',
                  active
                    ? 'bg-background text-foreground shadow-sm ring-1 ring-border/70'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item.shortLabel}
              </button>
            )
          })}
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          {BILINGUAL_MODES.find((m) => m.value === mode)?.description}
        </p>
      </div>
    )
  }

  return (
    <div
      role="radiogroup"
      aria-label="双语阅读模式"
      className={cn(
        'inline-flex items-center rounded-lg border border-border bg-muted/50 p-0.5',
        className,
      )}
    >
      {BILINGUAL_MODES.map((item) => {
        const active = mode === item.value
        return (
          <button
            key={item.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={`${item.label}：${item.description}`}
            onClick={() => setMode(item.value)}
            className={cn(
              'rounded-md px-2.5 py-1 text-xs font-medium transition-all',
              active
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {item.shortLabel}
          </button>
        )
      })}
    </div>
  )
}
