'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import * as React from 'react'

export const NAVIGATION_START_EVENT = 'lib:navigation-start'

export function startNavigationProgress() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(NAVIGATION_START_EVENT))
}

function resolveInternalHref(anchor: HTMLAnchorElement): string | null {
  if (
    anchor.target &&
    anchor.target !== '_self'
  ) {
    return null
  }
  if (anchor.hasAttribute('download')) return null
  if (anchor.hasAttribute('data-no-nav-progress')) return null

  const rawHref = anchor.getAttribute('href')
  if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
    return null
  }

  let url: URL
  try {
    url = new URL(anchor.href, window.location.origin)
  } catch {
    return null
  }

  if (url.origin !== window.location.origin) return null
  if (url.pathname.startsWith('/api/')) return null

  const target = `${url.pathname}${url.search}`
  const current = `${window.location.pathname}${window.location.search}`
  if (target === current) return null

  return target
}

function resolveSamePageHash(anchor: HTMLAnchorElement): string | null {
  if (anchor.target && anchor.target !== '_self') return null
  if (anchor.hasAttribute('download')) return null
  if (anchor.hasAttribute('data-no-nav-progress')) return null

  const rawHref = anchor.getAttribute('href')
  if (!rawHref) return null

  if (rawHref.startsWith('#')) {
    return rawHref
  }

  let url: URL
  try {
    url = new URL(anchor.href, window.location.origin)
  } catch {
    return null
  }

  if (
    url.origin === window.location.origin &&
    url.pathname === window.location.pathname &&
    url.search === window.location.search &&
    url.hash
  ) {
    return url.hash
  }

  return null
}

function NavigationProgressInner() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const router = useRouter()

  const [visible, setVisible] = React.useState(false)
  const [progress, setProgress] = React.useState(0)

  const activeRef = React.useRef(false)
  const committedRouteRef = React.useRef('')
  const trickleTimerRef = React.useRef<number | null>(null)
  const hideTimerRef = React.useRef<number | null>(null)
  const safetyTimerRef = React.useRef<number | null>(null)
  const prefetchedRef = React.useRef<Set<string>>(new Set())

  const clearTimers = React.useCallback(() => {
    if (trickleTimerRef.current !== null) {
      window.clearInterval(trickleTimerRef.current)
      trickleTimerRef.current = null
    }
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current)
      safetyTimerRef.current = null
    }
  }, [])

  const finish = React.useCallback(() => {
    if (!activeRef.current) return
    activeRef.current = false
    clearTimers()
    setProgress(100)
    hideTimerRef.current = window.setTimeout(() => {
      setVisible(false)
      setProgress(0)
    }, 220)
  }, [clearTimers])

  const start = React.useCallback(() => {
    clearTimers()
    activeRef.current = true
    setVisible(true)
    setProgress((prev) => (prev > 18 && prev < 90 ? prev : 18))

    trickleTimerRef.current = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 88) return prev
        const step = prev < 50 ? 9 : prev < 75 ? 4 : 1.5
        return Math.min(88, prev + step)
      })
    }, 180)

    // Guard against cancelled/aborted navigations leaving the bar stuck
    safetyTimerRef.current = window.setTimeout(() => {
      finish()
    }, 12000)
  }, [clearTimers, finish])

  // Complete bar whenever route commits
  const routeKey = `${pathname}?${searchParams.toString()}`
  React.useEffect(() => {
    committedRouteRef.current = `${window.location.pathname}${window.location.search}`
    finish()
  }, [routeKey, finish])

  React.useEffect(() => {
    const canPrefetch = () => {
      const conn = (
        navigator as Navigator & { connection?: { saveData?: boolean } }
      ).connection
      return !conn?.saveData
    }

    const prefetchHref = (href: string) => {
      if (!canPrefetch()) return
      if (prefetchedRef.current.has(href)) return
      if (prefetchedRef.current.size >= 60) return
      prefetchedRef.current.add(href)
      try {
        router.prefetch(href)
      } catch {
        // Ignore prefetch errors
      }
    }

    let hoverTimer: number | null = null
    let hoveredAnchor: HTMLAnchorElement | null = null

    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return
      }
      const target = event.target as HTMLElement | null
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null
      if (!anchor) return

      const href = resolveInternalHref(anchor)
      if (!href) return

      start()
    }

    const onTouchStart = (event: TouchEvent) => {
      const target = event.target as HTMLElement | null
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null
      if (!anchor) return

      const href = resolveInternalHref(anchor)
      if (!href) return

      prefetchHref(href)
    }

    const onMouseOver = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null
      if (!anchor || anchor === hoveredAnchor) return

      if (hoverTimer !== null) {
        window.clearTimeout(hoverTimer)
        hoverTimer = null
      }
      hoveredAnchor = anchor

      const href = resolveInternalHref(anchor)
      if (!href) return

      hoverTimer = window.setTimeout(() => {
        prefetchHref(href)
      }, 70)
    }

    const onMouseOut = (event: MouseEvent) => {
      if (!hoveredAnchor) return
      const related = event.relatedTarget as Node | null
      if (related && hoveredAnchor.contains(related)) return
      if (hoverTimer !== null) {
        window.clearTimeout(hoverTimer)
        hoverTimer = null
      }
      hoveredAnchor = null
    }

    const onManualStart = () => start()

    // Intercept same-page `#hash` anchor clicks so the URL hash updates via
    // Next.js's patched `history.replaceState` (preserving `__NA` and
    // `__PRIVATE_NEXTJS_INTERNALS_TREE`). Native `<a href="#...">` clicks push
    // a history entry with `state === null`, which Next.js App Router ignores
    // on subsequent `popstate` (browser Back) events.
    const onHashClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return
      }
      const target = event.target as HTMLElement | null
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null
      if (!anchor) return

      const hash = resolveSamePageHash(anchor)
      if (!hash) return

      const rawId = hash.slice(1)
      if (!rawId) return

      let decodedId = rawId
      try {
        decodedId = decodeURIComponent(rawId)
      } catch {
        // Keep rawId if percent-encoding is malformed
      }

      const targetEl =
        document.getElementById(decodedId) ?? document.getElementById(rawId)
      if (!targetEl) return

      event.preventDefault()
      targetEl.scrollIntoView({ block: 'start' })
      try {
        window.history.replaceState(null, '', `#${rawId}`)
      } catch {
        // Ignore history errors
      }
    }

    // Safety net: if a `popstate` lands on a history entry without Next.js
    // router state (e.g. manually edited hash or pre-existing null-state entry)
    // and the pathname/query changed, force Next.js to sync to the new URL.
    const onPopState = (event: PopStateEvent) => {
      if (event.state) return

      const nextRoute = `${window.location.pathname}${window.location.search}`
      if (!committedRouteRef.current || nextRoute === committedRouteRef.current) {
        return
      }

      start()
      router.replace(`${nextRoute}${window.location.hash}`)
    }

    document.addEventListener('click', onClick, true)
    document.addEventListener('click', onHashClick)
    document.addEventListener('touchstart', onTouchStart, { passive: true })
    document.addEventListener('mouseover', onMouseOver, { passive: true })
    document.addEventListener('mouseout', onMouseOut, { passive: true })
    window.addEventListener('popstate', onPopState)
    window.addEventListener(NAVIGATION_START_EVENT, onManualStart)

    return () => {
      clearTimers()
      if (hoverTimer !== null) window.clearTimeout(hoverTimer)
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('click', onHashClick)
      document.removeEventListener('touchstart', onTouchStart)
      document.removeEventListener('mouseover', onMouseOver)
      document.removeEventListener('mouseout', onMouseOut)
      window.removeEventListener('popstate', onPopState)
      window.removeEventListener(NAVIGATION_START_EVENT, onManualStart)
    }
  }, [router, start, clearTimers])

  if (!visible && progress === 0) return null

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] overflow-hidden"
    >
      <div
        className="h-full bg-primary/85 transition-[width,opacity] duration-200 ease-out dark:bg-primary/90"
        style={{
          width: `${progress}%`,
          opacity: visible ? 1 : 0,
        }}
      />
    </div>
  )
}

export function NavigationProgress() {
  return (
    <React.Suspense fallback={null}>
      <NavigationProgressInner />
    </React.Suspense>
  )
}
