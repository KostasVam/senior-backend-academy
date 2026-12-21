/**
 * Application state: loaded content plus the learner's raw records.
 * Every change is written through the persistence adapter immediately.
 *
 * Content comes in two levels (src/content/repository.ts). `meta` is loaded at start-up and
 * is complete for everything progress depends on: every item's id, revision, module,
 * subtopic and difficulty, the whole concept registry and the paths. Progress is always
 * derived from it, never from a partly loaded state. `content` adds the item bodies; it is
 * loaded when a page needs it (`<WithContent>`) or in the background after start-up.
 */
import { createContext, useContext, useDeferredValue, useMemo } from 'react'
import { create } from 'zustand'
import { loadContent, loadMeta, loadSpecializations, buildIndex, type ContentIndex, type MetaIndex } from '@/content/repository'
import type { Specialization } from '@/domain/content/specialization'
import { diagnose } from '@/domain/diagnostics'
import { announceChange, listenForChanges } from './crossTab'
import { projectMeta } from '@/content/meta'
import { now } from '@/domain/clock'
import { DATA_VERSION, type PersistenceAdapter, type Snapshot } from '@/domain/persistence/adapter'
import { databaseName, IndexedDbAdapter } from '@/domain/persistence/idb'
import { tombstoneFor } from '@/domain/sync/merge'
import { activeProfile } from './profile'
import { MemoryAdapter } from '@/domain/persistence/memory'
import { migrateSnapshot } from '@/domain/persistence/migrations'
import { clearDerivedCache, derive, type Derived } from '@/domain/replay'
import { timedAsync } from '@/domain/perf'
import {
  DEFAULT_SETTINGS,
  type Attempt,
  type DesignWorkspace,
  type ItemState,
  type LearningEvent,
  type ProjectWorkspace,
  type SessionRecord,
  type Settings,
  type Story,
  type Theme,
} from '@/domain/types'

export interface AppState {
  status: 'loading' | 'ready' | 'error'
  error: string | null
  /** `memory` means the browser refused persistent storage: progress is lost when the tab closes. */
  storage: 'indexeddb' | 'memory'
  /** Set when a write failed after start-up. */
  saveError: string | null
  /** Start-up content: enough for progress, planning and lists. Set when status is ready. */
  meta: MetaIndex | null
  /** The full content, once loaded. */
  content: ContentIndex | null
  /** Set when loading the full content failed; cleared by a retry. */
  contentError: string | null
  /**
   * The specialization tracks, loaded on their own for the coach summary (Part 9B): the summary
   * must not depend on whether a page happened to load the full content first.
   */
  specializations: Specialization[] | null
  attempts: Attempt[]
  sessions: Record<string, SessionRecord>
  itemState: Record<string, ItemState>
  designs: Record<string, DesignWorkspace>
  stories: Story[]
  /** Study activity that is never evidence: lessons opened, segments read, skips. */
  events: LearningEvent[]
  /** Engineering project workspaces: reported by the learner, never evidence. */
  projects: Record<string, ProjectWorkspace>
  settings: Settings
}

export const useApp = create<AppState>(() => ({
  status: 'loading',
  error: null,
  storage: 'memory',
  saveError: null,
  meta: null,
  content: null,
  contentError: null,
  specializations: null,
  attempts: [],
  sessions: {},
  itemState: {},
  designs: {},
  stories: [],
  events: [],
  projects: {},
  settings: { ...DEFAULT_SETTINGS },
}))

let adapter: PersistenceAdapter = new MemoryAdapter()
/** The local profile open now: undefined for the anonymous profile, otherwise the account id. */
let openProfileId: string | undefined

/** The adapter of the open profile, for the sync engine. */
export function currentAdapter(): { adapter: PersistenceAdapter; profile: string | undefined } {
  return { adapter, profile: openProfileId }
}

const inFlight = new Set<Promise<void>>()

/** What the learner is told when a write fails (Part 9B: a full disk is named as such). */
export function saveErrorMessage(error: unknown): string {
  const name = typeof error === 'object' && error !== null && 'name' in error ? String(error.name) : ''
  if (name === 'QuotaExceededError')
    return 'The browser’s storage for this site is full, so this change was not saved.'
  return error instanceof Error && error.message ? error.message : 'The browser refused to save.'
}

/** Counts this tab's own changes, so a reload from storage can tell that one happened while it read. */
let localChanges = 0

function persist(write: Promise<void>): void {
  localChanges++
  const tracked = write.catch((error: unknown) => {
    const name = typeof error === 'object' && error !== null && 'name' in error ? String(error.name) : 'unknown'
    diagnose('save-failed', { error: name })
    useApp.setState({ saveError: saveErrorMessage(error) })
  })
  inFlight.add(tracked)
  void tracked.finally(() => inFlight.delete(tracked))
  // Other tabs of this profile read what is stored once the write is done (Part 9B).
  void write.then(() => announceChange(openProfileId, 'write'), () => undefined)
}

/** Flushes debounced writes and waits until every write started so far has finished. */
export async function writesSettled(): Promise<void> {
  flushWrites()
  while (inFlight.size) await Promise.all([...inFlight])
}

function applySnapshot(snapshot: Snapshot): void {
  useApp.setState({
    attempts: snapshot.attempts,
    sessions: Object.fromEntries(snapshot.sessions.map((s) => [s.id, s])),
    itemState: Object.fromEntries(snapshot.itemState.map((s) => [s.itemId, s])),
    designs: Object.fromEntries(snapshot.designs.map((d) => [d.id, d])),
    stories: snapshot.stories,
    events: snapshot.events,
    projects: Object.fromEntries(snapshot.projects.map((p) => [p.id, p])),
    settings: { ...DEFAULT_SETTINGS, ...snapshot.settings },
  })
}

export function currentSnapshot(): Snapshot {
  const s = useApp.getState()
  return {
    dataVersion: DATA_VERSION,
    attempts: s.attempts,
    sessions: Object.values(s.sessions),
    itemState: Object.values(s.itemState),
    designs: Object.values(s.designs),
    stories: s.stories,
    events: s.events,
    projects: Object.values(s.projects),
    settings: s.settings,
  }
}

export function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') return
  const dark =
    theme === 'dark' ||
    (theme === 'system' && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
  try {
    localStorage.setItem('sba-theme', theme)
  } catch {
    // The theme is also kept in settings; localStorage only avoids a flash on load.
  }
}

/** The metadata of a fully loaded index, for tests and callers that already have everything. */
export function metaOf(content: ContentIndex): MetaIndex {
  return buildIndex({ ...content, ...projectMeta(content) })
}

/**
 * Loads the full content once; concurrent callers share the load. On failure the error is
 * kept for the page to show with a retry, and nothing derived from progress changes.
 */
let contentLoad: Promise<ContentIndex | null> | undefined

export function ensureContent(): Promise<ContentIndex | null> {
  const existing = useApp.getState().content
  if (existing) return Promise.resolve(existing)
  if (contentLoad) return contentLoad
  useApp.setState({ contentError: null })
  contentLoad = timedAsync('content-full', loadContent)
    .then(
      (content) => {
        useApp.setState({ content })
        return content
      },
      (error: unknown) => {
        useApp.setState({ contentError: error instanceof Error ? error.message : String(error) })
        return null
      },
    )
    .finally(() => {
      contentLoad = undefined
    })
  return contentLoad
}

/** The specialization tracks (small), once; the coach summary and the coach page use them. */
export async function ensureSpecializations(): Promise<Specialization[]> {
  const s = useApp.getState()
  if (s.content) return s.content.specializations
  if (s.specializations) return s.specializations
  const specializations = await loadSpecializations()
  useApp.setState({ specializations })
  return specializations
}

/** Opens a profile's storage (or the given adapter), upgrading stored data to the current version. */
async function openStorage(given: PersistenceAdapter | undefined, profile: string | undefined): Promise<Snapshot> {
  openProfileId = profile
  if (given) {
    adapter = given
  } else {
    try {
      adapter = await IndexedDbAdapter.open(databaseName(profile))
    } catch {
      adapter = new MemoryAdapter()
    }
  }
  const stored = await adapter.load()
  if (stored.dataVersion === DATA_VERSION) return stored
  // Keep a copy of the data exactly as it was, then upgrade it.
  await adapter.backup(stored)
  const snapshot = migrateSnapshot(stored)
  await adapter.replaceAll(snapshot)
  return snapshot
}

/**
 * Switches to another local profile (docs/SYNC_ARCHITECTURE.md, section 4): finishes this
 * profile's writes, closes its storage and shows the other one. Nothing is merged or deleted.
 */
export async function openProfile(profile: string | undefined, given?: PersistenceAdapter): Promise<void> {
  await writesSettled()
  deletedStories = []
  if (adapter instanceof IndexedDbAdapter) adapter.close()
  const snapshot = await openStorage(given, profile)
  forgetDerived()
  applySnapshot(snapshot)
  applyTheme(snapshot.settings.theme)
  useApp.setState({ storage: adapter.kind, saveError: null })
}

/** Loads start-up content and stored progress. Safe to call more than once in tests with explicit arguments. */
export async function bootstrap(
  options: { adapter?: PersistenceAdapter; content?: ContentIndex; profile?: string } = {},
): Promise<void> {
  try {
    const meta = options.content ? metaOf(options.content) : await timedAsync('content', loadMeta)
    const snapshot = await timedAsync('persistence', () =>
      openStorage(options.adapter, options.adapter ? options.profile : activeProfile()),
    )
    applySnapshot(snapshot)
    applyTheme(snapshot.settings.theme)
    useApp.setState({
      status: 'ready',
      meta,
      content: options.content ?? useApp.getState().content,
      storage: adapter.kind,
      error: null,
    })
  } catch (error) {
    useApp.setState({ status: 'error', error: error instanceof Error ? error.message : String(error) })
  }
}

// --- actions ---------------------------------------------------------------

export function recordAttempts(attempts: readonly Attempt[]): void {
  if (!attempts.length) return
  const ids = new Set(attempts.map((a) => a.id))
  useApp.setState((s) => ({ attempts: [...s.attempts.filter((a) => !ids.has(a.id)), ...attempts] }))
  persist(adapter.putAttempts(attempts))
}

export function recordEvents(events: readonly LearningEvent[]): void {
  if (!events.length) return
  const ids = new Set(events.map((e) => e.id))
  useApp.setState((s) => ({ events: [...s.events.filter((e) => !ids.has(e.id)), ...events] }))
  persist(adapter.putEvents(events))
}

/**
 * Sessions and design workspaces change on every keystroke, so their writes are
 * coalesced: state updates at once, storage follows within 300 ms, and anything
 * pending is flushed when the page is hidden.
 */
const pendingWrites = new Map<string, { timer: ReturnType<typeof setTimeout>; run: () => void }>()

function schedule(key: string, run: () => void): void {
  localChanges++
  const existing = pendingWrites.get(key)
  if (existing) clearTimeout(existing.timer)
  const fire = () => {
    pendingWrites.delete(key)
    run()
  }
  pendingWrites.set(key, { timer: setTimeout(fire, 300), run: fire })
}

export function flushWrites(): void {
  for (const { timer, run } of [...pendingWrites.values()]) {
    clearTimeout(timer)
    run()
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushWrites()
  })
  window.addEventListener('pagehide', flushWrites)
}

export function saveSession(session: SessionRecord): SessionRecord {
  const next = { ...session, updatedAt: now() }
  const isNew = !useApp.getState().sessions[next.id]
  useApp.setState((s) => ({ sessions: { ...s.sessions, [next.id]: next } }))
  // A new session is written at once (Part 9B): a reload within the debounce used to lose it,
  // because a write started on page hide does not finish before the page is gone.
  if (isNew) {
    persist(adapter.putSession(next))
    return next
  }
  schedule(`session:${next.id}`, () => {
    const latest = useApp.getState().sessions[next.id]
    if (latest) persist(adapter.putSession(latest))
  })
  return next
}

export function deleteSession(id: string): void {
  const removed = useApp.getState().sessions[id]
  useApp.setState((s) => {
    const { [id]: _removed, ...rest } = s.sessions
    return { sessions: rest }
  })
  const pending = pendingWrites.get(`session:${id}`)
  if (pending) {
    clearTimeout(pending.timer)
    pendingWrites.delete(`session:${id}`)
  }
  persist(adapter.deleteSession(id, removed && tombstoneFor('session', removed, now())))
}

function patchItemState(itemId: string, patch: Partial<Omit<ItemState, 'itemId' | 'updatedAt'>>): void {
  const previous = useApp.getState().itemState[itemId] ?? { itemId, bookmarked: false, updatedAt: 0 }
  const next: ItemState = { ...previous, ...patch, updatedAt: now() }
  useApp.setState((s) => ({ itemState: { ...s.itemState, [itemId]: next } }))
  persist(adapter.putItemState(next))
}

export function toggleBookmark(itemId: string): void {
  patchItemState(itemId, { bookmarked: !useApp.getState().itemState[itemId]?.bookmarked })
}

export function setNote(itemId: string, note: string): void {
  patchItemState(itemId, { note })
}

/** Saves a problem report for an item, or removes it when `text` is blank. */
export function setReport(itemId: string, text: string, rev?: number): void {
  const previous = useApp.getState().itemState[itemId] ?? { itemId, bookmarked: false, updatedAt: 0 }
  const { report: _old, ...rest } = previous
  const trimmed = text.trim()
  const next: ItemState = trimmed
    ? { ...rest, report: { text: trimmed, at: now(), ...(rev !== undefined && { rev }) }, updatedAt: now() }
    : { ...rest, updatedAt: now() }
  useApp.setState((s) => ({ itemState: { ...s.itemState, [itemId]: next } }))
  persist(adapter.putItemState(next))
}

export function setSuspended(itemId: string, suspended: boolean): void {
  patchItemState(itemId, { suspended })
}

export function saveDesign(workspace: DesignWorkspace): DesignWorkspace {
  const next = { ...workspace, updatedAt: now() }
  useApp.setState((s) => ({ designs: { ...s.designs, [next.id]: next } }))
  schedule(`design:${next.id}`, () => {
    const latest = useApp.getState().designs[next.id]
    if (latest) persist(adapter.putDesign(latest))
  })
  return next
}

export function deleteDesign(id: string): void {
  const removed = useApp.getState().designs[id]
  useApp.setState((s) => {
    const { [id]: _removed, ...rest } = s.designs
    return { designs: rest }
  })
  const pending = pendingWrites.get(`design:${id}`)
  if (pending) {
    clearTimeout(pending.timer)
    pendingWrites.delete(`design:${id}`)
  }
  persist(adapter.deleteDesign(id, removed && tombstoneFor('design', removed, now())))
}

export function saveProject(workspace: ProjectWorkspace): ProjectWorkspace {
  const next = { ...workspace, updatedAt: now() }
  useApp.setState((s) => ({ projects: { ...s.projects, [next.id]: next } }))
  schedule(`project:${next.id}`, () => {
    const latest = useApp.getState().projects[next.id]
    if (latest) persist(adapter.putProject(latest))
  })
  return next
}

/** Removes a project workspace. Its learning events stay: raw history is never discarded. */
export function deleteProject(id: string): void {
  const removed = useApp.getState().projects[id]
  useApp.setState((s) => {
    const { [id]: _removed, ...rest } = s.projects
    return { projects: rest }
  })
  const pending = pendingWrites.get(`project:${id}`)
  if (pending) {
    clearTimeout(pending.timer)
    pendingWrites.delete(`project:${id}`)
  }
  persist(adapter.deleteProject(id, removed && tombstoneFor('project', removed, now())))
}

/** Creates or replaces a story. */
export function saveStory(story: Story): Story {
  const next = { ...story, updatedAt: now() }
  useApp.setState((s) => ({
    stories: s.stories.some((x) => x.id === next.id)
      ? s.stories.map((x) => (x.id === next.id ? next : x))
      : [...s.stories, next],
  }))
  schedule('stories', writeStories)
  return next
}

/** Story deletions waiting for the debounced story write, which records their tombstones. */
let deletedStories: ReturnType<typeof tombstoneFor>[] = []

export function deleteStory(id: string): void {
  const removed = useApp.getState().stories.find((x) => x.id === id)
  if (removed) deletedStories.push(tombstoneFor('story', removed, now()))
  useApp.setState((s) => ({ stories: s.stories.filter((x) => x.id !== id) }))
  schedule('stories', writeStories)
}

function writeStories(): void {
  const tombstones = deletedStories
  deletedStories = []
  persist(adapter.putStories(useApp.getState().stories, tombstones))
}

/** Patch the settings. An explicit `undefined` clears an optional setting. */
export function updateSettings(patch: { [K in keyof Settings]?: Settings[K] | undefined }): void {
  const merged: Record<string, unknown> = { ...useApp.getState().settings, ...patch }
  for (const key of Object.keys(merged)) if (merged[key] === undefined) delete merged[key]
  const next = merged as unknown as Settings
  useApp.setState({ settings: next })
  if (patch.theme) applyTheme(patch.theme)
  persist(adapter.patchSettings(patch))
}

/** Replaces all stored progress (import, or "delete all data"). */
export async function replaceAllData(snapshot: Snapshot): Promise<void> {
  for (const { timer } of pendingWrites.values()) clearTimeout(timer)
  pendingWrites.clear()
  deletedStories = []
  await adapter.replaceAll(snapshot)
  forgetDerived()
  applySnapshot(snapshot)
  applyTheme(snapshot.settings.theme)
  announceChange(openProfileId, 'replace')
}

/**
 * Shows what is stored now, after a sync applied changes in this tab or another one. Pending
 * debounced writes are flushed first, so they are part of what is stored.
 */
export async function reloadFromStorage(options: { otherTab?: boolean } = {}, round = 0): Promise<void> {
  // A change made in this tab while the stored data was being read is not in what was read, and
  // showing the read would put the old record back on screen, from where the next debounced write
  // would store it (Part 9B review). Read again until no change came in between.
  const store = adapter
  for (let attempt = 0; attempt < 3; attempt++) {
    await writesSettled()
    const before = localChanges
    const { snapshot } = await store.readForSync()
    // The profile was switched (or replaced) while this read ran: what was read is not this tab's
    // any more, and the newly opened profile was loaded by its own opening (Part 9B review).
    if (adapter !== store) return
    if (localChanges === before && pendingWrites.size === 0 && inFlight.size === 0) {
      // Only the state change itself is marked as not this tab's own: a learner change made while
      // the read ran is this tab's own, and the sync scheduler must still see it.
      reloadingForOtherTab = options.otherTab ?? false
      try {
        // What another tab or a sync replaced may include deleted data: no derivation of the old
        // history stays cached.
        forgetDerived()
        applySnapshot(snapshot)
      } finally {
        reloadingForOtherTab = false
      }
      return
    }
  }
  // The learner keeps changing things: try again once they pause, rather than leave another tab's
  // import or deletion unshown, where a later whole-list write could undo it (Part 9B review).
  if (round < RELOAD_ROUNDS)
    setTimeout(() => {
      if (adapter === store) void reloadFromStorage(options, round + 1)
    }, RELOAD_RETRY_MS)
}

/** A reload that kept meeting local changes tries again this much later, this many times. */
const RELOAD_RETRY_MS = 2_000
const RELOAD_ROUNDS = 10

let reloadingForOtherTab = false
/**
 * True while this tab shows a change that is not its own (another tab's, or one a sync stored),
 * which the sync scheduler must not push back.
 */
export function showingOtherTabChange(): boolean {
  return reloadingForOtherTab
}

let stopCrossTab: (() => void) | undefined
/** Starts listening for other tabs' stored changes to the open profile (once, in the browser). */
export function startCrossTab(): void {
  stopCrossTab ??= listenForChanges({
    profile: () => openProfileId,
    reload: () => reloadFromStorage({ otherTab: true }),
  })
}

export function emptySnapshot(): Snapshot {
  return {
    dataVersion: DATA_VERSION,
    attempts: [],
    sessions: [],
    itemState: [],
    designs: [],
    stories: [],
    events: [],
    projects: [],
    settings: { ...DEFAULT_SETTINGS },
  }
}

// --- hooks -----------------------------------------------------------------

/** Start-up content. Available on every page once the app is ready. */
export function useMeta(): MetaIndex {
  const meta = useApp((s) => s.meta)
  if (!meta) throw new Error('Content is not loaded yet')
  return meta
}

/** The full content. Only for pages inside `<WithContent>`, which loads it first. */
export function useContent(): ContentIndex {
  const content = useApp((s) => s.content)
  // Inside a page that loads only its own items (Part 9B, P9B.4), their partial index.
  const scoped = useContext(ScopedContent)
  const value = content ?? scoped
  if (!value) throw new Error('The full content is not loaded yet')
  return value
}

/**
 * The partial index of a page that loads only the bodies it shows (`<WithContent items>`).
 * Lookups by id are complete for those items; lists are not, so pages that list items use the
 * full content.
 */
export const ScopedContent = createContext<ContentIndex | null>(null)

/** The full content when it is loaded, otherwise null: for pages that work without it and add detail with it. */
export function useContentIfLoaded(): ContentIndex | null {
  return useApp((s) => s.content)
}

/**
 * Drops every remembered derivation when the history is replaced or another profile opens, so that
 * no cache keeps deleted or another profile's data reachable (results were already correct: the
 * caches compare their inputs; Part 9B review).
 */
function forgetDerived(): void {
  derivedCache = []
  clearDerivedCache()
}

/** The last two derivations: the current history, and the one before it while a deferred render catches up. */
let derivedCache: { content: MetaIndex; attempts: Attempt[]; interviewDate: string | undefined; bucket: number; value: Derived }[] = []

function derivedFor(content: MetaIndex, attempts: Attempt[], interviewDate: string | undefined): Derived {
  const t = now()
  const bucket = Math.floor(t / 600_000)
  const hit = derivedCache.find((c) => c.content === content && c.attempts === attempts && c.interviewDate === interviewDate && c.bucket === bucket)
  if (hit) return hit.value
  const value = derive(content, attempts, interviewDate, t)
  derivedCache = [{ content, attempts, interviewDate, bucket, value }, ...derivedCache].slice(0, 2)
  return value
}

/** Progress derived from the attempt history. Recomputed when attempts change, and every ten minutes. */
export function getDerived(): Derived {
  const s = useApp.getState()
  if (!s.meta) throw new Error('Content is not loaded yet')
  return derivedFor(s.meta, s.attempts, s.settings.interviewDate)
}

/**
 * Progress for rendering. The history is a deferred value (Part 9B, P9B.5): after an answer,
 * React first renders with the progress it already has, so the feedback appears at once, and
 * then derives the new progress in a following render. Actions that need the current progress
 * call `getDerived()`, which is never deferred.
 */
export function useDerived(): Derived {
  return useDerivedHistory().derived
}

/**
 * The derived progress together with the history it was derived from. Both are the deferred
 * value, so a view that reads raw attempts next to the evidence (the concept rules' recently
 * answered items) never sees a new answer with the old evidence (Part 9B review).
 */
export function useDerivedHistory(): { derived: Derived; attempts: readonly Attempt[] } {
  const content = useApp((s) => s.meta)
  const attempts = useDeferredValue(useApp((s) => s.attempts))
  const interviewDate = useApp((s) => s.settings.interviewDate)
  const derived = useMemo(() => {
    if (!content) throw new Error('Content is not loaded yet')
    return derivedFor(content, attempts, interviewDate)
  }, [content, attempts, interviewDate])
  return { derived, attempts }
}
