'use client'

type Callback = () => void

interface SharedObserverPool {
  observer: IntersectionObserver
  callbacks: WeakMap<Element, Callback>
}

const pools = new Map<string, SharedObserverPool>()
const printListeners = new Set<Callback>()
let printEventsBound = false

function flushPrintListeners() {
  for (const cb of Array.from(printListeners)) {
    cb()
  }
}

function ensurePrintEventsBound() {
  if (printEventsBound || typeof window === 'undefined') return
  printEventsBound = true
  window.addEventListener('beforeprint', flushPrintListeners)
  window.addEventListener('lib:prepare-print', flushPrintListeners)
}

function getPool(rootMargin: string): SharedObserverPool | null {
  if (typeof IntersectionObserver === 'undefined') return null
  const existing = pools.get(rootMargin)
  if (existing) return existing

  const callbacks = new WeakMap<Element, Callback>()
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const cb = callbacks.get(entry.target)
        callbacks.delete(entry.target)
        observer.unobserve(entry.target)
        cb?.()
      }
    },
    { rootMargin },
  )
  const pool: SharedObserverPool = { observer, callbacks }
  pools.set(rootMargin, pool)
  return pool
}

/**
 * Observes `element` via a shared IntersectionObserver (one per `rootMargin`)
 * and triggers `onActivate` as soon as it nears the viewport OR when the page
 * prepares for printing (`beforeprint` / `lib:prepare-print`).
 */
export function observeNearViewport(
  element: Element | null,
  onActivate: Callback,
  rootMargin = '400px 0px',
): () => void {
  if (!element || typeof window === 'undefined') {
    onActivate()
    return () => {}
  }

  const pool = getPool(rootMargin)
  if (!pool) {
    onActivate()
    return () => {}
  }

  let done = false
  const trigger = () => {
    if (done) return
    done = true
    pool.callbacks.delete(element)
    pool.observer.unobserve(element)
    printListeners.delete(trigger)
    onActivate()
  }

  ensurePrintEventsBound()
  printListeners.add(trigger)
  pool.callbacks.set(element, trigger)
  pool.observer.observe(element)

  return () => {
    done = true
    pool.callbacks.delete(element)
    pool.observer.unobserve(element)
    printListeners.delete(trigger)
  }
}
