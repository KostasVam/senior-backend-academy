/**
 * Progress-data migrations.
 *
 * One pipeline serves both cases where old data meets a newer application:
 * opening the app after an upgrade, and importing an export file made by an
 * older version. A migration is a pure function from the snapshot shape of
 * version N to the shape of version N + 1.
 *
 * To change the persisted shape:
 *   1. bump DATA_VERSION in adapter.ts;
 *   2. add `MIGRATIONS[previousVersion]`;
 *   3. add an export made with the previous version to tests/fixtures/exports/.
 * Fixtures are never deleted, so every historical format stays loadable.
 */
import { DATA_VERSION, type Snapshot } from './adapter'
import { SnapshotSchema } from './schema'

export type Migration = (snapshot: Record<string, unknown>) => Record<string, unknown>

/** Keyed by the version the migration upgrades FROM. */
export const MIGRATIONS: Record<number, Migration> = {
  // 1 -> 2: learning events. Nothing existing changes; older data simply has no events.
  1: (snapshot) => ({ ...snapshot, events: Array.isArray(snapshot.events) ? snapshot.events : [] }),
  // 2 -> 3: two learning-event types for visualizers (experiments and formative predictions).
  // Nothing existing changes; the version marks data that older builds cannot read.
  2: (snapshot) => snapshot,
  // 3 -> 4: optional System Design Studio fields on design workspaces (requirements register,
  // capacity calculations, annotations, workflows, decision records, failure analysis).
  // Existing workspaces are unchanged and read as Studio workspaces with nothing recorded.
  3: (snapshot) => snapshot,
  // 4 -> 5: engineering project workspaces (a new store, empty), project learning events, and
  // an optional confidence on design workspaces. Existing records are unchanged: attempts keep
  // the confidence they were saved with, and none is inferred.
  4: (snapshot) => ({ ...snapshot, projects: Array.isArray(snapshot.projects) ? snapshot.projects : [] }),
  // 5 -> 6: an optional adopted study plan in the shared settings (Part 8.3). Nothing existing
  // changes; the version marks data that older builds cannot read, so that they stop syncing
  // instead of silently dropping the plan on every device.
  5: (snapshot) => snapshot,
}

export class MigrationError extends Error {}

export function migrateSnapshot(
  raw: unknown,
  migrations: Record<number, Migration> = MIGRATIONS,
  targetVersion: number = DATA_VERSION,
): Snapshot {
  if (!raw || typeof raw !== 'object') throw new MigrationError('The data is not an object.')
  let current = raw as Record<string, unknown>
  let version = typeof current.dataVersion === 'number' ? current.dataVersion : NaN
  if (!Number.isInteger(version) || version < 1) throw new MigrationError('The data has no valid version number.')
  if (version > targetVersion) {
    throw new MigrationError(
      `The data was written by a newer version of the application (data version ${version}; this version understands up to ${targetVersion}). Update the application first.`,
    )
  }
  while (version < targetVersion) {
    const step = migrations[version]
    if (!step) throw new MigrationError(`No migration is defined from data version ${version}.`)
    current = { ...step(current), dataVersion: version + 1 }
    version++
  }
  const parsed = SnapshotSchema.safeParse(current)
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    throw new MigrationError(`The data does not match the expected shape: ${first?.path.join('.') ?? ''} ${first?.message ?? ''}`.trim())
  }
  return parsed.data as Snapshot
}
