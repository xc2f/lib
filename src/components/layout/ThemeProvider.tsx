'use client'

import { Monitor, Moon, Sun } from 'lucide-react'
import * as React from 'react'

export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

const THEME_KEY = 'lib-theme'

interface ThemeContextValue {
  preference: ThemePreference
  resolvedTheme: ResolvedTheme
  setPreference: (next: ThemePreference) => void
  cycleTheme: () => void
  hydrated: boolean
}

const ThemeContext = React.createContext<ThemeContextValue>({
  preference: 'system',
  resolvedTheme: 'light',
  setPreference: () => {},
  cycleTheme: () => {},
  hydrated: false,
})

function isValidPreference(v: string | null): v is ThemePreference {
  return v === 'system' || v === 'light' || v === 'dark'
}

function getSystemTheme(): ResolvedTheme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function applyResolvedTheme(resolved: ResolvedTheme) {
  document.documentElement.classList.toggle('dark', resolved === 'dark')
  const color = resolved === 'dark' ? '#131316' : '#f8f7f4'
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    meta.setAttribute('content', color)
  })
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreferenceState] = React.useState<ThemePreference>('system')
  const [resolvedTheme, setResolvedTheme] = React.useState<ResolvedTheme>('light')
  const [hydrated, setHydrated] = React.useState(false)

  React.useEffect(() => {
    let saved: ThemePreference = 'system'
    try {
      const raw = window.localStorage.getItem(THEME_KEY)
      if (isValidPreference(raw)) {
        saved = raw
      }
    } catch {
      // Ignore storage errors
    }

    const resolved: ResolvedTheme = saved === 'system' ? getSystemTheme() : saved
    setPreferenceState(saved)
    setResolvedTheme(resolved)
    applyResolvedTheme(resolved)
    setHydrated(true)
  }, [])

  React.useEffect(() => {
    if (!hydrated) return

    const media = window.matchMedia('(prefers-color-scheme: dark)')

    const sync = () => {
      const resolved: ResolvedTheme =
        preference === 'system' ? (media.matches ? 'dark' : 'light') : preference
      setResolvedTheme(resolved)
      applyResolvedTheme(resolved)
    }

    sync()

    if (preference !== 'system') return
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [preference, hydrated])

  const setPreference = React.useCallback((next: ThemePreference) => {
    setPreferenceState(next)
    try {
      if (next === 'system') {
        window.localStorage.removeItem(THEME_KEY)
      } else {
        window.localStorage.setItem(THEME_KEY, next)
      }
    } catch {
      // Ignore storage errors
    }
  }, [])

  const cycleTheme = React.useCallback(() => {
    const sys = getSystemTheme()
    setPreferenceState((prev) => {
      let next: ThemePreference
      if (prev === 'system') {
        // First click always flips immediately to the opposite of current system appearance
        next = sys === 'dark' ? 'light' : 'dark'
      } else if (prev !== sys) {
        next = sys
      } else {
        next = 'system'
      }

      try {
        if (next === 'system') {
          window.localStorage.removeItem(THEME_KEY)
        } else {
          window.localStorage.setItem(THEME_KEY, next)
        }
      } catch {
        // Ignore
      }
      return next
    })
  }, [])

  const value = React.useMemo(
    () => ({ preference, resolvedTheme, setPreference, cycleTheme, hydrated }),
    [preference, resolvedTheme, setPreference, cycleTheme, hydrated],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

const THEME_LABELS: Record<ThemePreference, string> = {
  system: '主题：跟随系统（点击切换）',
  light: '主题：浅色模式（点击切换）',
  dark: '主题：深色模式（点击切换）',
}

export function useTheme(): ThemeContextValue {
  return React.useContext(ThemeContext)
}

export function ThemeToggle() {
  const { preference, cycleTheme, hydrated } = React.useContext(ThemeContext)
  const label = THEME_LABELS[preference]

  return (
    <button
      type="button"
      onClick={cycleTheme}
      aria-label={label}
      title={label}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
    >
      {!hydrated || preference === 'system' ? (
        <Monitor className="h-4 w-4" strokeWidth={1.65} />
      ) : preference === 'dark' ? (
        <Moon className="h-4 w-4" strokeWidth={1.65} />
      ) : (
        <Sun className="h-4 w-4" strokeWidth={1.65} />
      )}
    </button>
  )
}
