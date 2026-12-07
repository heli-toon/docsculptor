const CACHE_NAME = 'docsculptor-v3'
const APP_SHELL = ['/']
const DEV_ONLY_PREFIXES = ['/src/', '/@vite/', '/@react-refresh', '/@fs/', '/node_modules/']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)),
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return

  const requestUrl = new URL(event.request.url)

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(() => caches.match('/')),
    )
    return
  }

  if (requestUrl.origin !== self.location.origin) return

  if (DEV_ONLY_PREFIXES.some((prefix) => requestUrl.pathname.startsWith(prefix))) {
    return
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const networkResponse = fetch(event.request)
        .then((response) => {
          const contentType = response.headers.get('content-type') || ''
          const isHtmlFallback = contentType.includes('text/html')

          if (response.ok && !isHtmlFallback) {
            const responseCopy = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseCopy))
          }
          return response
        })
        .catch(() => cachedResponse)

      return cachedResponse || networkResponse
    }),
  )
})
