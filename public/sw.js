/*
 * Splitsheet service worker: keeps the app shell openable offline.
 *
 * It only ever handles same-origin GETs. API calls go to another origin and
 * pass straight through, so trip data is never cached here; the app keeps its
 * own copy (lib/offline-store.ts) and decides what to show offline.
 *
 * - /_next/static/* and /icons/*: cache first (file names are content-hashed).
 * - Page navigations: network first, falling back to the last copy of that
 *   page, then to the dashboard shell.
 * - Everything else (RSC payloads, the manifest): network only. A failed RSC
 *   fetch makes Next fall back to a full navigation, which the rule above serves.
 */
const VERSION = 'v1'
const STATIC_CACHE = `splitsheet-static-${VERSION}`
const PAGE_CACHE = `splitsheet-pages-${VERSION}`
const SHELL = '/'

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PAGE_CACHE)
      .then((cache) => cache.add(SHELL))
      .catch(() => {}) // a failed precache must not block installing
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('splitsheet-') && k !== STATIC_CACHE && k !== PAGE_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(cacheFirst(req))
    return
  }
  if (req.mode === 'navigate') {
    event.respondWith(networkFirstPage(req))
  }
})

async function cacheFirst(req) {
  const cache = await caches.open(STATIC_CACHE)
  const hit = await cache.match(req)
  if (hit) return hit
  const res = await fetch(req)
  if (res.ok) cache.put(req, res.clone())
  return res
}

async function networkFirstPage(req) {
  const cache = await caches.open(PAGE_CACHE)
  try {
    const res = await fetch(req)
    if (res.ok && res.type === 'basic') cache.put(req, res.clone())
    return res
  } catch (err) {
    const hit = (await cache.match(req, { ignoreSearch: true })) ?? (await cache.match(SHELL))
    if (hit) return hit
    throw err
  }
}
