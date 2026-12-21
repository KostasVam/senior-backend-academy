/**
 * Part 8.1 (P8.1.2): sharing the coach context with the learner's AI connector, from the Academy
 * side, against a mocked Supabase client. The real builder runs on the real content; the payload it
 * pushes is then read by the MCP function's own private tool, so both ends agree on the contract.
 *
 * Pushes happen only while sharing is on and after a successful sync with nothing pending; turning
 * sharing off deletes the stored context whatever happened before; the size guard refuses a context
 * over 256 KiB; and no failure escapes into the sync path or retries without bound.
 */
import { readFileSync } from 'node:fs'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buildSharedContext,
  createCoachSharer,
  jsonbTextBytes,
  MAX_CONTEXT_BYTES,
  PUSH_DEBOUNCE_MS,
  REPUSH_AFTER_MS,
  RETRY_DELAYS_MS,
  SHARING_OFF_ELSEWHERE,
  type RpcClient,
  type SharerDeps,
} from '@/app/coach/share'
import { readShareRecord, useCoachShare, writeShareRecord } from '@/app/coach/shareStatus'
import { useApp } from '@/app/store'
import { useSyncStatus } from '@/app/sync/status'
import { COACH_SCHEMA_VERSION, VersionedCoachContextSchema, type CoachContext } from '@/domain/coach/schema'
import { getLearnerContext } from '../../supabase/functions/academy-mcp/private'
import type { Site } from '../../supabase/functions/academy-mcp/site'
import { bootApp, renderAt } from './harness'

const PROFILE = 'user-1'
const VERSION = '0123456789abcdef'
const T0 = Date.UTC(2026, 11, 12, 10, 0, 0)
const CONSENT = new Date(T0).toISOString()

type Call = { fn: string; args?: Record<string, unknown> }

/** A Supabase client double: records RPCs, answers from `respond`. */
function mockClient(respond: (call: Call) => Promise<{ error: { message?: string } | null; status?: number }>) {
  const calls: Call[] = []
  const client: RpcClient = {
    rpc: (fn, args) => {
      const call = { fn, ...(args ? { args } : {}) }
      calls.push(call)
      return respond(call)
    },
  }
  return { client, calls }
}
const okResponse = () => Promise.resolve({ error: null, status: 204 })

let sharing = true
let clock = T0

function sharer(client: RpcClient, overrides: Partial<SharerDeps> = {}) {
  return createCoachSharer({
    client: () => client,
    profile: () => PROFILE,
    sharingOn: () => sharing,
    includeBackground: () => false,
    build: buildSharedContext,
    curriculumVersion: async () => VERSION,
    now: () => clock,
    ...overrides,
  })
}

/** Runs the debounce timer and waits for the push it starts. */
async function flush(ms = PUSH_DEBOUNCE_MS) {
  await vi.advanceTimersByTimeAsync(ms)
}

beforeAll(async () => {
  await bootApp()
})

beforeEach(() => {
  vi.stubEnv('VITE_MCP_URL', 'https://connector.example/functions/v1/academy-mcp')
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  sharing = true
  clock = T0
  localStorage.clear()
  useCoachShare.setState({ state: 'idle' }, true)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('pushing the coach context', () => {
  it('pushes only while sharing is on, after a successful sync with nothing pending', async () => {
    const { client, calls } = mockClient(okResponse)
    const s = sharer(client)
    sharing = false
    s.afterSync({ revision: 4, pending: false })
    await flush()
    expect(calls).toEqual([])

    sharing = true
    s.afterSync({ revision: 4, pending: true })
    await flush()
    expect(calls).toEqual([])

    s.afterSync({ revision: 4, pending: false, lastSyncedAt: T0 - 1000 })
    expect(calls).toEqual([]) // debounced
    await flush()
    expect(calls.map((c) => c.fn)).toEqual(['push_coach_context'])
    const args = calls[0]!.args!
    expect(args).toMatchObject({
      p_snapshot_revision: 4,
      p_curriculum_version: VERSION,
      p_schema_version: 2,
      p_generated_at: new Date(T0).toISOString(),
    })
    expect(Object.keys(args).sort()).toEqual([
      'p_curriculum_version',
      'p_generated_at',
      'p_payload',
      'p_schema_version',
      'p_snapshot_revision',
    ])
    const payload = args.p_payload as CoachContext
    expect(payload).toMatchObject({
      format: 'sba-coach-context',
      metadata: { preset: 'weekly', detail: 'compact', snapshotRevision: '4', curriculumVersion: VERSION },
    })
    // Data-minimized defaults: no learner-authored text unless opted in.
    expect(payload.untrusted).toBeUndefined()
    expect(useCoachShare.getState()).toMatchObject({ state: 'shared', last: { revision: 4, at: T0 } })
    expect(readShareRecord(PROFILE).last).toMatchObject({ revision: 4 })
  })

  it('the pushed context is what the MCP function reads: its private tool accepts it', async () => {
    const { client, calls } = mockClient(okResponse)
    const s = sharer(client)
    s.afterSync({ revision: 9, pending: false })
    await flush()
    const payload = calls[0]!.args!.p_payload
    const site: Site = {
      baseUrl: new URL('https://example.test/'),
      currentVersion: async () => VERSION,
      catalogue: async () => Promise.reject(new Error('unused')),
      resource: async () => Promise.reject(new Error('unused')),
      routeUrl: (route) => `https://example.test/#${route}`,
      cachedResourceBytes: () => 0,
    }
    const learner = {
      load: async () => ({
        projection: {
          snapshotRevision: 9,
          curriculumVersion: VERSION,
          schemaVersion: COACH_SCHEMA_VERSION,
          generatedAt: new Date(T0).toISOString(),
          updatedAt: new Date(T0).toISOString(),
          payload,
          payloadBytes: JSON.stringify(payload).length,
        },
        status: { revision: 9, updatedAt: new Date(T0).toISOString() },
      }),
    }
    const r = await getLearnerContext({ site, learner, now: T0 + 60_000 }, {})
    expect(r.isError).toBeUndefined()
    expect(r.structuredContent).toMatchObject({ status: 'ok', freshness: { snapshotRevision: 9, stale: false } })
  })

  it('includes the background only when the learner opted in, marked untrusted', async () => {
    useApp.setState((s) => ({ settings: { ...s.settings, coach: { background: 'BG-OPT-IN-MARKER' } } }))
    const { client, calls } = mockClient(okResponse)
    sharer(client).afterSync({ revision: 1, pending: false })
    await flush()
    expect(JSON.stringify(calls[0]!.args)).not.toContain('BG-OPT-IN-MARKER')
    const opted = mockClient(okResponse)
    // A new revision: the same one was shared a moment ago and would be skipped.
    sharer(opted.client, { includeBackground: () => true }).afterSync({ revision: 2, pending: false })
    await flush()
    expect((opted.calls[0]!.args!.p_payload as CoachContext).untrusted?.items).toEqual([
      { field: 'background', text: 'BG-OPT-IN-MARKER' },
    ])
    useApp.setState((s) => {
      const { coach: _coach, ...settings } = s.settings
      return { settings }
    })
  })

  it('coalesces syncs, and shares the same revision again only after a while', async () => {
    const { client, calls } = mockClient(okResponse)
    const s = sharer(client)
    s.afterSync({ revision: 2, pending: false })
    s.afterSync({ revision: 3, pending: false })
    await flush()
    expect(calls.map((c) => c.args?.p_snapshot_revision)).toEqual([3])
    s.afterSync({ revision: 3, pending: false })
    await flush()
    expect(calls).toHaveLength(1)
    clock += REPUSH_AFTER_MS + 1
    s.afterSync({ revision: 3, pending: false })
    await flush()
    expect(calls).toHaveLength(2)
    // Turning sharing on shares at once even for a revision shared moments ago.
    await s.turnOn(CONSENT)
    s.afterSync({ revision: 3, pending: false })
    await flush()
    expect(calls.slice(2).map((c) => c.fn)).toEqual(['enable_coach_sharing', 'push_coach_context'])
  })

  it('refuses a context over 256 KiB (the size guard) and pushes nothing', async () => {
    const { client, calls } = mockClient(okResponse)
    const big = (request: Parameters<SharerDeps['build']>[0]) => {
      const ctx = buildSharedContext(request)
      ctx.metadata.limitations = Array.from({ length: 2000 }, () => 'x'.repeat(200))
      return ctx
    }
    sharer(client, { build: big }).afterSync({ revision: 5, pending: false })
    await flush()
    expect(calls).toEqual([])
    expect(useCoachShare.getState().state).toBe('failed')
    expect(useCoachShare.getState().message).toMatch(/over the 256 KiB limit; nothing was shared/)
    // The guard measures what the database measures: jsonb text, with a space after ':' and ','.
    expect(jsonbTextBytes({ a: 1, b: [1, 2], c: { d: 'é' } })).toBe(
      new TextEncoder().encode('{"a": 1, "b": [1, 2], "c": {"d": "é"}}').length,
    )
    expect(MAX_CONTEXT_BYTES).toBe(262144)
  })
})

describe('data minimization', () => {
  // The contract's top-level keys (docs/COACH_CONTEXT_CONTRACT.md); `untrusted` only when opted in.
  const CONTRACT_KEYS = [
    'activity',
    'evidence',
    'format',
    'metadata',
    'preferences',
    'recommendations',
    'schemaVersion',
  ]
  // The fixture is untyped JSON; the store takes it as the app's records.
  const byKey = (list: Record<string, unknown>[], key: string): any =>
    Object.fromEntries(list.map((x) => [x[key] as string, x]))

  it('pushes none of the learner’s own text, e-mail or account id, and only the contract’s keys', async () => {
    const ACCOUNT = 'acct-MARK-ACCOUNT-ID'
    const EMAIL = 'mark-email@example.test'
    const data = structuredClone(
      (JSON.parse(readFileSync(`${process.cwd()}/tests/fixtures/exports/v5.json`, 'utf8')) as { data: any }).data,
    )
    data.itemState[0].note = 'MARK-NOTE'
    data.attempts[0].response = { interaction: 'open', text: 'MARK-ANSWER' }
    data.designs[0].sectionAnswers = { ...data.designs[0].sectionAnswers, problem: 'MARK-DESIGN' }
    data.projects[0].stages['core-structure'].note = 'MARK-PROJECT'
    data.projects[0].interview = { q1: 'MARK-PROJECT-INTERVIEW' }
    data.sessions[0].state = { leadership: { draft: 'MARK-LEADERSHIP' }, postmortem: 'MARK-POSTMORTEM' }
    const story = {
      id: 'st-1',
      title: 'MARK-STORY',
      themes: [],
      situation: 'MARK-STORY',
      task: 'MARK-STORY',
      action: 'MARK-STORY',
      result: 'MARK-STORY',
      reflection: 'MARK-STORY',
      rehearsals: [],
      createdAt: T0,
      updatedAt: T0,
    }
    const before = useApp.getState()
    const syncBefore = useSyncStatus.getState()
    useApp.setState({
      attempts: data.attempts,
      sessions: byKey(data.sessions, 'id'),
      itemState: byKey(data.itemState, 'itemId'),
      designs: byKey(data.designs, 'id'),
      projects: byKey(data.projects, 'projectId'),
      stories: [story] as never,
      events: data.events,
      settings: { ...before.settings, ...data.settings, coach: { background: 'MARK-BACKGROUND' } },
    })
    useSyncStatus.setState({ account: { id: ACCOUNT, label: EMAIL } })
    try {
      const { client, calls } = mockClient(okResponse)
      sharer(client, { profile: () => ACCOUNT }).afterSync({ revision: 3, pending: false })
      await flush()
      expect(calls.map((c) => c.fn)).toEqual(['push_coach_context'])
      const sent = JSON.stringify(calls)
      for (const marker of ['MARK-', EMAIL, ACCOUNT]) expect(sent).not.toContain(marker)
      const payload = calls[0]!.args!.p_payload as CoachContext
      expect(Object.keys(payload).sort()).toEqual(CONTRACT_KEYS)
      // It did describe this learner: the fixture's attempts are in the evidence.
      expect(sent).toContain('concurrency')
    } finally {
      useApp.setState({
        attempts: before.attempts,
        sessions: before.sessions,
        itemState: before.itemState,
        designs: before.designs,
        projects: before.projects,
        stories: before.stories,
        events: before.events,
        settings: before.settings,
      })
      useSyncStatus.setState(syncBefore, true)
    }
  })
})

describe('the account’s sharing state in the cloud', () => {
  it('turning on switches sharing on in the cloud, then asks for a sync', async () => {
    const requestSync = vi.fn()
    const { client, calls } = mockClient(okResponse)
    const s = sharer(client, { requestSync })
    expect(await s.turnOn(CONSENT)).toBe(true)
    expect(calls).toEqual([{ fn: 'enable_coach_sharing', args: { p_consent_at: CONSENT } }])
    expect(requestSync).toHaveBeenCalledTimes(1)
  })

  it('a failed switch-on reverts the toggle and is never replayed, so a later switch-off elsewhere holds', async () => {
    // 1. Device B tries to switch on while offline: it fails.
    const onSharingOff = vi.fn()
    const requestSync = vi.fn()
    const { client, calls } = mockClient(async (c) =>
      c.fn === 'enable_coach_sharing'
        ? { error: { message: 'network' }, status: 0 }
        : // 2. Meanwhile device A switched sharing on, then off: the cloud refuses pushes.
          { error: { message: 'sharing_off' }, status: 400 },
    )
    const s = sharer(client, { onSharingOff, requestSync })
    expect(await s.turnOn(CONSENT)).toBe(false)
    expect(onSharingOff).toHaveBeenCalledWith(PROFILE)
    expect(requestSync).not.toHaveBeenCalled()
    expect(useCoachShare.getState()).toMatchObject({
      state: 'idle',
      message: expect.stringMatching(/Try again while online/),
    })
    expect(localStorage.getItem(`sba-coach-share:${PROFILE}`) ?? '').not.toMatch(/enable/i)
    // 3. Even if B's setting still said "on" (a stale tab), its next push is refused with
    // sharing_off and no switch-on is replayed.
    s.afterSync({ revision: 8, pending: false })
    await flush()
    await flush(10 * 60_000)
    expect(calls.map((c) => c.fn)).toEqual(['enable_coach_sharing', 'push_coach_context'])
    expect(useCoachShare.getState().message).toBe(SHARING_OFF_ELSEWHERE)
  })

  it('a stale consent refused by the cloud reverts the toggle with its own message', async () => {
    const onSharingOff = vi.fn()
    const { client } = mockClient(async () => ({ error: { message: 'stale_consent' }, status: 400 }))
    expect(await sharer(client, { onSharingOff }).turnOn(CONSENT)).toBe(false)
    expect(onSharingOff).toHaveBeenCalledWith(PROFILE)
    expect(useCoachShare.getState().message).toMatch(/switched off on another device after you agreed here/)
  })

  it('a push refused with sharing_off (switched off on another device) stops sharing here, without retrying', async () => {
    const onSharingOff = vi.fn()
    const { client, calls } = mockClient(async (c) =>
      c.fn === 'push_coach_context' ? { error: { message: 'sharing_off' }, status: 400 } : { error: null },
    )
    writeShareRecord(PROFILE, { last: { revision: 2, at: T0, bytes: 10 } })
    const s = sharer(client, { onSharingOff })
    s.afterSync({ revision: 3, pending: false })
    await flush()
    await flush(10 * 60_000)
    expect(calls.map((c) => c.fn)).toEqual(['push_coach_context'])
    expect(onSharingOff).toHaveBeenCalledWith(PROFILE)
    expect(readShareRecord(PROFILE)).toEqual({})
    expect(useCoachShare.getState()).toMatchObject({ state: 'idle', message: SHARING_OFF_ELSEWHERE })
  })

  it('Part 9B: a server that knows only version 1 gets version 1, and keeps getting it', async () => {
    for (const refusal of ['invalid_payload', 'unsupported_schema_version']) {
      const { client, calls } = mockClient(async (call) =>
        (call.args?.p_schema_version as number) === 1 ? { error: null, status: 204 } : { error: { message: refusal }, status: 400 },
      )
      const s = sharer(client)
      s.afterSync({ revision: 5, pending: false })
      await flush()
      expect(calls.map((c) => c.args?.p_schema_version)).toEqual([2, 1])
      const v1 = calls[1]!.args!.p_payload as CoachContext
      expect(v1.schemaVersion).toBe(1)
      expect(VersionedCoachContextSchema.safeParse(v1).success).toBe(true)
      expect(JSON.stringify(v1)).not.toMatch(/"reviewClock"|"automaticCorrect"|"planMode"|"roleEmphasis"|"schedule"/)
      expect(useCoachShare.getState().state).toBe('shared')
      // The next push goes straight to version 1.
      clock += 60 * 60_000
      s.afterSync({ revision: 6, pending: false })
      await flush()
      expect(calls.map((c) => c.args?.p_schema_version)).toEqual([2, 1, 1])
    }
  })

  // Part 9B review: keep to version 1 only when version 1 was taken, and record what was sent.
  it('Part 9B: when version 1 is refused as malformed too, the next push tries version 2 again', async () => {
    const { client, calls } = mockClient(async () => ({ error: { message: 'invalid_payload' }, status: 400 }))
    const s = sharer(client)
    s.afterSync({ revision: 5, pending: false })
    await flush()
    expect(calls.map((c) => c.args?.p_schema_version)).toEqual([2, 1])
    expect(useCoachShare.getState().state).toBe('failed')
    clock += 60 * 60_000
    s.afterSync({ revision: 6, pending: false })
    await flush()
    expect(calls.map((c) => c.args?.p_schema_version)).toEqual([2, 1, 2, 1])
  })

  it('Part 9B: a network failure of the version 1 retry does not keep the page on version 1', async () => {
    let calls1 = 0
    const { client, calls } = mockClient(async (call) => {
      if ((call.args?.p_schema_version as number) !== 1) return { error: { message: 'unsupported_schema_version' }, status: 400 }
      calls1++
      return calls1 === 1 ? { error: { message: 'Failed to fetch' }, status: 0 } : { error: null, status: 204 }
    })
    const s = sharer(client)
    s.afterSync({ revision: 5, pending: false })
    await flush()
    expect(calls.map((c) => c.args?.p_schema_version)).toEqual([2, 1])
    clock += 60 * 60_000
    s.afterSync({ revision: 6, pending: false })
    await flush()
    // Version 2 is tried again; version 1 is taken this time, and then kept.
    expect(calls.map((c) => c.args?.p_schema_version).slice(0, 4)).toEqual([2, 1, 2, 1])
  })

  it('Part 9B: the size recorded after a fallback is the size of the version 1 summary sent', async () => {
    const { client, calls } = mockClient(async (call) =>
      (call.args?.p_schema_version as number) === 1 ? { error: null, status: 204 } : { error: { message: 'unsupported_schema_version' }, status: 400 },
    )
    // A history with a plan, so the version 2 summary carries fields version 1 does not.
    const withSchedule: SharerDeps['build'] = (options) => {
      const ctx = buildSharedContext(options)
      return {
        ...ctx,
        recommendations: {
          ...ctx.recommendations,
          today: { ...ctx.recommendations.today, schedule: { mode: 'mixed', reviewShare: 0.7, rule: 'share', reviewCapMinutes: 21 } },
        },
      } as CoachContext
    }
    sharer(client, { build: withSchedule }).afterSync({ revision: 5, pending: false })
    await flush()
    const sent = calls[1]!.args!.p_payload as CoachContext
    expect(readShareRecord(PROFILE).last?.bytes).toBe(jsonbTextBytes(sent))
    expect(jsonbTextBytes(sent)).toBeLessThan(jsonbTextBytes(calls[0]!.args!.p_payload as CoachContext))
  })

  it('Part 9B: a version 2 summary that the cloud refuses for another reason is not sent again as version 1', async () => {
    const { client, calls } = mockClient(async () => ({ error: { message: 'context_too_large' }, status: 400 }))
    sharer(client).afterSync({ revision: 5, pending: false })
    await flush()
    expect(calls).toHaveLength(1)
  })

  it('a refused older revision is reported and not retried', async () => {
    const { client, calls } = mockClient(async () => ({ error: { message: 'stale_context_revision' }, status: 400 }))
    sharer(client).afterSync({ revision: 3, pending: false })
    await flush()
    await flush(10 * 60_000)
    expect(calls).toHaveLength(1)
    expect(useCoachShare.getState().message).toMatch(/newer sync is already stored/)
  })
})

describe('binding to the profile, the session and the synced state', () => {
  it('pushes nothing when the signed-in user is not the profile’s account', async () => {
    const { client, calls } = mockClient(okResponse)
    sharer(client, { sessionUser: async () => 'someone-else' }).afterSync({ revision: 3, pending: false })
    await flush()
    expect(calls).toEqual([])
    expect(useCoachShare.getState().message).toMatch(/account changed/)
  })

  it('pushes nothing when the profile was switched before the push', async () => {
    let profile = PROFILE
    const { client, calls } = mockClient(okResponse)
    sharer(client, { profile: () => profile, sessionUser: async () => profile }).afterSync({
      revision: 3,
      pending: false,
    })
    profile = 'user-2'
    await flush()
    expect(calls).toEqual([])
  })

  it('deletes nothing as another user: the deletion stays owed', async () => {
    const { client, calls } = mockClient(okResponse)
    const s = sharer(client, { sessionUser: async () => 'someone-else' })
    sharing = false
    expect(await s.turnOff()).toBe(false)
    expect(calls).toEqual([])
    expect(readShareRecord(PROFILE).pendingDelete).toBe(true)
  })

  it('reads the sync state again before building: pending changes or a newer revision push nothing', async () => {
    const build = vi.fn(buildSharedContext)
    const { client, calls } = mockClient(okResponse)
    sharer(client, { build, currentSync: async () => ({ pending: true, revision: 3 }) }).afterSync({
      revision: 3,
      pending: false,
    })
    await flush()
    sharer(client, { build, currentSync: async () => ({ pending: false, revision: 4 }) }).afterSync({
      revision: 3,
      pending: false,
    })
    await flush()
    expect(build).not.toHaveBeenCalled()
    expect(calls).toEqual([])
    sharer(client, { build, currentSync: async () => ({ pending: false, revision: 3 }) }).afterSync({
      revision: 3,
      pending: false,
    })
    await flush()
    expect(calls.map((c) => c.args?.p_snapshot_revision)).toEqual([3])
  })
})

describe('turning sharing off', () => {
  it('deletes the stored context', async () => {
    const { client, calls } = mockClient(okResponse)
    const s = sharer(client)
    s.afterSync({ revision: 4, pending: false })
    await flush()
    sharing = false
    expect(await s.turnOff()).toBe(true)
    expect(calls.map((c) => c.fn)).toEqual(['push_coach_context', 'delete_coach_context'])
    expect(readShareRecord(PROFILE)).toEqual({})
    expect(useCoachShare.getState()).toMatchObject({ state: 'idle', last: undefined })
  })

  it('works when the push failed, and cancels a push that has not started', async () => {
    const { client, calls } = mockClient(async (c) =>
      c.fn === 'push_coach_context' ? { error: { message: 'invalid_payload' }, status: 400 } : { error: null },
    )
    const s = sharer(client)
    s.afterSync({ revision: 4, pending: false })
    await flush()
    expect(useCoachShare.getState().state).toBe('failed')
    s.afterSync({ revision: 5, pending: false }) // scheduled, not yet sent
    sharing = false
    expect(await s.turnOff()).toBe(true)
    await flush(120_000)
    // Version 2, then version 1 (Part 9B: invalid_payload may be a server that knows only version 1).
    expect(calls.map((c) => c.fn)).toEqual(['push_coach_context', 'push_coach_context', 'delete_coach_context'])
  })

  it('waits for a push already sent, so the deletion comes last', async () => {
    let release: () => void = () => undefined
    const { client, calls } = mockClient((c) =>
      c.fn === 'push_coach_context'
        ? new Promise((resolve) => {
            release = () => resolve({ error: null, status: 204 })
          })
        : okResponse(),
    )
    const s = sharer(client)
    s.afterSync({ revision: 6, pending: false })
    await flush()
    expect(calls.map((c) => c.fn)).toEqual(['push_coach_context'])
    sharing = false
    const off = s.turnOff()
    await vi.advanceTimersByTimeAsync(0)
    expect(calls.map((c) => c.fn)).toEqual(['push_coach_context'])
    release()
    expect(await off).toBe(true)
    expect(calls.map((c) => c.fn)).toEqual(['push_coach_context', 'delete_coach_context'])
    // The push that finished after sharing was switched off did not record a share.
    expect(readShareRecord(PROFILE)).toEqual({})
  })

  it('a failed deletion is owed: shown, kept, and retried after the next successful sync', async () => {
    let fail = true
    const { client, calls } = mockClient(async () =>
      fail ? { error: { message: 'network' }, status: 0 } : { error: null },
    )
    writeShareRecord(PROFILE, { last: { revision: 2, at: T0, bytes: 100 } })
    const s = sharer(client)
    sharing = false
    expect(await s.turnOff()).toBe(false)
    expect(useCoachShare.getState().state).toBe('remove-failed')
    expect(readShareRecord(PROFILE).pendingDelete).toBe(true)
    fail = false
    s.afterSync({ revision: 3, pending: false })
    await vi.waitFor(() => expect(readShareRecord(PROFILE)).toEqual({}))
    expect(calls.map((c) => c.fn)).toEqual(['delete_coach_context', 'delete_coach_context'])
    expect(useCoachShare.getState().state).toBe('idle')
  })
})

describe('failures never break sync', () => {
  it('a failing push neither throws nor retries without bound', async () => {
    const { client, calls } = mockClient(async () => ({ error: { message: 'upstream' }, status: 503 }))
    const s = sharer(client)
    expect(() => s.afterSync({ revision: 7, pending: false })).not.toThrow()
    await flush()
    await flush(RETRY_DELAYS_MS[0])
    await flush(RETRY_DELAYS_MS[1])
    await flush(10 * 60_000)
    expect(calls).toHaveLength(1 + RETRY_DELAYS_MS.length)
    expect(useCoachShare.getState().message).toMatch(/tried again after the next sync/)
  })

  it('a thrown network error, a failing builder and a failing version lookup are reported, not thrown', async () => {
    const throwing: RpcClient = {
      rpc: () => Promise.reject(new TypeError('fetch failed')),
    }
    sharer(throwing).afterSync({ revision: 1, pending: false })
    await flush()
    expect(useCoachShare.getState().state).toBe('failed')
    const { client, calls } = mockClient(okResponse)
    sharer(client, {
      build: () => {
        throw new Error('boom')
      },
    }).afterSync({ revision: 1, pending: false })
    await flush()
    expect(calls).toEqual([])
    expect(useCoachShare.getState().message).toMatch(/could not be prepared/)
    sharer(client, { curriculumVersion: () => Promise.reject(new Error('down')) }).afterSync({
      revision: 1,
      pending: false,
    })
    await flush()
    expect(calls).toEqual([])
    expect(useCoachShare.getState().state).toBe('failed')
  })
})

describe('the Coach page toggle', () => {
  const initial = useSyncStatus.getState()
  afterEach(() => useSyncStatus.setState(initial, true))

  it('is disabled, with the reason, when cloud sync is not configured; the page makes no request', async () => {
    vi.useRealTimers()
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    useSyncStatus.setState({ ...initial, available: false }, true)
    renderAt('/coach')
    const toggle = await screen.findByRole('checkbox', { name: 'Share with my AI connector' }, { timeout: 5000 })
    expect(toggle).toBeDisabled()
    expect(screen.getByText(/Cloud sync is not set up for this site/)).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Share my background text too' })).toBeDisabled()
    expect(screen.getByTestId('coach-share-status')).toHaveTextContent(
      /^Not sharing from this device\. A summary shared from another/,
    )
    expect(screen.getByText(/signing out does not delete the summary/)).toBeInTheDocument()
    expect(screen.getByText(/does not know whether one has read the summary/)).toBeInTheDocument()
    expect(screen.queryByText(/connected\b(?! or)/i)).not.toBeInTheDocument()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('cannot be turned on while the site has no connector endpoint, even with cloud sync on', async () => {
    vi.useRealTimers()
    vi.stubEnv('VITE_MCP_URL', '')
    useSyncStatus.setState(
      { ...initial, available: true, account: { id: PROFILE, label: 'l' }, enabled: true, state: 'up-to-date' },
      true,
    )
    renderAt('/coach')
    const toggle = await screen.findByRole('checkbox', { name: 'Share with my AI connector' }, { timeout: 5000 })
    expect(toggle).toBeDisabled()
    expect(screen.getByText(/The AI connector is not set up for this site yet/)).toBeInTheDocument()
  })

  it('is disabled until cloud sync is on, then records consent when switched on', async () => {
    vi.useRealTimers()
    const user = userEvent.setup()
    useSyncStatus.setState({ ...initial, available: true, account: { id: PROFILE, label: 'l' }, enabled: false }, true)
    const { unmount } = renderAt('/coach')
    expect(
      await screen.findByRole('checkbox', { name: 'Share with my AI connector' }, { timeout: 5000 }),
    ).toBeDisabled()
    expect(screen.getByText(/Turn on cloud sync in Settings first/)).toBeInTheDocument()
    unmount()
    useSyncStatus.setState({ enabled: true, state: 'up-to-date' })
    renderAt('/coach')
    const toggle = await screen.findByRole('checkbox', { name: 'Share with my AI connector' }, { timeout: 5000 })
    expect(toggle).toBeEnabled()
    expect(screen.getByText(/The AI provider processes what its client reads/)).toBeInTheDocument()
    expect(
      screen.getByText(/deletes the stored summary at once and switches\s+sharing off for your account/),
    ).toBeInTheDocument()
    await user.click(toggle)
    await waitFor(() => expect(useApp.getState().settings.coach?.shareWithConnector).toBe(true))
    expect(Date.parse(useApp.getState().settings.coach!.consentAt!)).not.toBeNaN()
    expect(screen.getByTestId('coach-share-status')).toHaveTextContent(/Not shared yet|Sharing|Not shared/)
  })
})
