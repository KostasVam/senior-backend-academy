/** Export and import of learning progress as a JSON file. */
import { DATA_VERSION, type Snapshot } from './adapter'
import { MigrationError, migrateSnapshot } from './migrations'
import { ExportFileSchema } from './schema'

export const EXPORT_FORMAT = 'sba-progress'
const MAX_IMPORT_BYTES = 50 * 1024 * 1024

export interface ExportFile {
  format: typeof EXPORT_FORMAT
  dataVersion: number
  appVersion: string
  exportedAt: string
  data: Omit<Snapshot, 'dataVersion'>
}

export function buildExport(snapshot: Snapshot, appVersion: string, at: Date): ExportFile {
  const { dataVersion, ...data } = snapshot
  return { format: EXPORT_FORMAT, dataVersion, appVersion, exportedAt: at.toISOString(), data }
}

export interface ImportPreview {
  snapshot: Snapshot
  exportedAt: string
  appVersion: string
  fromDataVersion: number
  counts: { attempts: number; sessions: number; bookmarks: number; notes: number; designs: number; stories: number; events: number; projects: number }
  firstAttemptAt: number | undefined
  lastAttemptAt: number | undefined
}

export class ImportError extends Error {}

export function parseImport(text: string): ImportPreview {
  if (text.length > MAX_IMPORT_BYTES) throw new ImportError('The file is larger than 50 MB and was not read.')
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new ImportError('The file is not valid JSON.')
  }
  // A coach context (src/domain/coach) is a summary for an AI assistant, not a backup.
  if (typeof json === 'object' && json !== null && (json as { format?: unknown }).format === 'sba-coach-context')
    throw new ImportError('This is an AI Coach summary, not a progress file. It cannot be imported: choose a file made with Export progress.')
  // A study-plan proposal (Part 8.3, src/domain/studyPlan) is a recommendation, never progress.
  if (typeof json === 'object' && json !== null && (json as { format?: unknown }).format === 'sba-study-plan-proposal')
    throw new ImportError('This is a study-plan proposal from an AI coach, not a progress file. Open it on the Study plan page; nothing was imported.')
  const envelope = ExportFileSchema.safeParse(json)
  if (!envelope.success) throw new ImportError('This is not a Senior Backend Academy progress file.')
  let snapshot: Snapshot
  try {
    snapshot = migrateSnapshot({ ...(envelope.data.data as object), dataVersion: envelope.data.dataVersion })
  } catch (error) {
    throw new ImportError(error instanceof MigrationError ? error.message : 'The file could not be read.')
  }
  const times = snapshot.attempts.map((a) => a.answeredAt)
  return {
    snapshot,
    exportedAt: envelope.data.exportedAt,
    appVersion: envelope.data.appVersion,
    fromDataVersion: envelope.data.dataVersion,
    counts: {
      attempts: snapshot.attempts.length,
      sessions: snapshot.sessions.length,
      bookmarks: snapshot.itemState.filter((s) => s.bookmarked).length,
      notes: snapshot.itemState.filter((s) => s.note?.trim()).length,
      designs: snapshot.designs.length,
      stories: snapshot.stories.length,
      events: snapshot.events.length,
      projects: snapshot.projects.length,
    },
    firstAttemptAt: times.length ? Math.min(...times) : undefined,
    lastAttemptAt: times.length ? Math.max(...times) : undefined,
  }
}

/**
 * Merges imported data into the current data.
 * Attempts and learning events are immutable facts, so they are united by id. For records that can
 * be edited (sessions, bookmarks and notes, design workspaces, stories, project workspaces) the
 * most recently updated copy wins as a whole: a project workspace's test reports, decisions and
 * observations are not merged record by record. Current settings are kept.
 */
export function mergeSnapshots(current: Snapshot, incoming: Snapshot): Snapshot {
  const attempts = new Map(current.attempts.map((a) => [a.id, a]))
  for (const a of incoming.attempts) if (!attempts.has(a.id)) attempts.set(a.id, a)
  // Events are immutable facts too.
  const events = new Map(current.events.map((e) => [e.id, e]))
  for (const e of incoming.events) if (!events.has(e.id)) events.set(e.id, e)
  const latest = <T extends { updatedAt: number }>(a: readonly T[], b: readonly T[], key: (t: T) => string): T[] => {
    const map = new Map(a.map((t) => [key(t), t]))
    for (const t of b) {
      const existing = map.get(key(t))
      if (!existing || t.updatedAt > existing.updatedAt) map.set(key(t), t)
    }
    return [...map.values()]
  }
  return {
    dataVersion: DATA_VERSION,
    attempts: [...attempts.values()],
    sessions: latest(current.sessions, incoming.sessions, (s) => s.id),
    itemState: latest(current.itemState, incoming.itemState, (s) => s.itemId),
    designs: latest(current.designs, incoming.designs, (d) => d.id),
    stories: latest(current.stories, incoming.stories, (s) => s.id),
    events: [...events.values()],
    projects: latest(current.projects, incoming.projects, (p) => p.id),
    settings: current.settings,
  }
}
