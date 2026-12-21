/**
 * Part 9B.1: fetching the sealed history parts a format 2 envelope names (src/domain/sync/history.ts).
 * Parts already on the device are read from it; the others are downloaded, a few per request, and
 * each is checked against its id before it is stored or used. Used by the sync engine and by backup
 * recovery. No React and no Supabase import.
 */
import type { PersistenceAdapter } from '@/domain/persistence/adapter'
import { verifyPart, type PartBody } from '@/domain/sync/history'
import { diagnose } from '@/domain/diagnostics'
import { PARTS_PER_REQUEST, RemoteError, type Remote } from './remote'

/**
 * The bodies of the named parts. Throws a `RemoteError`: `network` (or another transport code) when
 * the cloud did not answer, `invalid_payload` when a part is missing in the cloud, malformed, from a
 * newer version or does not match its id. Nothing is stored for a part that fails.
 */
export async function fetchParts(adapter: PersistenceAdapter, remote: Remote, ids: readonly string[]): Promise<Map<string, PartBody>> {
  const parts = await adapter.getParts(ids)
  const missing = [...new Set(ids)].filter((id) => !parts.has(id))
  if (!missing.length) return parts
  if (!remote.parts) throw new RemoteError('invalid_payload', 'The cloud copy needs history parts this version cannot read.')
  for (let i = 0; i < missing.length; i += PARTS_PER_REQUEST) {
    const batch = missing.slice(i, i + PARTS_PER_REQUEST)
    const rows = await remote.parts.get(batch)
    const verified: { id: string; body: PartBody }[] = []
    for (const id of batch) {
      const row = rows.find((r) => r.id === id)
      if (!row) throw new RemoteError('invalid_payload', `History part ${id.slice(0, 12)} is missing in the cloud.`)
      const check = await verifyPart(id, row.body)
      if (!check.ok) {
        diagnose('sync-part-invalid', { reason: check.reason })
        throw new RemoteError('invalid_payload', `History ${check.reason}.`)
      }
      verified.push({ id, body: check.body })
      parts.set(id, check.body)
    }
    await cacheParts(adapter, verified)
  }
  return parts
}

/**
 * Keeps parts on the device so that each is downloaded once. Best effort: when the device cannot
 * store them (its storage is full), sync goes on with the parts in memory and downloads them again
 * next time; the learner's own data is not affected.
 */
export async function cacheParts(adapter: PersistenceAdapter, parts: readonly { id: string; body: PartBody }[]): Promise<void> {
  if (!parts.length) return
  try {
    await adapter.putParts(parts)
  } catch (error) {
    diagnose('sync-part-cache-failed', { error: error instanceof Error ? error.name : 'unknown', parts: parts.length })
  }
}
