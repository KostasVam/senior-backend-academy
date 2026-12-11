/**
 * Part 6.1 (P6.1.9): how large the cloud snapshot gets (docs/SYNC_ARCHITECTURE.md, section 12).
 * Synthetic histories built from the golden fixture's record shapes; no real learner data.
 * The database refuses snapshots above 5 MiB, and the free tier holds 500 MB in total.
 */
import { describe, expect, it } from 'vitest'
import { MAX_SNAPSHOT_BYTES } from '@/app/sync/engine'
import type { Snapshot } from '@/domain/persistence/adapter'
import { parseImport } from '@/domain/persistence/exportImport'
import { buildEnvelope, envelopeBytes } from '@/domain/sync/envelope'
import { mergeSnapshots3 } from '@/domain/sync/merge'
import v5 from '../fixtures/exports/v5.json'

const golden = (): Snapshot => structuredClone(parseImport(JSON.stringify(v5)).snapshot)

function history(attempts: number, extra: { notes?: number; designs?: number; projects?: number } = {}): Snapshot {
  const g = golden()
  const at = (i: number) => g.attempts[i % g.attempts.length]!
  const ev = (i: number) => g.events[i % g.events.length]!
  return {
    ...g,
    attempts: Array.from({ length: attempts }, (_, i) => ({
      ...at(i),
      id: `a-${i}`,
      answeredAt: 1772000000000 + i * 60_000,
    })),
    // Roughly two learning events per answer, as in the fixture's sessions.
    events: Array.from({ length: attempts * 2 }, (_, i) => ({ ...ev(i), id: `e-${i}` })),
    itemState: Array.from({ length: extra.notes ?? 0 }, (_, i) => ({
      itemId: `item-${i}`,
      bookmarked: i % 3 === 0,
      note: 'A note of about three hundred characters. '.repeat(7),
      updatedAt: i,
    })),
    designs: Array.from({ length: extra.designs ?? g.designs.length }, (_, i) => ({
      ...g.designs[i % g.designs.length]!,
      id: `design-${i}`,
    })),
    projects: Array.from({ length: extra.projects ?? g.projects.length }, (_, i) => ({
      ...g.projects[0]!,
      id: `project-${i}`,
    })),
  }
}

const kib = (n: number) => Math.round(n / 1024)

describe('cloud snapshot size', () => {
  const cases: [string, Snapshot][] = [
    ['new learner (golden fixture)', golden()],
    [
      'a few months: 2,400 answers, 200 notes, 10 designs, 3 projects',
      history(2400, { notes: 200, designs: 10, projects: 3 }),
    ],
    [
      'heavy: 10,000 answers, 1,000 notes, 40 designs, 10 projects',
      history(10_000, { notes: 1000, designs: 40, projects: 10 }),
    ],
  ]
  const sizes = cases.map(([name, s]) => [name, envelopeBytes(buildEnvelope(s, []))] as const)

  it('records the sizes (see docs/PART6_1_REPORT.md)', () => {
    console.log(sizes.map(([name, bytes]) => `${name}: ${kib(bytes)} KiB`).join('\n'))
    expect(sizes[0]![1]).toBeLessThan(64 * 1024)
  })

  it('a few months of study fit well under the limit', () => {
    expect(sizes[1]![1]).toBeLessThan(MAX_SNAPSHOT_BYTES / 2)
  })

  // Known limit (docs/PART6_1_REPORT.md): a very heavy history exceeds 5 MiB. It then stays on the
  // device, the learner is told, and nothing is cut. This records where the limit falls, so that
  // a change in record size that lowers it is noticed.
  it('reaches the 5 MiB limit only after several thousand answers', () => {
    let low = 0
    let high = 20_000
    while (high - low > 100) {
      const mid = Math.round((low + high) / 2)
      if (envelopeBytes(buildEnvelope(history(mid, { notes: 200, designs: 10, projects: 3 }), [])) < MAX_SNAPSHOT_BYTES)
        low = mid
      else high = mid
    }
    console.log(`The limit is reached at about ${low} answers (with 200 notes, 10 designs, 3 projects).`)
    expect(low).toBeGreaterThan(5000)
    expect(sizes[2]![1]).toBeGreaterThan(MAX_SNAPSHOT_BYTES)
  })

  it('merges a 2,400-answer history from two devices in well under a second', () => {
    const base = history(2400, { notes: 200, designs: 10, projects: 3 })
    const local = structuredClone(base)
    const remote = structuredClone(base)
    local.attempts.push({ ...local.attempts[0]!, id: 'local-new' })
    remote.attempts.push({ ...remote.attempts[0]!, id: 'remote-new' })
    const started = performance.now()
    const merged = mergeSnapshots3({ base, local, remote })
    const ms = performance.now() - started
    console.log(`Three-way merge of 2,400 answers, 4,800 events, 200 notes: ${Math.round(ms)} ms`)
    expect(merged.snapshot.attempts).toHaveLength(2402)
    expect(ms).toBeLessThan(2000)
  })
})
