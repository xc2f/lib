'use client'

import { RefreshCw, X } from 'lucide-react'
import { usePathname } from 'next/navigation'
import * as React from 'react'

import {
  isSamePageUrl,
  shouldAutoReloadStalePage,
  SW_CHECK_STALE_UPDATE_TYPE,
  SW_STALE_PAGE_UPDATED_TYPE,
} from '@/lib/pwaRefresh'

const AUTO_RELOAD_STORAGE_KEY = 'lib-sw-auto-reload'

interface AutoReloadRecord {
  url: string
  ts: number
}

function getMsSinceLastAutoReload(currentUrl: string): number | null {
  try {
    const raw = sessionStorage.getItem(AUTO_RELOAD_STORAGE_KEY)
    if (!raw) return null
    const record = JSON.parse(raw) as Partial<AutoReloadRecord>
    if (
      typeof record.url !== 'string' ||
      typeof record.ts !== 'number' ||
      !isSamePageUrl(record.url, currentUrl)
    ) {
      return null
    }
    return Date.now() - record.ts
  } catch {
    return null
  }
}

function recordAutoReload(currentUrl: string): void {
  try {
    const record: AutoReloadRecord = { url: currentUrl, ts: Date.now() }
    sessionStorage.setItem(AUTO_RELOAD_STORAGE_KEY, JSON.stringify(record))
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function hasEditableElementFocus(): boolean {
  const active = document.activeElement
  if (!(active instanceof HTMLElement)) return false
  const tag = active.tagName
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    active.isContentEditable
  )
}

export function ServiceWorkerRegister() {
  const pathname = usePathname()
  const [updatePromptVisible, setUpdatePromptVisible] = React.useState(false)
  const hasInteractedRef = React.useRef(false)
  const handledUpdateRef = React.useRef(false)

  // Dismiss stale-page prompt when navigating to a different route
  React.useEffect(() => {
    setUpdatePromptVisible(false)
  }, [pathname])

  // Track user interactions to avoid disrupting active reading or input
  React.useEffect(() => {
    if (typeof window === 'undefined') return

    const markInteracted = () => {
      hasInteractedRef.current = true
      cleanup()
    }

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'wheel',
      'touchmove',
    ]

    const cleanup = () => {
      for (const name of events) {
        window.removeEventListener(name, markInteracted, true)
      }
    }

    for (const name of events) {
      window.addEventListener(name, markInteracted, {
        capture: true,
        passive: true,
        once: true,
      })
    }

    return cleanup
  }, [])

  React.useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return

    const handleServiceWorkerMessage = (event: MessageEvent) => {
      const data = event.data as { type?: unknown; url?: unknown } | null
      if (
        !data ||
        data.type !== SW_STALE_PAGE_UPDATED_TYPE ||
        typeof data.url !== 'string'
      ) {
        return
      }

      if (handledUpdateRef.current) return

      const currentUrl = window.location.href
      const selectionText = window.getSelection()?.toString().trim() ?? ''
      const action = shouldAutoReloadStalePage({
        urlMatches: isSamePageUrl(data.url, currentUrl),
        hasInteracted: hasInteractedRef.current,
        scrollY: window.scrollY,
        hasSelection: selectionText.length > 0,
        hasEditableFocus: hasEditableElementFocus(),
        hasOpenDialog: Boolean(document.querySelector('[role="dialog"]')),
        elapsedMs: performance.now(),
        visibilityState: document.visibilityState,
        msSinceLastAutoReload: getMsSinceLastAutoReload(currentUrl),
      })

      if (action === 'ignore') return
      handledUpdateRef.current = true

      if (action === 'reload') {
        recordAutoReload(currentUrl)
        window.location.reload()
        return
      }

      setUpdatePromptVisible(true)
    }

    navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage)

    navigator.serviceWorker.controller?.postMessage({
      type: SW_CHECK_STALE_UPDATE_TYPE,
      url: window.location.href,
    })

    const register = () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .catch(() => {})
    }

    if (document.readyState === 'complete') {
      register()
    } else {
      window.addEventListener('load', register, { once: true })
    }

    return () => {
      navigator.serviceWorker.removeEventListener(
        'message',
        handleServiceWorkerMessage,
      )
      window.removeEventListener('load', register)
    }
  }, [])

  if (!updatePromptVisible) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="lib-surface-popover lib-print-hidden fixed bottom-[calc(1.5rem+var(--lib-dock-offset,0px))] left-1/2 z-40 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-xl px-3 py-2 text-xs text-foreground lg:bottom-[calc(2rem+var(--lib-dock-offset,0px))]"
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#6B9E7D]"
      />
      <span className="whitespace-nowrap text-muted-foreground">
        发现新内容
      </span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-primary/10 px-2 py-1 font-medium text-primary transition-colors hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background"
      >
        <RefreshCw className="h-3 w-3 shrink-0" strokeWidth={2} />
        刷新
      </button>
      <button
        type="button"
        onClick={() => setUpdatePromptVisible(false)}
        aria-label="关闭更新提示"
        title="关闭"
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background"
      >
        <X className="h-3.5 w-3.5" strokeWidth={1.85} />
      </button>
    </div>
  )
}
