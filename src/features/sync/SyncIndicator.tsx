/**
 * The sync state in the shell, for a signed-in profile only. Text and an icon, never colour alone;
 * announced politely. A local save is reported separately (the storage banner).
 */
import { Link } from 'react-router'
import { STATE_LABEL, useSyncStatus } from '@/app/sync/status'
import { cn } from '@/ui/cn'
import { Icon } from '@/ui/Icon'

export function SyncIndicator() {
  const available = useSyncStatus((s) => s.available)
  const account = useSyncStatus((s) => s.account)
  const firstSignIn = useSyncStatus((s) => s.firstSignIn)
  const state = useSyncStatus((s) => s.state)
  const conflicts = useSyncStatus((s) => s.conflicts)
  if (!available || (!account && !firstSignIn)) return null
  const attention =
    state === 'conflict' || state === 'reconcile-required' || state === 'auth-required' || state === 'failed'
  const to = state === 'conflict' && conflicts > 0 ? '/sync/conflicts' : '/settings'
  return (
    <Link
      to={to}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded px-2 text-[13px] hover:bg-surface-2',
        attention ? 'font-medium text-bad' : 'text-muted hover:text-fg',
      )}
      title="Cloud sync status. Open the details."
    >
      <Icon name="cloud" />
      <span role="status" aria-live="polite">
        {firstSignIn && !account ? 'Choose a profile' : STATE_LABEL[state]}
      </span>
    </Link>
  )
}
