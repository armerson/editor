// QuickCut Match: service worker (installable app + offline use).
//
// - Pages: network first, so an update shows on the next open; the cached
//   copy is used only when offline.
// - /assets/* (file names include a content hash, so they never change):
//   cache first.
// - Everything else same-origin: network first, cache as offline fallback.
// - Other origins (render server, Firebase, music) and blob: are never cached.
const CACHE = 'quickcut-v2'

// Save the page and the code it loads, so the app opens offline after the first visit.
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    const page = await fetch('/', { cache: 'no-store' })
    const html = await page.clone().text()
    await cache.put('/', page)
    const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1])
    await cache.addAll([...new Set(assets), '/manifest.json', '/icon-192.png', '/logo.png'])
  })())
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))))
  self.clients.claim()
})

async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(CACHE)
  try {
    const res = await fetch(request)
    if (res.ok) cache.put(fallbackUrl ?? request, res.clone())
    return res
  } catch {
    return (await cache.match(fallbackUrl ?? request, { ignoreVary: true })) ?? Response.error()
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(request, { ignoreVary: true, ignoreSearch: false })
  if (hit) return hit
  try {
    const res = await fetch(request)
    if (res.ok) cache.put(request, res.clone())
    return res
  } catch {
    return Response.error()
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (req.mode === 'navigate') { e.respondWith(networkFirst(req, '/')); return }
  if (url.pathname.startsWith('/assets/')) { e.respondWith(cacheFirst(req)); return }
  e.respondWith(networkFirst(req))
})
