/*
 * Offline support. The build replaces the three placeholders below.
 *
 * - The application shell and all content are stored when the worker installs.
 * - The two code engines are large, so they are stored the first time they are used.
 * - A new version takes over only after every tab of the old one is closed, so a
 *   running page never mixes files from two builds.
 */
const VERSION = '__VERSION__'
const ENGINES = '__ENGINES__'
const FILES = __FILES__

const PRECACHE = `sba-app-${VERSION}`
const RUNTIME = `sba-engines-${ENGINES}`

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(PRECACHE).then((cache) => cache.addAll(FILES)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('sba-') && key !== PRECACHE && key !== RUNTIME) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  )
})

async function page(request) {
  const index = new URL('index.html', self.registration.scope).href
  try {
    const response = await fetch(request)
    if (response.ok) (await caches.open(PRECACHE)).put(index, response.clone())
    return response
  } catch {
    return (await caches.match(index, { ignoreVary: true })) ?? Response.error()
  }
}

async function asset(request) {
  // Static files do not depend on request headers, so a Vary header from the host must not hide them.
  const hit = await caches.match(request, { ignoreVary: true })
  if (hit) return hit
  const response = await fetch(request)
  if (response.status === 200) (await caches.open(RUNTIME)).put(request, response.clone())
  return response
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  event.respondWith(request.mode === 'navigate' ? page(request) : asset(request))
})
