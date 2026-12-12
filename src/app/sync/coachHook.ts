/**
 * After a sync round (Part 8.1, P8.1.2): lets coach sharing (src/app/coach/share.ts) store a new
 * context, or finish a deletion that is still owed. The sharing code is loaded only when it has
 * something to do, and nothing here can throw into the sync path or change its outcome.
 */
import { needsCoachWork } from '@/app/coach/shareStatus'
import type { SyncOutcome } from './engine'

export function afterSyncOutcome(
  outcome: SyncOutcome,
  info: { profile: string; pending: boolean; lastSyncAt?: number | undefined },
): void {
  if (outcome.kind !== 'up-to-date') return
  try {
    if (!needsCoachWork(info.profile)) return
  } catch {
    return
  }
  void import('@/app/coach/share')
    .then((m) =>
      m.coachSharer().afterSync({
        revision: outcome.revision,
        pending: info.pending,
        ...(info.lastSyncAt !== undefined ? { lastSyncedAt: info.lastSyncAt } : {}),
      }),
    )
    .catch(() => undefined)
}
