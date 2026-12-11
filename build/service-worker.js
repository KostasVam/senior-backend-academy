/*
 * Offline support. The build replaces the four placeholders below.
 *
 * - The application shell and all content are stored when the worker installs.
 * - The two code engines are large, so they are stored the first time they are used. Only
 *   their files go to the runtime cache: files of a newer build fetched through this worker
 *   are not kept, so caches never accumulate builds (the newer worker stores its own).
 * - A new version takes over only after every tab of the old one is closed, so a
 *   running page never mixes files from two builds, and offline the cache always serves one
 *   complete build.
 */
const VERSION = '__VERSION__'
const ENGINES = '__ENGINES__'
const FILES = __FILES__
const ENGINE_FILE = new RegExp(__ENGINE_PATTERN__)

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
    // The cached page is the one installed with this worker's files. A newer page from the
    // network is not stored over it: offline, it would ask for files this cache does not hold.
    return await fetch(request)
  } catch {
    // A stored document (the Code Lab runner, runner.html) is served as itself; any other
    // navigation gets the app, which routes by its hash.
    return (await caches.match(request, { ignoreVary: true })) ?? (await caches.match(index, { ignoreVary: true })) ?? Response.error()
  }
}

async function asset(request) {
  // Static files do not depend on request headers, so a Vary header from the host must not hide them.
  const hit = await caches.match(request, { ignoreVary: true })
  if (hit) return hit
  const response = await fetch(request)
  const path = new URL(request.url).pathname.slice(new URL(self.registration.scope).pathname.length)
  if (response.status === 200 && ENGINE_FILE.test(path)) (await caches.open(RUNTIME)).put(request, response.clone())
  return response
}

// Project archives and manifests (vite.config.ts, PROJECT_ARTIFACT) go straight to the network:
// they are never stored, and offline a download fails rather than receiving the cached page.
const PROJECT_ARTIFACT = /^projects\//

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  const path = new URL(request.url).pathname.slice(new URL(self.registration.scope).pathname.length)
  if (PROJECT_ARTIFACT.test(path)) return
  event.respondWith(request.mode === 'navigate' ? page(request) : asset(request))
})
