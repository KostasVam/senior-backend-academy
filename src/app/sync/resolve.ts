/**
 * Resolving a sync conflict (docs/SYNC_ARCHITECTURE.md, section 7). Until the learner chooses, the
 * device keeps its own version and the cloud holds the same, with the other version saved in the
 * conflict record (and in a 'before-conflict' cloud backup). A choice writes the chosen version as
 * an ordinary learner change, so the next sync uploads it.
 *
 * Before a choice that discards this device's version, the device stores a local backup.
 */
import type { PersistenceAdapter } from '@/domain/persistence/adapter'
import { DELETABLE_KINDS, tombstoneFor, type Conflict, type DeletableKind, type RecordKind } from '@/domain/sync/merge'
import type { SharedSettings } from '@/domain/sync/settings'
import type {
  Attempt,
  DesignWorkspace,
  ItemState,
  LearningEvent,
  ProjectWorkspace,
  SessionRecord,
  Story,
} from '@/domain/types'

export type Resolution = 'local' | 'cloud' | 'proposed' | 'both'

/** The choices that make sense for a conflict. "Both" exists only where two copies can coexist. */
export function choicesFor(c: Conflict): Resolution[] {
  const out: Resolution[] = ['local', 'cloud']
  if (c.proposed !== undefined && c.reason === 'both-changed' && c.kind !== 'attempt' && c.kind !== 'event')
    out.push('proposed')
  if (
    c.local !== undefined &&
    c.remote !== undefined &&
    (c.kind === 'story' || (c.kind === 'itemState' && hasNotes(c)))
  )
    out.push('both')
  return out
}

function hasNotes(c: Conflict): boolean {
  return typeof (c.local as ItemState).note === 'string' && typeof (c.remote as ItemState).note === 'string'
}

/** The record the choice keeps; undefined means the record is deleted. */
export function chosenRecord(c: Conflict, choice: Exclude<Resolution, 'both'>): unknown {
  if (choice === 'local') return c.local
  if (choice === 'cloud') return c.remote
  return c.proposed
}

async function write(
  adapter: PersistenceAdapter,
  kind: RecordKind,
  record: unknown,
  previous: unknown,
  at: number,
): Promise<void> {
  if (record === undefined) {
    if (previous === undefined || !DELETABLE_KINDS.includes(kind as DeletableKind)) return
    const stone = tombstoneFor(kind as DeletableKind, previous, at)
    const id = stone.id
    if (kind === 'session') await adapter.deleteSession(id, stone)
    else if (kind === 'design') await adapter.deleteDesign(id, stone)
    else if (kind === 'project') await adapter.deleteProject(id, stone)
    else if (kind === 'story') {
      const { stories } = await adapter.load()
      await adapter.putStories(
        stories.filter((s) => s.id !== id),
        [stone],
      )
    }
    return
  }
  switch (kind) {
    case 'attempt':
      return adapter.putAttempts([record as Attempt])
    case 'event':
      return adapter.putEvents([record as LearningEvent])
    case 'session':
      return adapter.putSession(record as SessionRecord)
    case 'itemState':
      return adapter.putItemState(record as ItemState)
    case 'design':
      return adapter.putDesign(record as DesignWorkspace)
    case 'project':
      return adapter.putProject(record as ProjectWorkspace)
    case 'story': {
      const story = record as Story
      const { stories } = await adapter.load()
      const exists = stories.some((s) => s.id === story.id)
      return adapter.putStories(exists ? stories.map((s) => (s.id === story.id ? story : s)) : [...stories, story])
    }
  }
}

/** Applies the learner's choice and closes the conflict. */
export async function resolveConflict(
  adapter: PersistenceAdapter,
  key: string,
  choice: Resolution,
  at: number = Date.now(),
): Promise<void> {
  const before = await adapter.readForSync()
  const c = before.sync.conflicts.find((x) => x.key === key)
  if (!c) return
  if (choice !== 'local') await adapter.backup(before.snapshot)

  if (c.kind === 'settings') {
    const shared = (choice === 'both' ? c.local : chosenRecord(c, choice)) as SharedSettings | undefined
    if (shared) await adapter.putSettings({ ...before.snapshot.settings, ...shared })
  } else if (choice === 'both') {
    if (c.kind === 'story') {
      const remote = c.remote as Story
      await write(adapter, 'story', c.local, undefined, at)
      await write(adapter, 'story', { ...remote, id: `${remote.id}-other-device-${at.toString(36)}` }, undefined, at)
    } else {
      const local = c.local as ItemState
      const remote = c.remote as ItemState
      await write(
        adapter,
        'itemState',
        { ...local, note: `${local.note ?? ''}\n\n— From another device —\n${remote.note ?? ''}`, updatedAt: at },
        undefined,
        at,
      )
    }
  } else if (!(choice === 'local' && c.local !== undefined)) {
    // A delete-versus-edit conflict keeps the edited copy on the device until the learner chooses.
    await write(adapter, c.kind, chosenRecord(c, choice), c.local ?? c.remote, at)
  }

  for (;;) {
    const read = await adapter.readForSync()
    const conflicts = read.sync.conflicts.filter((x) => x.key !== key)
    if (await adapter.commitSync(read.generation, { conflicts })) return
  }
}

/** A short description of a conflicting record, for the review page. */
export function describeConflict(c: Conflict): { title: string; detail: string } {
  const what: Record<Conflict['kind'], string> = {
    attempt: 'An answer',
    event: 'A learning event',
    session: 'A study session',
    itemState: 'A bookmark or note',
    design: 'A design workspace',
    project: 'A project workspace',
    story: 'A story',
    settings: 'Shared settings',
  }
  const why: Record<Conflict['reason'], string> = {
    integrity:
      'The same record has different content on the two sides. This should not happen; keep the version you trust.',
    'both-changed': c.fields.length ? `Both devices changed: ${c.fields.join(', ')}.` : 'Both devices changed it.',
    'deleted-and-edited':
      c.local === undefined
        ? 'This device deleted it; another device edited it.'
        : 'Another device deleted it; this device edited it.',
    'invalid-merge': 'The two versions could not be combined into a valid record.',
  }
  return { title: `${what[c.kind]} (${c.id})`, detail: why[c.reason] }
}
