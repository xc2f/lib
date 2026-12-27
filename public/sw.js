const STATIC_CACHE = 'lib-static-v1'
const PAGE_CACHE = 'lib-pages-v1'
const ACTIVE_CACHES = new Set([STATIC_CACHE, PAGE_CACHE])
const NAVIGATION_FALLBACK_TIMEOUT_MS = 1200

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

async function networkFirstNavigation(request, event) {
  const cache = await caches.open(PAGE_CACHE)
  const cachedPromise = cache
    .match(request)
    .then((match) => match || (new URL(request.url).pathname === '/' ? null : cache.match('/')))

  const networkPromise = fetch(request)
    .then((response) => {
      if (response && response.ok && response.type === 'basic' && isHtmlResponse(response)) {
        cache.put(request, response.clone()).catch(() => {})
      }
      return response
    })
    .catch(() => null)

  event.waitUntil(networkPromise)

  let timeoutId
  const timeoutPromise = new Promise((resolve) => {
    timeoutId = setTimeout(async () => {
      const cached = await cachedPromise
      if (cached) resolve(cached)
    }, NAVIGATION_FALLBACK_TIMEOUT_MS)
  })

  const winner = await Promise.race([
    networkPromise.then((res) => {
      clearTimeout(timeoutId)
      return res
    }),
    timeoutPromise,
  ])

  if (winner) {
    return winner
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
