'use client'

import * as React from 'react'

import {
  getReadingHistoryItem,
  saveReadingHistory,
} from '@/lib/reading-progress'
import type { LibDomain } from '@/types/cms'

interface ReadingHistoryTrackerProps {
  href: string
  kind: 'article' | 'chapter'
  title: string
  seriesTitle?: string
  domain: LibDomain
}

function computeScrollProgress(): number {
  const docEl = document.documentElement
  const scrollTop = window.scrollY || docEl.scrollTop || 0
  const maxScroll = docEl.scrollHeight - window.innerHeight
  if (maxScroll <= 120) return 100
  return Math.max(0, Math.min(100, Math.round((scrollTop / maxScroll) * 100)))
}

function findTopVisibleBlockId(): string | undefined {
  const blocks = document.querySelectorAll<HTMLElement>('[data-block-id]')
  const len = blocks.length
  if (len === 0) return undefined

  // Binary search for the first block whose bottom >= 72px (blocks are ordered vertically)
  let lo = 0
  let hi = len - 1
  let firstVisible = len
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (blocks[mid]!.getBoundingClientRect().bottom >= 72) {
      firstVisible = mid
      hi = mid - 1
    } else {
      lo = mid + 1
    }
  }
  if (firstVisible >= len) return undefined

  const anchorY = 110
  let candidate: string | undefined
  for (let i = firstVisible; i < len; i += 1) {
    const el = blocks[i]!
    const rect = el.getBoundingClientRect()
    if (rect.bottom < 72) continue
    candidate = el.dataset.blockId || undefined
    if (rect.top >= anchorY - 40) {
      break
    }
  }
  return candidate
}

export function ReadingHistoryTracker({
  href,
  kind,
  title,
  seriesTitle,
  domain,
}: ReadingHistoryTrackerProps) {
  React.useEffect(() => {
    // Restore saved reading position when navigated with ?resume=1
    const params = new URLSearchParams(window.location.search)
    const shouldResume =
      params.get('resume') === '1' &&
      !window.location.hash &&
      !params.get('term') &&
      !params.get('locateAnnotation') &&
      !params.get('locateBlock')

    let resumeTimer: number | null = null
    if (shouldResume) {
      const saved = getReadingHistoryItem(href)
      params.delete('resume')
      const nextSearch = params.toString()
      const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`
      window.history.replaceState(window.history.state, '', cleanUrl)

      if (saved && ((saved.scrollY ?? 0) > 80 || saved.blockId)) {
        const restorePosition = () => {
          if (saved.blockId) {
            const target = document.querySelector<HTMLElement>(
              `[data-block-id="${CSS.escape(saved.blockId)}"]`,
            )
            if (target) {
              const top =
                target.getBoundingClientRect().top + window.scrollY - 96
              window.scrollTo({ top: Math.max(0, top), behavior: 'auto' })
              return true
            }
          }
          if (typeof saved.scrollY === 'number' && saved.scrollY > 80) {
            window.scrollTo({ top: saved.scrollY, behavior: 'auto' })
            return true
          }
          return false
        }

        // Try immediately after first paint, and retry once after deferred blocks hydrate
        window.requestAnimationFrame(() => {
          const hit = restorePosition()
          if (!hit) {
            resumeTimer = window.setTimeout(() => {
              restorePosition()
            }, 350)
          }
        })
      }
    }

    saveReadingHistory({
      href,
      kind,
      title,
      seriesTitle,
      domain,
    })

    let timer: number | null = null
    let lastSavedScrollY = -1
    let lastSavedProgress = -1
    let lastSavedBlockId: string | undefined

    const flush = () => {
      if (timer !== null) {
        window.clearTimeout(timer)
        timer = null
      }
      const scrollY = Math.round(window.scrollY || 0)
      const progress = computeScrollProgress()
      const blockId = scrollY > 120 ? findTopVisibleBlockId() : undefined
      if (
        scrollY === lastSavedScrollY &&
        progress === lastSavedProgress &&
        blockId === lastSavedBlockId
      ) {
        return
      }
      lastSavedScrollY = scrollY
      lastSavedProgress = progress
      lastSavedBlockId = blockId
      saveReadingHistory({
        href,
        kind,
        title,
        seriesTitle,
        domain,
        progress,
        scrollY,
        blockId,
      })
    }

    const onScroll = () => {
      if (timer !== null) window.clearTimeout(timer)
      timer = window.setTimeout(flush, 800)
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flush()
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      if (timer !== null) {
        window.clearTimeout(timer)
        flush()
      }
      if (resumeTimer !== null) window.clearTimeout(resumeTimer)
    }
  }, [href, kind, title, seriesTitle, domain])

  return null
}
