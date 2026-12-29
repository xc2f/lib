export const SW_STALE_PAGE_UPDATED_TYPE = 'LIB_STALE_PAGE_UPDATED'
export const SW_CHECK_STALE_UPDATE_TYPE = 'LIB_CHECK_STALE_UPDATE'

export const AUTO_RELOAD_MAX_ELAPSED_MS = 5000
export const AUTO_RELOAD_MAX_SCROLL_Y = 24
export const AUTO_RELOAD_COOLDOWN_MS = 30_000

export interface StalePageRefreshSnapshot {
  urlMatches: boolean
  hasInteracted: boolean
  scrollY: number
  hasSelection: boolean
  hasEditableFocus: boolean
  hasOpenDialog: boolean
  elapsedMs: number
  visibilityState: string
  msSinceLastAutoReload: number | null
}

export type StalePageRefreshAction = 'reload' | 'prompt' | 'ignore'

export function isSamePageUrl(messageUrl: string, currentUrl: string): boolean {
  try {
    const a = new URL(messageUrl)
    const b = new URL(currentUrl)
    return (
      a.origin === b.origin &&
      a.pathname === b.pathname &&
      a.search === b.search
    )
  } catch {
    return false
  }
}

export function shouldAutoReloadStalePage(
  snapshot: StalePageRefreshSnapshot,
): StalePageRefreshAction {
  if (!snapshot.urlMatches) {
    return 'ignore'
  }

  if (
    snapshot.msSinceLastAutoReload !== null &&
    snapshot.msSinceLastAutoReload >= 0 &&
    snapshot.msSinceLastAutoReload < AUTO_RELOAD_COOLDOWN_MS
  ) {
    return 'ignore'
  }

  const isQuietInitialState =
    snapshot.visibilityState === 'visible' &&
    !snapshot.hasInteracted &&
    snapshot.scrollY <= AUTO_RELOAD_MAX_SCROLL_Y &&
    !snapshot.hasSelection &&
    !snapshot.hasEditableFocus &&
    !snapshot.hasOpenDialog &&
    snapshot.elapsedMs >= 0 &&
    snapshot.elapsedMs <= AUTO_RELOAD_MAX_ELAPSED_MS

  return isQuietInitialState ? 'reload' : 'prompt'
}
