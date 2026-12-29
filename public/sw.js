const STATIC_CACHE = 'lib-static-v1'
const PAGE_CACHE = 'lib-pages-v1'
const ACTIVE_CACHES = new Set([STATIC_CACHE, PAGE_CACHE])
const NAVIGATION_FALLBACK_TIMEOUT_MS = 1200
const STALE_PAGE_UPDATED_TYPE = 'LIB_STALE_PAGE_UPDATED'
const CHECK_STALE_UPDATE_TYPE = 'LIB_CHECK_STALE_UPDATE'
const PENDING_UPDATE_TTL_MS = 15000
const pendingStaleUpdates = new Map()

const APP_ASSET_PATHS = new Set([
  '/manifest.webmanifest',
  '/favicon.ico',
  '/favicon.svg',
  '/favicon.png',
  '/apple-touch-icon.png',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-512-maskable.png',
])

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !ACTIVE_CACHES.has(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

function isHtmlResponse(response) {
  const contentType = response.headers.get('content-type') || ''
  return contentType.includes('text/html')
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)
  if (cached) return cached

  const response = await fetch(request)
  if (response && response.ok && response.type === 'basic') {
    cache.put(request, response.clone()).catch(() => {})
  }
  return response
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)

  const networkPromise = fetch(request)
    .then((response) => {
      if (response && response.ok && response.type === 'basic') {
        cache.put(request, response.clone()).catch(() => {})
      }
      return response
    })
    .catch(() => null)

  if (cached) {
    return cached
  }
  const networkResponse = await networkPromise
  return networkResponse || Response.error()
}

function normalizePageUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl)
    return `${parsed.origin}${parsed.pathname}${parsed.search}`
  } catch {
    return rawUrl
  }
}

function prunePendingStaleUpdates(now = Date.now()) {
  for (const [key, entry] of pendingStaleUpdates.entries()) {
    if (now - entry.timestamp > PENDING_UPDATE_TTL_MS) {
      pendingStaleUpdates.delete(key)
    }
  }
}

async function hasHtmlChanged(cachedResponse, freshResponse) {
  if (!cachedResponse || !freshResponse) return false

  const cachedEtag = cachedResponse.headers.get('etag')
  const freshEtag = freshResponse.headers.get('etag')
  if (cachedEtag && freshEtag) {
    return cachedEtag !== freshEtag
  }

  try {
    const [cachedText, freshText] = await Promise.all([
      cachedResponse.text(),
      freshResponse.text(),
    ])
    return cachedText !== freshText
  } catch {
    return false
  }
}

async function notifyClientStalePageUpdated(requestUrl, clientId) {
  const timestamp = Date.now()
  const normalizedUrl = normalizePageUrl(requestUrl)
  prunePendingStaleUpdates(timestamp)
  pendingStaleUpdates.set(normalizedUrl, { url: requestUrl, timestamp })

  let targetClient = clientId ? await self.clients.get(clientId) : null
  if (!targetClient) {
    const windowClients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    })
    targetClient =
      windowClients.find((client) => normalizePageUrl(client.url) === normalizedUrl) ||
      null
  }

  if (targetClient) {
    targetClient.postMessage({
      type: STALE_PAGE_UPDATED_TYPE,
      url: requestUrl,
      timestamp,
    })
  }
}

self.addEventListener('message', (event) => {
  const data = event.data
  if (!data || data.type !== CHECK_STALE_UPDATE_TYPE || typeof data.url !== 'string') {
    return
  }

  const normalizedUrl = normalizePageUrl(data.url)
  prunePendingStaleUpdates()
  const pending = pendingStaleUpdates.get(normalizedUrl)
  if (!pending) return

  pendingStaleUpdates.delete(normalizedUrl)
  if (event.source && typeof event.source.postMessage === 'function') {
    event.source.postMessage({
      type: STALE_PAGE_UPDATED_TYPE,
      url: pending.url,
      timestamp: pending.timestamp,
    })
  }
})

async function networkFirstNavigation(request, event) {
  const cache = await caches.open(PAGE_CACHE)
  const cachedPromise = cache
    .match(request)
    .then((match) => match || (new URL(request.url).pathname === '/' ? null : cache.match('/')))

  let freshCompareClone = null
  let cacheWritePromise = Promise.resolve()

  const networkPromise = fetch(request)
    .then((response) => {
      if (response && response.ok && response.type === 'basic' && isHtmlResponse(response)) {
        cacheWritePromise = cache.put(request, response.clone()).catch(() => {})
        freshCompareClone = response.clone()
      }
      return response
    })
    .catch(() => null)

  let timeoutId
  const timeoutPromise = new Promise((resolve) => {
    timeoutId = setTimeout(async () => {
      const cached = await cachedPromise
      if (cached) {
        resolve({ source: 'cache', response: cached, cachedClone: cached.clone() })
      }
    }, NAVIGATION_FALLBACK_TIMEOUT_MS)
  })

  const winner = await Promise.race([
    networkPromise.then((response) => {
      clearTimeout(timeoutId)
      return response ? { source: 'network', response, cachedClone: null } : null
    }),
    timeoutPromise,
  ])

  if (winner && winner.source === 'cache') {
    event.waitUntil(
      (async () => {
        await networkPromise
        await cacheWritePromise
        if (!freshCompareClone) return

        const changed = await hasHtmlChanged(winner.cachedClone, freshCompareClone)
        if (changed) {
          await notifyClientStalePageUpdated(request.url, event.resultingClientId)
        }
      })(),
    )
    return winner.response
  }

  if (winner && winner.source === 'network') {
    if (freshCompareClone && freshCompareClone.body) {
      freshCompareClone.body.cancel().catch(() => {})
    }
    event.waitUntil(cacheWritePromise)
    return winner.response
  }

  const fallback = await cachedPromise
  return fallback || Response.error()
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (
    url.pathname.startsWith('/api/') ||
    url.pathname === '/sw.js' ||
    url.pathname.startsWith('/_next/data/')
  ) {
    return
  }

  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(cacheFirst(request, STATIC_CACHE))
    return
  }

  if (APP_ASSET_PATHS.has(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request, STATIC_CACHE))
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request, event))
  }
})
