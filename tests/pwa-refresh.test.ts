import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  AUTO_RELOAD_COOLDOWN_MS,
  AUTO_RELOAD_MAX_ELAPSED_MS,
  AUTO_RELOAD_MAX_SCROLL_Y,
  isSamePageUrl,
  shouldAutoReloadStalePage,
  type StalePageRefreshSnapshot,
} from '../src/lib/pwaRefresh.ts'

const makeQuietSnapshot = (
  overrides: Partial<StalePageRefreshSnapshot> = {},
): StalePageRefreshSnapshot => ({
  urlMatches: true,
  hasInteracted: false,
  scrollY: 0,
  hasSelection: false,
  hasEditableFocus: false,
  hasOpenDialog: false,
  elapsedMs: 1800,
  visibilityState: 'visible',
  msSinceLastAutoReload: null,
  ...overrides,
})

describe('isSamePageUrl', () => {
  it('matches identical origin, pathname, and search regardless of hash', () => {
    assert.equal(
      isSamePageUrl(
        'https://lib.xc2f.com/articles/foo?lang=zh#sec-1',
        'https://lib.xc2f.com/articles/foo?lang=zh#sec-2',
      ),
      true,
    )
  })

  it('rejects different paths or query strings', () => {
    assert.equal(
      isSamePageUrl(
        'https://lib.xc2f.com/articles/foo',
        'https://lib.xc2f.com/articles/bar',
      ),
      false,
    )
    assert.equal(
      isSamePageUrl(
        'https://lib.xc2f.com/articles?domain=cs',
        'https://lib.xc2f.com/articles?domain=ai',
      ),
      false,
    )
  })

  it('returns false for malformed URLs', () => {
    assert.equal(isSamePageUrl('not-a-url', 'https://lib.xc2f.com/'), false)
  })
})

describe('shouldAutoReloadStalePage', () => {
  it('auto-reloads when page is newly opened, visible, and user has not interacted', () => {
    assert.equal(shouldAutoReloadStalePage(makeQuietSnapshot()), 'reload')
  })

  it('ignores updates for a different page after client-side navigation', () => {
    assert.equal(
      shouldAutoReloadStalePage(makeQuietSnapshot({ urlMatches: false })),
      'ignore',
    )
  })

  it('ignores updates within the auto-reload cooldown window to prevent reload loops', () => {
    assert.equal(
      shouldAutoReloadStalePage(
        makeQuietSnapshot({ msSinceLastAutoReload: AUTO_RELOAD_COOLDOWN_MS - 1 }),
      ),
      'ignore',
    )
    assert.equal(
      shouldAutoReloadStalePage(
        makeQuietSnapshot({ msSinceLastAutoReload: AUTO_RELOAD_COOLDOWN_MS }),
      ),
      'reload',
    )
  })

  it('falls back to prompt when the user has interacted or scrolled', () => {
    assert.equal(
      shouldAutoReloadStalePage(makeQuietSnapshot({ hasInteracted: true })),
      'prompt',
    )
    assert.equal(
      shouldAutoReloadStalePage(
        makeQuietSnapshot({ scrollY: AUTO_RELOAD_MAX_SCROLL_Y + 1 }),
      ),
      'prompt',
    )
  })

  it('falls back to prompt when text is selected, input is focused, or a dialog is open', () => {
    assert.equal(
      shouldAutoReloadStalePage(makeQuietSnapshot({ hasSelection: true })),
      'prompt',
    )
    assert.equal(
      shouldAutoReloadStalePage(makeQuietSnapshot({ hasEditableFocus: true })),
      'prompt',
    )
    assert.equal(
      shouldAutoReloadStalePage(makeQuietSnapshot({ hasOpenDialog: true })),
      'prompt',
    )
  })

  it('falls back to prompt after the initial time window or when tab is hidden', () => {
    assert.equal(
      shouldAutoReloadStalePage(
        makeQuietSnapshot({ elapsedMs: AUTO_RELOAD_MAX_ELAPSED_MS + 1 }),
      ),
      'prompt',
    )
    assert.equal(
      shouldAutoReloadStalePage(makeQuietSnapshot({ visibilityState: 'hidden' })),
      'prompt',
    )
  })
})
