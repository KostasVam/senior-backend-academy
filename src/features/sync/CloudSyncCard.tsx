/**
 * Settings > Cloud sync (docs/SYNC_ARCHITECTURE.md, section 9). Imports no Supabase code: every
 * action loads the signed-in modules on demand, so a local-only learner downloads nothing.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { BackupInfo } from '@/app/sync/remote'
import { STATE_LABEL, useSyncStatus, type SyncStatus } from '@/app/sync/status'
import { formatDateTime } from '@/ui/labels'
import { Badge, Button, Callout, Card, CardHeader, Checkbox, Collapsible, Input } from '@/ui/primitives'
import { SyncPrivacy } from './SyncPrivacy'
import { CLOUD_HEAD_LIMIT_BYTES, NEAR_LIMIT_SHARE } from '@/domain/sync/size'
import type { CloudUsage } from '@/domain/sync/state'

const session = () => import('@/app/sync/session')
const actions = () => import('@/app/sync/actions')

type Message = { tone: 'ok' | 'bad' | 'info'; text: string }

function useAction(setMessage: (m: Message | null) => void) {
  const [busy, setBusy] = useState(false)
  const run = async (step: () => Promise<unknown>, done?: string) => {
    setBusy(true)
    setMessage(null)
    try {
      await step()
      if (done) setMessage({ tone: 'ok', text: done })
    } catch (error) {
      setMessage({
        tone: 'bad',
        text: `${error instanceof Error ? error.message : String(error)} Your progress on this device is unchanged and saved.`,
      })
    } finally {
      setBusy(false)
    }
  }
  return { busy, run }
}

function stateTone(state: SyncStatus['state']): 'ok' | 'warn' | 'bad' | 'neutral' {
  if (state === 'up-to-date') return 'ok'
  if (state === 'failed' || state === 'auth-required' || state === 'conflict' || state === 'reconcile-required')
    return 'bad'
  if (state === 'offline' || state === 'cloud-unavailable' || state === 'pending') return 'warn'
  return 'neutral'
}

function Confirm({
  word,
  label,
  children,
  onConfirm,
  disabled,
}: {
  word: string
  label: string
  children: ReactNode
  onConfirm: () => void
  disabled: boolean
}) {
  const [typed, setTyped] = useState('')
  return (
    <div className="border-t border-line pt-3">
      {children}
      <div className="mt-2 flex flex-wrap gap-2">
        <Input
          className="max-w-48"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          aria-label={`Type ${word} to confirm`}
          placeholder={word}
        />
        <Button
          variant="danger"
          disabled={disabled || typed !== word}
          onClick={() => {
            setTyped('')
            onConfirm()
          }}
        >
          {label}
        </Button>
      </div>
    </div>
  )
}

function FirstSignIn({
  status,
  run,
  busy,
}: {
  status: SyncStatus
  run: ReturnType<typeof useAction>['run']
  busy: boolean
}) {
  const [summary, setSummary] = useState<{
    attempts: number
    events: number
    workspaces: number
    empty: boolean
  } | null>(null)
  useEffect(() => {
    void import('@/app/sync/account').then((m) => m.anonymousSummary()).then(setSummary)
  }, [])
  const choose = (choice: 'link' | 'separate' | 'cancel') =>
    run(
      () => session().then((m) => m.chooseFirstSignIn(choice)),
      choice === 'cancel'
        ? 'Sign-in cancelled. Nothing changed.'
        : 'Account profile opened. Turn on sync below when you are ready.',
    )
  return (
    <Callout
      tone="info"
      title={`Signed in as ${status.firstSignIn?.label ?? 'your account'}: choose what to use on this device`}
    >
      <p>
        This browser holds local progress
        {summary
          ? `: ${summary.attempts} answers, ${summary.events} learning events, ${summary.workspaces} design and project workspaces`
          : ''}
        . Nothing has been uploaded.
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <li>
          <strong>Use this progress with the account</strong> copies it into the account’s profile on this device. It is
          uploaded only after you turn sync on.
        </li>
        <li>
          <strong>Keep it separate</strong> opens an empty account profile. The local progress stays as it is, and you
          return to it when you sign out.
        </li>
        <li>
          <strong>Cancel</strong> signs out again. Nothing changes.
        </li>
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="primary" disabled={busy} onClick={() => void choose('link')}>
          Use this progress with the account
        </Button>
        <Button disabled={busy} onClick={() => void choose('separate')}>
          Keep it separate
        </Button>
        <Button disabled={busy} onClick={() => void choose('cancel')}>
          Cancel
        </Button>
      </div>
    </Callout>
  )
}

function Backups({ run, busy }: { run: ReturnType<typeof useAction>['run']; busy: boolean }) {
  const [list, setList] = useState<BackupInfo[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const load = () =>
    actions()
      .then((m) => m.listBackups())
      .then(setList, (e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  const download = async (b: BackupInfo) => {
    const [{ readBackup }, { buildExport }] = await Promise.all([
      actions(),
      import('@/domain/persistence/exportImport'),
    ])
    const content = await readBackup(b.id)
    const file = buildExport(content.snapshot, 'cloud-backup', new Date(b.createdAt))
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `senior-backend-academy-cloud-backup-${b.createdAt.slice(0, 10)}-r${b.revision}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <Collapsible title="Cloud backups">
      <div className="space-y-2 p-1 text-[13px]">
        <p className="text-muted">
          The cloud keeps up to 7 earlier versions for up to 30 days: one a day while you study, and one before every
          restore, reset or conflict. They are kept on the same service as your progress, so they protect against
          mistakes, not against losing the account. Export a file for a copy of your own.
        </p>
        {!list && !error && (
          <Button size="sm" onClick={() => void load()}>
            Show backups
          </Button>
        )}
        {error && <p className="text-bad">The backups could not be listed: {error}</p>}
        {list && list.length === 0 && <p>No backups yet.</p>}
        {list && list.length > 0 && (
          <p>
            Restoring makes the backup the current cloud version. The current version is backed up first, and answers
            recorded since the backup are kept.
          </p>
        )}
        {list && list.length > 0 && (
          <ul className="divide-y divide-line">
            {list.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-2 py-2">
                <span className="min-w-56 flex-1">
                  {formatDateTime(Date.parse(b.createdAt))} · revision {b.revision} · {b.reason} ·{' '}
                  {b.counts.attempts ?? 0} answers · {Math.max(1, Math.round(b.sizeBytes / 1024))} KiB
                </span>
                <Button size="sm" icon="download" onClick={() => void download(b)}>
                  Download
                </Button>
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () => actions().then((m) => m.mergeBackup(b.id)),
                      'The backup was merged into this device’s progress.',
                    )
                  }
                >
                  Merge into this device
                </Button>
                {confirming === b.id ? (
                  <>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={busy}
                      onClick={() => {
                        setConfirming(null)
                        void run(
                          () => actions().then((m) => m.restoreBackup(b.id)),
                          'Backup restored. Other devices receive it when they next sync.',
                        )
                      }}
                    >
                      Confirm restore
                    </Button>
                    <Button size="sm" onClick={() => setConfirming(null)}>
                      Cancel
                    </Button>
                  </>
                ) : (
                  <Button size="sm" variant="danger" disabled={busy} onClick={() => setConfirming(b.id)}>
                    Restore…
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Collapsible>
  )
}

function DangerZone({ run, busy }: { run: ReturnType<typeof useAction>['run']; busy: boolean }) {
  const [keepBackup, setKeepBackup] = useState(true)
  const [clearLocal, setClearLocal] = useState(false)
  const [removeLocal, setRemoveLocal] = useState(false)
  return (
    <Collapsible title="Reset or delete cloud data">
      <div className="space-y-3 p-1 text-[13px]">
        <Confirm
          word="RESET"
          label="Reset cloud progress"
          disabled={busy}
          onConfirm={() =>
            void run(
              () => actions().then((m) => m.resetCloud({ keepBackup, clearLocal })),
              'Cloud progress was reset. Sync is off until you turn it on again.',
            )
          }
        >
          <h3 className="font-semibold">Reset cloud progress</h3>
          <p className="mt-1 text-muted">
            Empties the cloud copy. Other devices stop syncing and ask what to do, instead of uploading the old history
            again. Export first if you might want it back.
          </p>
          <div className="mt-2 space-y-1">
            <Checkbox checked={keepBackup} onChange={setKeepBackup}>
              Keep a final cloud backup (otherwise every cloud backup is deleted)
            </Checkbox>
            <Checkbox checked={clearLocal} onChange={setClearLocal}>
              Also empty this device’s progress (a local backup is kept; settings stay)
            </Checkbox>
          </div>
        </Confirm>
        <Confirm
          word="DELETE"
          label="Delete cloud data"
          disabled={busy}
          onConfirm={() =>
            void run(
              () => actions().then((m) => m.deleteCloudData()),
              'Cloud progress and backups were deleted. This device keeps its progress.',
            )
          }
        >
          <h3 className="font-semibold">Delete cloud data</h3>
          <p className="mt-1 text-muted">
            Deletes your cloud progress and every cloud backup. The account remains, and this device keeps its progress.
          </p>
        </Confirm>
        <Confirm
          word="DELETE ACCOUNT"
          label="Delete account"
          disabled={busy}
          onConfirm={() =>
            void run(
              () => actions().then((m) => m.deleteAccount(removeLocal)),
              'The account and its cloud data were deleted.',
            )
          }
        >
          <h3 className="font-semibold">Delete the account</h3>
          <p className="mt-1 text-muted">
            Deletes the account with its cloud progress and backups. Your GitHub account is not affected; you can also
            revoke the Academy’s access in GitHub’s settings (Applications).
          </p>
          <div className="mt-2">
            <Checkbox checked={removeLocal} onChange={setRemoveLocal}>
              Also remove this account’s progress from this device
            </Checkbox>
          </div>
        </Confirm>
      </div>
    </Collapsible>
  )
}

const mib = (bytes: number) => `${(bytes / 2 ** 20).toFixed(bytes < 2 ** 20 ? 2 : 1)} MiB`

/** What this browser reports it stores for this site (every profile; on a shared origin, other pages too), when it says. */
function useDeviceStorage(): { usage: number; quota: number; persisted: boolean | undefined } | undefined {
  const [value, setValue] = useState<{ usage: number; quota: number; persisted: boolean | undefined }>()
  useEffect(() => {
    const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined
    if (!storage?.estimate) return
    let live = true
    void Promise.all([storage.estimate(), storage.persisted?.().catch(() => undefined)])
      .then(([estimate, persisted]) => {
        if (live && estimate.usage !== undefined && estimate.quota !== undefined)
          setValue({ usage: estimate.usage, quota: estimate.quota, persisted })
      })
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [])
  return value
}

/**
 * Part 9B.1: where the progress is kept and how close the cloud copy is to its limit. The cloud
 * limit applies to the part kept in one piece (the head); sealed history parts are not limited by it.
 */
export function StorageUsage({ usage }: { usage: CloudUsage | undefined }) {
  const device = useDeviceStorage()
  const share = usage ? usage.headBytes / CLOUD_HEAD_LIMIT_BYTES : 0
  return (
    <div className="space-y-2" data-testid="storage-usage">
      <h3 className="font-semibold">Storage</h3>
      <dl className="grid gap-1 text-sm sm:grid-cols-[max-content_1fr] sm:gap-x-4">
        <dt className="text-muted">This device</dt>
        <dd>
          {device
            ? `${mib(device.usage)} used by this site in this browser, of ${mib(device.quota)} it allows${device.persisted === false ? '. The browser may clear it when space runs low: export a file to keep a copy.' : '.'}`
            : 'Your complete progress is kept in this browser.'}
        </dd>
        <dt className="text-muted">Cloud copy</dt>
        <dd>
          {usage
            ? `${mib(usage.headBytes)} of ${mib(CLOUD_HEAD_LIMIT_BYTES)} in the part kept in one piece (${Math.round(share * 100)}%)${
                usage.parts ? `; older history in ${usage.parts} sealed ${usage.parts === 1 ? 'part' : 'parts'} (${mib(usage.partBytes)}), which the limit does not apply to` : ''
              }.`
            : 'Not synced yet from this device.'}
        </dd>
      </dl>
      {usage && share >= NEAR_LIMIT_SHARE && (
        <Callout tone="warn" title="The cloud copy is close to its limit">
          {usage.format >= 2
            ? 'Most of it is data that is not sealed into parts (study plan, notes, design work, recent answers). Export a file to keep a copy; nothing is removed to make room.'
            : 'The cloud service of this version keeps the whole history in one piece. Export a file to keep a copy; nothing is removed to make room.'}
        </Callout>
      )}
    </div>
  )
}

export function CloudSyncCard() {
  const status = useSyncStatus()
  const [message, setMessage] = useState<Message | null>(null)
  const { busy, run } = useAction(setMessage)
  const [removeOnSignOut, setRemoveOnSignOut] = useState(false)

  if (!status.available) {
    return (
      <Card>
        <CardHeader title="Cloud sync" description="Not available on this site." />
        <div className="p-4 text-[13px] text-muted">
          This copy of the Academy has no cloud service configured, so progress stays in this browser. To move it to
          another browser or device, export it above and import it there.
        </div>
      </Card>
    )
  }

  const signedIn = status.account !== undefined
  return (
    <Card>
      <CardHeader
        title="Cloud sync"
        description={
          signedIn
            ? `Signed in as ${status.account?.label}. This device shows the account’s own profile.`
            : 'Optional. Without it, progress stays in this browser.'
        }
      />
      <div className="space-y-4 p-4 text-[13px]">
        <div aria-live="polite">{message && <Callout tone={message.tone}>{message.text}</Callout>}</div>
        {status.message && <Callout tone={status.state === 'conflict' ? 'warn' : 'info'}>{status.message}</Callout>}

        {status.firstSignIn && <FirstSignIn status={status} run={run} busy={busy} />}

        {!signedIn && !status.firstSignIn && (
          <>
            <SyncPrivacy />
            <Button
              variant="primary"
              icon="cloud"
              disabled={busy}
              onClick={() => void run(() => session().then((m) => m.signIn()))}
            >
              Sign in with GitHub
            </Button>
          </>
        )}

        {signedIn && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={stateTone(status.state)}>{STATE_LABEL[status.state]}</Badge>
              {status.lastSyncAt && <span className="text-muted">Last synced {formatDateTime(status.lastSyncAt)}</span>}
              {status.revision !== undefined && <span className="text-muted">· cloud revision {status.revision}</span>}
              {status.conflicts > 0 && (
                <Link className="text-accent underline" to="/sync/conflicts">
                  Review {status.conflicts} {status.conflicts === 1 ? 'conflict' : 'conflicts'}
                </Link>
              )}
            </div>

            {status.state === 'auth-required' && (
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => void run(() => session().then((m) => m.signIn()))}
              >
                Sign in again
              </Button>
            )}

            {!status.enabled && status.state !== 'auth-required' && status.state !== 'reconcile-required' && (
              <Callout tone="info" title="Turn on sync for this profile?">
                <p>
                  This profile’s progress is uploaded to the cloud and kept in step with your other signed-in devices.
                  You can turn it off or delete the cloud copy at any time.
                </p>
                <Button
                  className="mt-3"
                  variant="primary"
                  disabled={busy}
                  onClick={() => void run(() => session().then((m) => m.enableSync()), 'Sync is on.')}
                >
                  Upload and turn on sync
                </Button>
              </Callout>
            )}

            {status.state === 'reconcile-required' && !status.firstSignIn && (
              <Callout tone="warn" title="The cloud copy was reset or deleted from another device">
                <p>
                  Automatic sync has stopped, so this device does not restore what was removed. You can upload this
                  device’s progress as the new cloud history, or keep it only here. Exporting a file first keeps a copy
                  either way.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    variant="primary"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () => session().then((m) => m.enableSync()),
                        'This device’s progress is now the cloud history.',
                      )
                    }
                  >
                    Upload this device’s progress
                  </Button>
                  <Button
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () => session().then((m) => m.disableSync()),
                        'Sync is off on this device. Its progress is kept.',
                      )
                    }
                  >
                    Keep it only here
                  </Button>
                </div>
              </Callout>
            )}

            {status.enabled && (
              <div className="flex flex-wrap gap-2">
                <Button
                  icon="refresh"
                  disabled={busy || status.state === 'syncing'}
                  onClick={() => void run(() => import('@/app/sync/scheduler').then((m) => m.syncNow()))}
                >
                  Sync now
                </Button>
                <Button
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () => session().then((m) => m.disableSync()),
                      'Sync is off. This device and the cloud both keep their copies.',
                    )
                  }
                >
                  Turn off sync
                </Button>
              </div>
            )}

            {status.enabled && <StorageUsage usage={status.usage} />}
            {status.enabled && <Backups run={run} busy={busy} />}
            <DangerZone run={run} busy={busy} />

            <div className="border-t border-line pt-3">
              <h3 className="font-semibold">Sign out on this device</h3>
              <p className="mt-1 text-muted">
                This device returns to its local profile. Other devices stay signed in, and the cloud copy is kept.
              </p>
              <div className="mt-2 space-y-2">
                <Checkbox checked={removeOnSignOut} onChange={setRemoveOnSignOut}>
                  Also remove this account’s progress from this device
                </Checkbox>
                <Button
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () => session().then((m) => m.signOut(removeOnSignOut)),
                      'Signed out. This device shows its local profile again.',
                    )
                  }
                >
                  Sign out
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </Card>
  )
}
