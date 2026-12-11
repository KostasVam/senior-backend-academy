/**
 * Start-up entry for cloud sync. Loads the sync code (and the Supabase client) only when the
 * build is configured and either the open profile belongs to an account or the address carries an
 * OAuth result. A local-only learner downloads nothing and makes no request.
 */
import { activeProfile } from '../profile'
import { syncConfig } from './config'
import { setSyncStatus } from './status'

export function startCloud(): void {
  if (typeof window === 'undefined') return
  const available = !!syncConfig()
  setSyncStatus({ available })
  if (!available) return
  const params = new URLSearchParams(location.search)
  const callback = params.has('code') || params.has('error')
  if (!callback && activeProfile() === undefined) return
  void import('./session')
    .then((m) => m.startSession())
    .catch(() =>
      setSyncStatus({ state: 'offline', message: 'Sync could not start. Your progress is saved on this device.' }),
    )
}
