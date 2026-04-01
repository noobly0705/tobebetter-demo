const CACHE_NAME = 'study-supervisor-v2'
const CORE = ['/', '/index.html', '/manifest.webmanifest']

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME)
      await cache.addAll(CORE)
      self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(keys.map((k) => (k === CACHE_NAME ? undefined : caches.delete(k))))
      self.clients.claim()
    })(),
  )
})

function isSameOrigin(url) {
  return url.origin === self.location.origin
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return

  const url = new URL(req.url)
  if (!isSameOrigin(url)) return

  // SPA navigation: offline fallback to cached index.html
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME)
        try {
          const fresh = await fetch(req)
          cache.put('/index.html', fresh.clone())
          return fresh
        } catch {
          const cached = await cache.match('/index.html')
          return cached || Response.error()
        }
      })(),
    )
    return
  }

  // Static assets: stale-while-revalidate
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME)
      const cached = await cache.match(req)
      const fetchPromise = fetch(req)
        .then((fresh) => {
          cache.put(req, fresh.clone())
          return fresh
        })
        .catch(() => undefined)

      return cached || (await fetchPromise) || Response.error()
    })(),
  )
})

