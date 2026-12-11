/**
 * Part 6.1 (P6.1.8): resolving a sync conflict writes the chosen version as an ordinary change,
 * closes the conflict, and keeps a local backup before discarding this device's version.
 */
import { describe, expect, it } from 'vitest'
import { choicesFor, resolveConflict } from '@/app/sync/resolve'
import type { Snapshot } from '@/domain/persistence/adapter'
import { parseImport } from '@/domain/persistence/exportImport'
import { MemoryAdapter } from '@/domain/persistence/memory'
import { mergeSnapshots3, type Conflict } from '@/domain/sync/merge'
import v5 from '../fixtures/exports/v5.json'

const golden = (): Snapshot => structuredClone(parseImport(JSON.stringify(v5)).snapshot)

/** A device whose note and a design were changed differently on another device. */
async function conflicted(): Promise<{ device: MemoryAdapter; conflicts: Conflict[] }> {
  const base = golden()
  const local = golden()
  const remote = golden()
  local.itemState[0] = { ...local.itemState[0]!, note: 'here', updatedAt: 2 }
  remote.itemState[0] = { ...remote.itemState[0]!, note: 'there', updatedAt: 3 }
  const design = base.designs[0]!
  local.designs = local.designs.filter((d) => d.id !== design.id)
  remote.designs[0] = {
    ...design,
    updatedAt: design.updatedAt + 1,
    sectionAnswers: { ...design.sectionAnswers, functional: 'edited elsewhere' },
  }
  const merged = mergeSnapshots3({ base, local, remote })
  const device = new MemoryAdapter(merged.snapshot)
  const { generation } = await device.readForSync()
  await device.commitSync(generation, { conflicts: merged.conflicts })
  return { device, conflicts: merged.conflicts }
}

describe('conflict resolution', () => {
  it('offers "both" only where two copies can coexist', async () => {
    const { conflicts } = await conflicted()
    const note = conflicts.find((c) => c.kind === 'itemState')!
    const design = conflicts.find((c) => c.kind === 'design')!
    expect(choicesFor(note)).toContain('both')
    expect(choicesFor(design)).not.toContain('both')
  })

  it('keeps the other device’s note, after a local backup', async () => {
    const { device, conflicts } = await conflicted()
    const note = conflicts.find((c) => c.kind === 'itemState')!
    const before = device.generation
    await resolveConflict(device, note.key, 'cloud')
    const { snapshot, sync, generation } = await device.readForSync()
    expect(snapshot.itemState.find((s) => s.itemId === note.id)!.note).toBe('there')
    expect(sync.conflicts.map((c) => c.key)).not.toContain(note.key)
    expect(generation).toBeGreaterThan(before)
    expect(device.backups).toHaveLength(1)
  })

  it('keeps both notes in one', async () => {
    const { device, conflicts } = await conflicted()
    const note = conflicts.find((c) => c.kind === 'itemState')!
    await resolveConflict(device, note.key, 'both')
    const kept = (await device.load()).itemState.find((s) => s.itemId === note.id)!.note!
    expect(kept).toContain('here')
    expect(kept).toContain('there')
  })

  it('a delete-versus-edit choice of "this device" deletes the edited copy, with a tombstone', async () => {
    const { device, conflicts } = await conflicted()
    const design = conflicts.find((c) => c.kind === 'design')!
    expect(design.reason).toBe('deleted-and-edited')
    expect((await device.load()).designs.map((d) => d.id)).toContain(design.id)
    await resolveConflict(device, design.key, 'local')
    const { snapshot, sync } = await device.readForSync()
    expect(snapshot.designs.map((d) => d.id)).not.toContain(design.id)
    expect(sync.tombstones.some((t) => t.kind === 'design' && t.id === design.id)).toBe(true)
  })

  it('keeping this device’s version changes nothing but the conflict list', async () => {
    const { device, conflicts } = await conflicted()
    const note = conflicts.find((c) => c.kind === 'itemState')!
    const before = await device.load()
    await resolveConflict(device, note.key, 'local')
    expect(await device.load()).toEqual(before)
    expect(device.backups).toHaveLength(0)
  })
})
