/**
 * Part 9B.1: the storage and sync suite. For one synthetic snapshot (bench/synthetic/snapshots.ts)
 * it measures every representation the application keeps or sends, and the cost of one sync round
 * in the format the client writes, using the real engine against an in-memory adapter and remote.
 *
 *   npm run bench -- --suite storage --profile storage --distribution mixed --attempts 10000
 *
 * Network and IndexedDB are not part of a Node process: the request body is measured in bytes,
 * and the device write is measured as a structured clone of what is written (the work the browser
 * does before IndexedDB stores a value). Browser timings are in docs/PART9B1_REPORT.md.
 */
import { gzipSync, gunzipSync } from 'node:zlib'
import { loadRawContent } from '@/content/repository'
import { buildExport } from '@/domain/persistence/exportImport'
import { MemoryAdapter } from '@/domain/persistence/memory'
import { buildEnvelope, readEnvelope } from '@/domain/sync/envelope'
import { mergeSnapshots3 } from '@/domain/sync/merge'
import { jsonBytes, jsonbTextBytes } from '@/domain/sync/size'
import { syncOnce } from '@/app/sync/engine'
import type { Remote, PushRequest, PartsRemote } from '@/app/sync/remote'
import { partIds } from '@/domain/sync/envelope'
import type { PartBody } from '@/domain/sync/history'
import { STORAGE_MIXES, syntheticSnapshot, type StorageMix } from '../synthetic/snapshots'
import { measure, type Measurement } from '../measure'

const NOW = Date.UTC(2026, 11, 1, 12)

interface Row {
  name: string
  value: number
  unit: 'bytes' | 'ms' | 'MB' | 'count'
  note?: string
}

/** A remote that keeps one row (and, with `withParts`, a part store) in memory and counts what crosses the wire. */
class CountingRemote implements Remote {
  row: { revision: number; epoch: number; payload: unknown; text: string } | null = null
  sent = 0
  received = 0
  pushes = 0
  store = new Map<string, string>()
  parts?: PartsRemote
  constructor(withParts = false) {
    if (!withParts) return
    this.parts = {
      supported: async () => true,
      put: async (id: string, body: PartBody) => {
        const text = JSON.stringify(body)
        this.sent += text.length
        this.store.set(id, text)
      },
      get: async (ids: readonly string[]) =>
        ids.flatMap((id) => {
          const text = this.store.get(id)
          if (text === undefined) return []
          this.received += text.length
          return [{ id, body: JSON.parse(text) as unknown }]
        }),
      held: async (ids: readonly string[]) => new Set(ids.filter((id) => this.store.has(id))),
    }
  }
  async pull() {
    if (!this.row) return null
    this.received += this.row.text.length
    return { revision: this.row.revision, epoch: this.row.epoch, dataVersion: 6, payload: JSON.parse(this.row.text) }
  }
  async push(req: PushRequest) {
    const text = JSON.stringify(req.envelope)
    this.sent += text.length
    this.pushes++
    const revision = (this.row?.revision ?? 0) + 1
    this.row = { revision, epoch: 1, payload: req.envelope, text }
    return { revision, epoch: 1 }
  }
}

export async function run(args: { profile: string; distribution: string; attempts?: number; quick?: boolean }) {
  const mix = args.distribution as StorageMix
  if (!STORAGE_MIXES.includes(mix)) throw new Error(`unknown storage mix ${mix}; one of ${STORAGE_MIXES.join(', ')}`)
  const n = args.attempts ?? 10_000
  const raw = await loadRawContent()
  const heavy = { runs: args.quick ? 3 : 7, warmup: 1, budgetMs: 60_000, minRuns: 3 }
  const rows: Row[] = []
  const measurements: Measurement[] = []
  const t0 = performance.now()
  const { snapshot, counts } = syntheticSnapshot(raw, mix, n, NOW)
  rows.push({ name: 'generate', value: performance.now() - t0, unit: 'ms' })

  // Representations.
  const exportText = JSON.stringify(buildExport(snapshot, 'bench', new Date(NOW)), null, 1)
  rows.push({ name: 'export file (as downloaded, indented)', value: Buffer.byteLength(exportText), unit: 'bytes' })
  const envelope = buildEnvelope(snapshot, [])
  const envText = JSON.stringify(envelope)
  rows.push({ name: 'cloud envelope, request body (JSON)', value: Buffer.byteLength(envText), unit: 'bytes' })
  rows.push({ name: 'cloud envelope, database check (jsonb text)', value: jsonbTextBytes(envelope), unit: 'bytes' })
  const gz = gzipSync(envText)
  rows.push({ name: 'cloud envelope, gzip level 6', value: gz.length, unit: 'bytes' })
  for (const key of ['attempts', 'sessions', 'events', 'itemState', 'designs'] as const)
    rows.push({ name: `share: ${key} (JSON)`, value: jsonBytes(snapshot[key]), unit: 'bytes' })

  // CPU costs that scale with the history.
  measurements.push(measure('JSON.stringify(envelope)', () => JSON.stringify(envelope).length, heavy))
  measurements.push(measure('JSON.parse(envelope text)', () => (JSON.parse(envText) as { data: unknown }).data, heavy))
  measurements.push(measure('jsonbTextBytes(envelope)', () => jsonbTextBytes(envelope), heavy))
  measurements.push(measure('readEnvelope (migrate + validate)', () => readEnvelope(JSON.parse(envText)).ok, heavy))
  measurements.push(measure('structuredClone(envelope) (device write, proxy)', () => structuredClone(envelope).data.attempts.length, heavy))
  measurements.push(measure('gzip level 6', () => gzipSync(envText).length, { ...heavy, runs: 3 }))
  measurements.push(measure('gunzip', () => gunzipSync(gz).length, { ...heavy, runs: 3 }))
  measurements.push(
    measure('mergeSnapshots3 (no change on either side)', () => mergeSnapshots3({ base: snapshot, local: snapshot, remote: snapshot, localTombstones: [], remoteTombstones: [] }).snapshot.attempts.length, { ...heavy, runs: 3 }),
  )

  // One sync round in each cloud format, as the scheduler runs it after an answer.
  for (const format of [1, 2] as const) {
    const label = format === 1 ? 'format 1 (whole snapshot)' : 'format 2 (head + parts)'
    const adapter = new MemoryAdapter()
    await adapter.replaceAll(snapshot)
    const remote = new CountingRemote(format === 2)
    const first = performance.now()
    const outcome1 = await syncOnce(adapter, remote, { userId: 'u', consent: true, now: () => NOW })
    rows.push({ name: `${label}: first sync (upload of the whole history)`, value: performance.now() - first, unit: 'ms', note: outcome1.kind })
    rows.push({ name: `${label}: first sync, bytes sent`, value: remote.sent, unit: 'bytes' })
    if (remote.row) {
      rows.push({ name: `${label}: cloud head, database check (jsonb text)`, value: jsonbTextBytes(remote.row.payload), unit: 'bytes' })
      rows.push({ name: `${label}: parts`, value: partIds(remote.row.payload).length, unit: 'count' })
      let partBytes = 0
      for (const text of remote.store.values()) partBytes += jsonbTextBytes(JSON.parse(text))
      rows.push({ name: `${label}: parts, database bytes (jsonb text)`, value: partBytes, unit: 'bytes' })
    }
    const one = { ...snapshot.attempts.at(-1)!, id: 'bench-new-attempt', answeredAt: NOW }
    await adapter.putAttempts([one])
    remote.sent = 0
    remote.received = 0
    const second = performance.now()
    const outcome2 = await syncOnce(adapter, remote, { userId: 'u', now: () => NOW })
    rows.push({ name: `${label}: sync after one new answer`, value: performance.now() - second, unit: 'ms', note: outcome2.kind === 'invalid-remote' ? outcome2.message : outcome2.kind })
    rows.push({ name: `${label}: sync after one new answer, bytes sent`, value: remote.sent, unit: 'bytes' })
    rows.push({ name: `${label}: sync after one new answer, bytes received`, value: remote.received, unit: 'bytes' })
    if (remote.row) {
      // A second device with nothing: downloads the head and every part, checks each, merges.
      const device = new MemoryAdapter()
      await device.replaceAll({ ...snapshot, attempts: [], events: [], sessions: [], itemState: [], designs: [], projects: [], stories: [] })
      remote.sent = 0
      remote.received = 0
      const third = performance.now()
      const outcome3 = await syncOnce(device, remote, { userId: 'u', consent: true, now: () => NOW })
      const got = (await device.load()).attempts.length
      rows.push({ name: `${label}: new device, first sync (download of the whole history)`, value: performance.now() - third, unit: 'ms', note: `${outcome3.kind}; ${got} attempts` })
      rows.push({ name: `${label}: new device, bytes received`, value: remote.received, unit: 'bytes' })
      const want = (counts.attempts ?? 0) + 1
      if (got !== want) throw new Error(`format ${format}: the new device has ${got} attempts, expected ${want}`)
    }
  }

  const heapMb = Math.round(process.memoryUsage().heapUsed / 2 ** 20)
  rows.push({ name: 'heap used at the end', value: heapMb, unit: 'MB' })
  return {
    profile: args.profile,
    distribution: mix,
    curriculum: { questions: raw.questions.length, exercises: raw.exercises.length },
    attempts: counts.attempts,
    events: counts.events,
    counts,
    validation: { checked: 0, failed: 0 },
    heapMb,
    rows,
    measurements,
  }
}
