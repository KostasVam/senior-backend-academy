/**
 * Shares the coach context with the learner's AI connector (Part 8.1, P8.1.2;
 * docs/COACH_ARCHITECTURE.md, Path 3). Loaded on demand, after a sync or from the Coach page, so
 * the builder never enters the start-up chunk.
 *
 * - Only while the learner has switched on "Share with my AI connector"
 *   (`settings.coach.shareWithConnector`) and cloud sync is on: after a successful sync that left
 *   nothing pending, the compact context is built with the existing builder (src/domain/coach,
 *   data-minimized defaults; the background only if `shareBackground` is ticked) and stored with
 *   `push_coach_context`, a first-party RPC that writes only the caller's own row.
 * - Debounced (PUSH_DEBOUNCE_MS), skipped when the same revision was shared recently, refused above
 *   MAX_CONTEXT_BYTES, and retried at most RETRY_DELAYS_MS.length times after a network failure.
 * - Never throws into the sync path: every failure becomes a status the Coach page shows.
 * - Switching sharing on calls `enable_coach_sharing` once, with the time the learner agreed. If it
 *   fails, the toggle is reverted and nothing is retried later: a deferred switch-on could undo a
 *   switch-off made meanwhile on another device (the database also refuses a stale consent).
 *   Whether sharing is on is also the account's
 *   state in the database (20261213000000_coach_sharing.sql), and the database refuses a push while
 *   it is off (`sharing_off`). So a push from another device or tab, or one whose response was lost,
 *   cannot recreate a summary the learner switched off anywhere. When this device's push is refused
 *   that way, it switches sharing off here too and says so.
 * - Switching sharing off calls `delete_coach_context` (sharing off and the summary deleted, in one
 *   transaction), whatever state a push is in. A push already sent finishes first. If the deletion
 *   fails, it is owed (stored per profile) and retried after the next successful sync, or by the
 *   learner.
 * - Every request is bound to the profile it was made for: before each one, the open profile and
 *   the signed-in user must still be that profile's account (as in src/app/sync/scheduler.ts).
 * - Just before the summary is built, the stored sync state is read again: if changes are pending or
 *   the revision moved, nothing is pushed (the next sync shares), so unsynced changes are never
 *   labelled with an older revision.
 */
import { diagnose } from '@/domain/diagnostics'
import { currentAdapter, currentSnapshot, ensureSpecializations, updateSettings, useApp } from '@/app/store'
import { authClient, storedSession } from '@/app/sync/auth'
import { APP_VERSION } from '@/app/version'
import { now as clockNow } from '@/domain/clock'
import { buildCoachContext } from '@/domain/coach/context'
import { toVersion1, type CoachContext, type CoachPreset } from '@/domain/coach/schema'
import { readShareRecord, setCoachShare, sharingActive, useCoachShare, writeShareRecord } from './shareStatus'

/** The database refuses a projection over 256 KiB (octet_length of the jsonb text). */
export const MAX_CONTEXT_BYTES = 256 * 1024
/** Several syncs in a row become one push. */
export const PUSH_DEBOUNCE_MS = 2_000
/** After a network failure: at most this many retries, then the next successful sync tries again. */
export const RETRY_DELAYS_MS = [10_000, 60_000] as const
/** The same revision is shared again only after this long (a new study day changes today's plan). */
export const REPUSH_AFTER_MS = 15 * 60_000
/** The shared context: the builder's default preset, compact. */
export const SHARE_PRESET: CoachPreset = 'weekly'

/** The part of a Supabase client this module uses. */
export interface RpcClient {
  rpc(
    fn: string,
    args?: Record<string, unknown>,
  ): PromiseLike<{ error: { message?: string; code?: string } | null; status?: number }>
}

export interface BuildRequest {
  revision: number
  curriculumVersion: string
  now: number
  includeBackground: boolean
  lastSyncedAt?: number
}

export interface SharerDeps {
  client: () => RpcClient
  profile: () => string | undefined
  /** Sharing chosen and cloud sync on, checked again before every push. */
  sharingOn: () => boolean
  includeBackground: () => boolean
  build: (request: BuildRequest) => CoachContext
  /** Loads what `build` reads beyond the start-up content (the specialization tracks). */
  prepare?: () => Promise<unknown>
  curriculumVersion: () => Promise<string>
  now: () => number
  /** Asks for a sync now (turning sharing on); the share follows the sync. */
  requestSync?: () => void
  /** The signed-in user's id; every request needs it to be the profile's account. */
  sessionUser?: () => Promise<string | undefined>
  /** The profile's sync state now: read again just before the summary is built. */
  currentSync?: () => Promise<{ pending: boolean; revision: number } | undefined>
  /** The cloud says sharing is off for the account: switch the device setting off. */
  onSharingOff?: (profile: string) => void
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (handle: unknown) => void
}

/** Shown when the database refused a push because sharing was switched off for the account. */
export const SHARING_OFF_ELSEWHERE =
  'Sharing was switched off for your account, on another device or tab, so it is now off here too. Nothing more is shared until you turn it on again.'

export interface SyncInfo {
  revision: number
  /** Local changes not yet in the cloud: the context would describe more than `revision`. */
  pending: boolean
  lastSyncedAt?: number
}

const utf8 = (text: string) => new TextEncoder().encode(text).length

/** Refusals of a version 1 summary that show the cloud read it: about the data, not the version. */
const VERSION_NEUTRAL_REFUSALS = new Set(['stale_context_revision', 'sharing_off', 'context_too_large'])

/**
 * The size of `value` as PostgreSQL's jsonb text, which the database's limit measures: JSON with a
 * space after every `:` and `,`. An upper bound for keys in any order.
 */
export function jsonbTextBytes(value: unknown): number {
  if (value === null || typeof value !== 'object') return utf8(JSON.stringify(value ?? null))
  if (Array.isArray(value))
    return 2 + value.reduce<number>((n, v) => n + jsonbTextBytes(v), 0) + Math.max(0, value.length - 1) * 2
  const entries = Object.entries(value).filter(([, v]) => v !== undefined)
  return (
    2 +
    entries.reduce((n, [k, v]) => n + utf8(JSON.stringify(k)) + 2 + jsonbTextBytes(v), 0) +
    Math.max(0, entries.length - 1) * 2
  )
}

const FIXED_ERRORS: Record<string, string> = {
  context_too_large: 'The summary is larger than the cloud accepts; nothing was shared.',
  invalid_payload: 'The cloud refused the summary as malformed; nothing was shared.',
  unsupported_schema_version: 'The cloud does not accept this version of the summary; nothing was shared.',
  not_authenticated: 'Sign in again to share the summary.',
  first_party_only: 'The cloud refused the request.',
  sharing_off: SHARING_OFF_ELSEWHERE,
  stale_consent:
    'Sharing was switched off on another device after you agreed here. Turn it on again to share from this device.',
  stale_context_revision:
    'A summary from a newer sync is already stored, probably from another device; this device shares again after its next sync.',
}

function describe(error: { message?: string } | null | undefined): string {
  const known = error?.message ? FIXED_ERRORS[error.message] : undefined
  return known ?? 'The cloud did not accept the summary.'
}

function retryable(error: { message?: string } | null | undefined, status: number | undefined): boolean {
  if (error?.message && FIXED_ERRORS[error.message]) return false
  return status === undefined || status === 0 || status >= 500
}

type Target = SyncInfo & { profile: string }
type RpcResult = { error: { message?: string } | null; status?: number }

export function createCoachSharer(deps: SharerDeps) {
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms))
  const clearTimer = deps.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>))
  let timer: unknown
  let target: Target | undefined
  let attempt = 0
  let force = false
  /** Bumped by turnOff: a push started before it does not report or retry. */
  let generation = 0
  let inflight: Promise<void> | undefined
  let enabling: Promise<boolean> | undefined
  let removing: Promise<boolean> | undefined
  /**
   * Part 9B: the cloud refused a version 2 summary (a server not yet updated, during a partial
   * deployment), so this page shares version 1 until it is reloaded.
   */
  let version1Only = false

  function cancel() {
    if (timer !== undefined) clearTimer(timer)
    timer = undefined
  }

  function schedule(ms: number) {
    cancel()
    const gen = generation
    timer = setTimer(() => {
      timer = undefined
      const run = pushOnce(gen).catch(() => {
        setCoachShare({ state: 'failed', message: 'The summary could not be shared.' })
      })
      inflight = run.finally(() => {
        if (inflight === run) inflight = undefined
      })
    }, ms)
  }

  function fail(message: string, canRetry: boolean) {
    if (canRetry && attempt < RETRY_DELAYS_MS.length) {
      schedule(RETRY_DELAYS_MS[attempt]!)
      attempt++
      setCoachShare({ state: 'failed', message: `${message} Trying again shortly.` })
      return
    }
    target = undefined
    setCoachShare({ state: 'failed', message: `${message} It is tried again after the next sync.` })
  }

  /** The open profile is still `profile`, and the signed-in user is its account. */
  async function bound(profile: string): Promise<boolean> {
    if (deps.profile() !== profile) return false
    if (!deps.sessionUser) return true
    try {
      return (await deps.sessionUser()) === profile && deps.profile() === profile
    } catch {
      return false
    }
  }

  async function call(fn: string, args?: Record<string, unknown>): Promise<RpcResult> {
    try {
      return await deps.client().rpc(fn, args)
    } catch {
      return { error: { message: 'network' }, status: 0 }
    }
  }

  /** The cloud has sharing off for the account: stop here too, and say so. */
  function stoppedElsewhere(profile: string) {
    cancel()
    target = undefined
    attempt = 0
    writeShareRecord(profile, {})
    try {
      deps.onSharingOff?.(profile)
    } catch {
      // The message below still tells the learner.
    }
    setCoachShare({ state: 'idle', last: undefined, message: SHARING_OFF_ELSEWHERE })
  }

  /** enable_coach_sharing for `profile`, with the time the learner agreed. Called once, never replayed. */
  async function enableNow(profile: string, consentAt: string): Promise<RpcResult> {
    if (!(await bound(profile))) return { error: { message: 'not_authenticated' }, status: 401 }
    return call('enable_coach_sharing', { p_consent_at: consentAt })
  }

  async function pushOnce(gen: number): Promise<void> {
    const sync = target
    if (!sync || gen !== generation || !deps.sharingOn()) return
    const { profile } = sync
    if (deps.profile() !== profile) {
      target = undefined
      return
    }
    setCoachShare({ state: 'sharing', message: undefined })
    let context: CoachContext
    try {
      const curriculumVersion = await deps.curriculumVersion()
      await deps.prepare?.()
      // Changes made since the sync would be labelled with its revision: then the next sync shares.
      if (deps.currentSync) {
        const now = await deps.currentSync()
        if (!now || now.pending || now.revision !== sync.revision || deps.profile() !== profile) {
          target = undefined
          setCoachShare({ state: 'waiting', message: undefined })
          return
        }
      }
      context = deps.build({
        revision: sync.revision,
        curriculumVersion,
        now: deps.now(),
        includeBackground: deps.includeBackground(),
        ...(sync.lastSyncedAt !== undefined ? { lastSyncedAt: sync.lastSyncedAt } : {}),
      })
    } catch {
      fail('The summary could not be prepared.', false)
      return
    }
    if (version1Only && context.schemaVersion !== 1) context = toVersion1(context)
    let bytes = jsonbTextBytes(context)
    diagnose('coach-share', { bytes, limit: MAX_CONTEXT_BYTES })
    if (bytes > MAX_CONTEXT_BYTES) {
      target = undefined
      setCoachShare({
        state: 'failed',
        message: `The summary is ${Math.ceil(bytes / 1024)} KiB, over the ${MAX_CONTEXT_BYTES / 1024} KiB limit; nothing was shared.`,
      })
      return
    }
    // Sharing may have been switched off, or the account changed, while the summary was prepared.
    if (gen !== generation || !deps.sharingOn()) return
    if (!(await bound(profile))) {
      target = undefined
      setCoachShare({ state: 'failed', message: 'The signed-in account changed; nothing was shared.' })
      return
    }
    const push = (payload: CoachContext) =>
      call('push_coach_context', {
        p_payload: payload,
        p_snapshot_revision: sync.revision,
        p_curriculum_version: payload.metadata.curriculumVersion ?? 'unknown',
        p_schema_version: payload.schemaVersion,
        p_generated_at: payload.metadata.generatedAt,
      })
    let result = await push(context)
    // A server that knows only version 1 answers invalid_payload (before Part 9B) or
    // unsupported_schema_version (after): share version 1 instead. This page keeps to version 1
    // only once the cloud has taken it, or refused it for a reason about the data rather than the
    // form (a newer revision is stored, or sharing is off). A network or server failure, or a
    // version 1 refused as malformed too, proves nothing about the version: the next push tries
    // version 2 again (Part 9B review).
    const refusedForm = (message: string | undefined) => message === 'invalid_payload' || message === 'unsupported_schema_version'
    if (gen === generation && context.schemaVersion !== 1 && refusedForm(result.error?.message)) {
      const refused = { refused: context.schemaVersion, error: result.error!.message }
      context = toVersion1(context)
      bytes = jsonbTextBytes(context)
      result = await push(context)
      if (gen === generation && (!result.error || VERSION_NEUTRAL_REFUSALS.has(result.error.message ?? ''))) version1Only = true
      diagnose('coach-share-version-1', { ...refused, bytes, kept: version1Only })
    }
    if (gen !== generation) return
    if (result.error?.message === 'sharing_off') {
      stoppedElsewhere(profile)
      return
    }
    if (result.error) {
      fail(describe(result.error), retryable(result.error, result.status))
      return
    }
    if (deps.profile() !== profile) return
    const last = { revision: sync.revision, at: deps.now(), bytes }
    writeShareRecord(profile, { last })
    target = undefined
    attempt = 0
    setCoachShare({ state: 'shared', last, message: undefined })
  }

  async function deleteShared(): Promise<boolean> {
    const profile = deps.profile()
    if (!profile) return false
    setCoachShare({ state: 'removing', message: undefined })
    const ok = (await bound(profile)) && !(await call('delete_coach_context')).error
    if (!ok) {
      if (deps.profile() === profile)
        setCoachShare({
          state: 'remove-failed',
          message:
            'The shared summary could not be deleted from the cloud yet. Sharing is off on this device; the deletion is tried again after the next sync, or try again now.',
        })
      return false
    }
    writeShareRecord(profile, {})
    if (deps.profile() === profile) setCoachShare({ state: 'idle', last: undefined, message: undefined })
    return true
  }

  function removeShared(): Promise<boolean> {
    removing ??= deleteShared().finally(() => {
      removing = undefined
    })
    return removing
  }

  return {
    /** After a sync round that succeeded. Never throws. */
    afterSync(sync: SyncInfo): void {
      try {
        const profile = deps.profile()
        if (!profile) return
        if (!deps.sharingOn()) {
          if (readShareRecord(profile).pendingDelete) void removeShared()
          return
        }
        if (sync.pending) return
        const last = readShareRecord(profile).last
        if (!force && last && last.revision === sync.revision && deps.now() - last.at < REPUSH_AFTER_MS) return
        force = false
        target = { ...sync, profile }
        attempt = 0
        if (useCoachShare.getState().state !== 'shared') setCoachShare({ state: 'waiting', message: undefined })
        schedule(PUSH_DEBOUNCE_MS)
      } catch {
        setCoachShare({ state: 'failed', message: 'The summary could not be shared.' })
      }
    },

    /**
     * The learner switched sharing on at `consentAt`: switch it on in the cloud
     * (enable_coach_sharing), then share after a sync, even if this revision was shared before. If
     * switching on fails, the device setting is switched off again (onSharingOff) and the learner is
     * told to try again: it is never retried later. Resolves to whether it reached the cloud.
     */
    turnOn(consentAt: string): Promise<boolean> {
      const profile = deps.profile()
      if (!profile) return Promise.resolve(false)
      writeShareRecord(profile, { ...readShareRecord(profile), pendingDelete: false })
      force = true
      setCoachShare({ state: 'waiting', message: undefined })
      const gen = generation
      const run = (async () => {
        // A deletion still running finishes first, so switching on comes after it.
        await removing?.catch(() => false)
        if (gen !== generation) return false
        const result = await enableNow(profile, consentAt)
        if (result.error) {
          if (gen === generation) {
            force = false
            try {
              deps.onSharingOff?.(profile)
            } catch {
              // The message still says it is off.
            }
            setCoachShare({
              state: 'idle',
              message:
                result.error.message === 'stale_consent'
                  ? FIXED_ERRORS.stale_consent
                  : 'Sharing could not be turned on, so it stays off. Try again while online.',
            })
          }
          return false
        }
        try {
          deps.requestSync?.()
        } catch {
          // The scheduled sync shares it later.
        }
        return true
      })().catch(() => false)
      enabling = run.finally(() => {
        if (enabling === run) enabling = undefined
      })
      return run
    },

    /**
     * The learner switched sharing off: stop everything and switch it off in the cloud, which also
     * deletes the stored summary. Works whatever happened to earlier pushes. Resolves to whether the
     * deletion reached the cloud.
     */
    async turnOff(): Promise<boolean> {
      generation++
      cancel()
      target = undefined
      attempt = 0
      force = false
      const profile = deps.profile()
      if (!profile) return false
      writeShareRecord(profile, { ...readShareRecord(profile), pendingDelete: true })
      // Requests already sent complete first, so none can land after the deletion (and the database
      // refuses any that does).
      await enabling?.catch(() => undefined)
      await inflight?.catch(() => undefined)
      return removeShared()
    },

    /** Tries an owed deletion again (the Coach page's "Try again"). */
    retryDelete(): Promise<boolean> {
      return removeShared()
    },
  }
}

export type CoachSharer = ReturnType<typeof createCoachSharer>

let cachedVersion: string | undefined

/** The published curriculum version (coach/version.json on this site), or `unknown`. */
export async function siteCurriculumVersion(): Promise<string> {
  if (cachedVersion) return cachedVersion
  try {
    const response = await fetch(new URL('coach/version.json', document.baseURI), {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
    const value = response.ok
      ? ((await response.json()) as { curriculumVersion?: unknown }).curriculumVersion
      : undefined
    if (typeof value === 'string' && /^[0-9a-f]{16}$/.test(value)) return (cachedVersion = value)
  } catch {
    // Development builds have no coach/ files.
  }
  return 'unknown'
}

/** Builds the shared context from what the app holds now, with the existing builder. */
export function buildSharedContext(request: BuildRequest): CoachContext {
  const s = useApp.getState()
  if (!s.meta) throw new Error('Content is not loaded yet')
  const specializations = s.content?.specializations ?? s.specializations
  const content = specializations ? { ...s.meta, specializations } : s.meta
  return buildCoachContext({
    snapshot: currentSnapshot(),
    content,
    now: request.now,
    appVersion: APP_VERSION,
    options: {
      preset: SHARE_PRESET,
      detail: 'compact',
      includeOptional: request.includeBackground ? ['background'] : [],
    },
    curriculumVersion: request.curriculumVersion,
    snapshotRevision: String(request.revision),
    ...(request.lastSyncedAt !== undefined ? { lastSyncedAt: request.lastSyncedAt } : {}),
  })
}

let app: CoachSharer | undefined

/** The app's sharer, wired to the store, the sync status and the signed-in Supabase client. */
export function coachSharer(): CoachSharer {
  app ??= createCoachSharer({
    client: authClient,
    profile: () => currentAdapter().profile,
    sharingOn: sharingActive,
    includeBackground: () => useApp.getState().settings.coach?.shareBackground === true,
    build: buildSharedContext,
    prepare: ensureSpecializations,
    curriculumVersion: siteCurriculumVersion,
    now: clockNow,
    requestSync: () => {
      void import('@/app/sync/scheduler').then((m) => m.syncNow()).catch(() => undefined)
    },
    sessionUser: async () => (await storedSession())?.user.id,
    currentSync: async () => {
      const { generation, sync } = await currentAdapter().adapter.readForSync()
      return sync.meta
        ? { pending: generation !== sync.meta.syncedGeneration, revision: sync.meta.revision }
        : undefined
    },
    onSharingOff: (profile) => {
      if (currentAdapter().profile !== profile) return
      const coach = useApp.getState().settings.coach
      if (!coach) return
      const { shareWithConnector: _on, consentAt: _at, ...rest } = coach
      updateSettings({ coach: Object.keys(rest).length ? rest : undefined })
    },
  })
  return app
}
