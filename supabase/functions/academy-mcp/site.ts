/**
 * The function's only data source: the curriculum files the site build publishes under `coach/`
 * (docs/CURRICULUM_CATALOGUE.md), fetched from the configured ACADEMY_SITE_URL.
 *
 * - Every URL is ACADEMY_SITE_URL plus a fixed relative path under `coach/`. A client never
 *   supplies a URL, and a ref is checked against REF_PATTERN before it becomes a path.
 * - Cached per isolate: `coach/version.json` for CACHE_TTL_MS, the catalogue and the section files
 *   keyed by the curriculumVersion it names, so a new site build is picked up within the TTL.
 * - Bounded: a timeout per fetch, a byte cap per file, no redirects, and at most
 *   MAX_CACHED_RESOURCES resources and MAX_CACHED_RESOURCE_BYTES of section files in memory
 *   (least recently used evicted first).
 *
 * No Deno or Node API: `fetch` is a parameter, so the unit tests run this in Node.
 */
import { REF_PATTERN, sectionsPath, type Catalogue, type Section } from '../_shared/catalogue.js'
import { readCapped } from './policy.ts'

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>

export const CACHE_TTL_MS = 5 * 60_000
export const FETCH_TIMEOUT_MS = 8_000
export const MAX_CATALOGUE_BYTES = 4 * 1024 * 1024
export const MAX_SECTION_FILE_BYTES = 1024 * 1024
export const MAX_CACHED_RESOURCES = 200
/** Bytes of section files (as fetched) kept in memory across all cached resources. */
export const MAX_CACHED_RESOURCE_BYTES = 32 * 1024 * 1024

const VERSION_PATTERN = /^[0-9a-f]{16}$/
/** Hosts where plain http is accepted, for local development only. */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', 'host.docker.internal'])

/** A failure of the site itself (unreachable, malformed, mid-deploy): never the client's fault. */
export class SiteError extends Error {
  readonly code = 'upstream-error'
}

/**
 * ACADEMY_SITE_URL as a base URL ending in `/`, or undefined when it is missing or unsafe: it must be
 * https (http only on a local host), without credentials, query or fragment.
 */
export function parseSiteUrl(raw: string | undefined): URL | undefined {
  if (!raw) return undefined
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return undefined
  }
  const local = LOCAL_HOSTS.has(url.hostname)
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) return undefined
  if (url.username || url.password || url.search || url.hash) return undefined
  if (!url.pathname.endsWith('/')) url.pathname += '/'
  return url
}

export interface ResourceFiles {
  public: Section[]
  spoiler: Section[]
}

export interface Site {
  readonly baseUrl: URL
  /** The curriculumVersion of the published site (cached for CACHE_TTL_MS). */
  currentVersion(): Promise<string>
  catalogue(): Promise<Catalogue>
  /** The complete public and spoiler sections of a catalogued resource. */
  resource(ref: string): Promise<ResourceFiles>
  /** The app URL of a hash route: ACADEMY_SITE_URL + '#' + route. */
  routeUrl(route: string): string
  /** Bytes of section files held in the resource cache (for tests and diagnostics). */
  cachedResourceBytes(): number
}

export interface SiteOptions {
  baseUrl: URL
  fetch: Fetcher
  now?: () => number
  ttlMs?: number
  maxCachedResourceBytes?: number
}

export function createSite(options: SiteOptions): Site {
  const { baseUrl, fetch } = options
  const now = options.now ?? Date.now
  const ttl = options.ttlMs ?? CACHE_TTL_MS
  let version: { value: string; at: number } | undefined
  let pendingVersion: Promise<string> | undefined
  let cached: { version: string; catalogue: Promise<Catalogue> } | undefined
  const maxCachedBytes = options.maxCachedResourceBytes ?? MAX_CACHED_RESOURCE_BYTES
  /** Least recently used first. `bytes` is set once the files have arrived. */
  const resources = new Map<string, { files: Promise<ResourceFiles>; bytes: number }>()
  let cachedBytes = 0

  function forget(key: string) {
    const entry = resources.get(key)
    if (!entry) return
    cachedBytes -= entry.bytes
    resources.delete(key)
  }
  function evict() {
    for (const key of resources.keys()) {
      if (resources.size <= MAX_CACHED_RESOURCES && cachedBytes <= maxCachedBytes) break
      forget(key)
    }
  }

  /** Fetches a JSON file under coach/, with its size; undefined for 404. */
  async function getJson(path: string, maxBytes: number): Promise<{ value: unknown; bytes: number } | undefined> {
    const url = new URL(path, baseUrl)
    // Defence in depth: the path is built from validated parts, so it can never leave the base.
    if (!url.href.startsWith(baseUrl.href) || !path.startsWith('coach/'))
      throw new SiteError('Refusing a path outside coach/.')
    let response: Response
    try {
      response = await fetch(url.href, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        redirect: 'error',
        headers: { accept: 'application/json' },
      })
    } catch {
      throw new SiteError(`The curriculum site did not answer for ${path}.`)
    }
    if (response.status === 404) {
      await response.body?.cancel()
      return undefined
    }
    if (!response.ok) {
      await response.body?.cancel()
      throw new SiteError(`The curriculum site answered ${response.status} for ${path}.`)
    }
    const declared = Number(response.headers.get('content-length') ?? '0')
    const bytes = declared > maxBytes ? undefined : await readCapped(response.body, maxBytes)
    if (!bytes) throw new SiteError(`${path} is larger than ${maxBytes} bytes.`)
    try {
      return { value: JSON.parse(new TextDecoder().decode(bytes)) as unknown, bytes: bytes.byteLength }
    } catch {
      throw new SiteError(`${path} is not valid JSON.`)
    }
  }

  async function fetchVersion(): Promise<string> {
    const file = (await getJson('coach/version.json', 4096))?.value as { curriculumVersion?: unknown } | undefined
    const value = file?.curriculumVersion
    if (typeof value !== 'string' || !VERSION_PATTERN.test(value))
      throw new SiteError('coach/version.json is missing or has no curriculumVersion.')
    version = { value, at: now() }
    return value
  }

  function currentVersion(): Promise<string> {
    if (version && now() - version.at < ttl) return Promise.resolve(version.value)
    pendingVersion ??= fetchVersion().finally(() => {
      pendingVersion = undefined
    })
    return pendingVersion
  }

  async function fetchCatalogue(expected: string): Promise<Catalogue> {
    const file = (await getJson('coach/catalogue.json', MAX_CATALOGUE_BYTES))?.value as Catalogue | undefined
    if (!file || !Array.isArray(file.entries)) throw new SiteError('coach/catalogue.json is missing or malformed.')
    if (file.curriculumVersion !== expected)
      throw new SiteError('The catalogue and version.json disagree: the site is being deployed; try again shortly.')
    return file
  }

  async function catalogue(): Promise<Catalogue> {
    const v = await currentVersion()
    if (cached?.version !== v) {
      const promise = fetchCatalogue(v)
      cached = { version: v, catalogue: promise }
      resources.clear()
      cachedBytes = 0
      promise.catch(() => {
        if (cached?.catalogue === promise) cached = undefined
      })
    }
    return cached.catalogue
  }

  async function fetchResource(ref: string, v: string): Promise<ResourceFiles & { bytes: number }> {
    const [sections, spoilers] = await Promise.all([
      getJson(sectionsPath(ref, 'sections'), MAX_SECTION_FILE_BYTES),
      getJson(sectionsPath(ref, 'spoilers'), MAX_SECTION_FILE_BYTES),
    ])
    const s = sections?.value as { curriculumVersion?: string; public?: Section[] } | undefined
    const p = spoilers?.value as { curriculumVersion?: string; spoiler?: Section[] } | undefined
    if (!s || !Array.isArray(s.public)) throw new SiteError(`The section file of ${ref} is missing.`)
    if (s.curriculumVersion !== v || (p && p.curriculumVersion !== v))
      throw new SiteError('A section file is from another curriculum version: the site is being deployed.')
    return {
      public: s.public,
      spoiler: Array.isArray(p?.spoiler) ? p.spoiler : [],
      bytes: (sections?.bytes ?? 0) + (spoilers?.bytes ?? 0),
    }
  }

  async function resource(ref: string): Promise<ResourceFiles> {
    if (!REF_PATTERN.test(ref)) throw new SiteError('Refusing an invalid ref.')
    const v = (await catalogue()).curriculumVersion
    const key = `${v}|${ref}`
    const hit = resources.get(key)
    if (hit) {
      // Least recently used goes first: re-insert on every hit.
      resources.delete(key)
      resources.set(key, hit)
      return hit.files
    }
    const fetched = fetchResource(ref, v)
    const entry = { files: fetched.then(({ bytes: _bytes, ...files }) => files), bytes: 0 }
    resources.set(key, entry)
    fetched.then(
      ({ bytes }) => {
        if (resources.get(key) !== entry) return
        entry.bytes = bytes
        cachedBytes += bytes
        evict()
      },
      () => {
        if (resources.get(key) === entry) resources.delete(key)
      },
    )
    evict()
    return entry.files
  }

  return {
    baseUrl,
    cachedResourceBytes: () => cachedBytes,
    currentVersion,
    catalogue,
    resource,
    routeUrl: (route) => `${baseUrl.href}#${route}`,
  }
}
