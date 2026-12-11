/**
 * #/sync/conflicts: changes made on different devices that could not be combined automatically.
 * Both versions are kept until the learner chooses; "Decide later" leaves the conflict open.
 */
import { useEffect, useState } from 'react'
import { currentAdapter } from '@/app/store'
import { choicesFor, chosenRecord, describeConflict, type Resolution } from '@/app/sync/resolve'
import { useSyncStatus } from '@/app/sync/status'
import type { Conflict } from '@/domain/sync/merge'
import { Button, ButtonLink, Callout, Card, EmptyState, PageHeader } from '@/ui/primitives'

function valueAt(record: unknown, path: string): unknown {
  let value: unknown = record
  for (const part of path.split('.').filter(Boolean)) {
    if (value === null || typeof value !== 'object') return undefined
    value = (value as Record<string, unknown>)[part]
  }
  return value
}

function show(value: unknown): string {
  if (value === undefined) return '(deleted)'
  if (typeof value === 'string') return value || '(empty)'
  return JSON.stringify(value, null, 1)
}

function label(c: Conflict, choice: Resolution): string {
  if (choice === 'both') return c.kind === 'story' ? 'Keep both stories' : 'Keep both notes'
  if (choice === 'proposed') return 'Use the combined version'
  const deleted = chosenRecord(c, choice) === undefined
  if (choice === 'local') return deleted ? 'Delete it (this device’s choice)' : 'Keep this device’s version'
  return deleted ? 'Delete it (the other device’s choice)' : 'Keep the other device’s version'
}

function Side({ title, record, fields }: { title: string; record: unknown; fields: string[] }) {
  return (
    <div className="min-w-0 flex-1 rounded border border-line p-2">
      <h3 className="text-[12px] font-semibold text-muted uppercase">{title}</h3>
      {record === undefined ? (
        <p className="mt-1">(deleted)</p>
      ) : fields.length ? (
        <dl className="mt-1 space-y-1">
          {fields.map((f) => (
            <div key={f}>
              <dt className="font-mono text-[12px] text-muted">{f || 'value'}</dt>
              <dd className="font-mono text-[12px] break-words whitespace-pre-wrap">{show(valueAt(record, f))}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <pre className="mt-1 max-h-48 overflow-auto font-mono text-[12px] whitespace-pre-wrap">{show(record)}</pre>
      )}
    </div>
  )
}

export function ConflictsPage() {
  const account = useSyncStatus((s) => s.account)
  const [conflicts, setConflicts] = useState<Conflict[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Re-read after each resolution, and whenever a sync changes the number of open conflicts.
  const [version, setVersion] = useState(0)
  const open = useSyncStatus((s) => s.conflicts)
  useEffect(() => {
    let live = true
    void currentAdapter()
      .adapter.readForSync()
      .then(({ sync }) => {
        if (live) setConflicts(sync.conflicts)
      })
    return () => {
      live = false
    }
  }, [version, open])

  const choose = async (key: string, choice: Resolution) => {
    setBusy(true)
    setError(null)
    try {
      const { resolve } = await import('@/app/sync/actions')
      await resolve(key, choice)
      setVersion((v) => v + 1)
    } catch (e) {
      setError(`${e instanceof Error ? e.message : String(e)} Nothing was lost: both versions are still kept.`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title="Sync conflicts"
        description="Changes made on different devices that could not be combined automatically. Until you choose, this device keeps its own version and the other one is saved here."
      />
      {!account && (
        <Callout tone="info">Sign in from Settings to sync. Conflicts appear only for a signed-in profile.</Callout>
      )}
      <div aria-live="polite">{error && <Callout tone="bad">{error}</Callout>}</div>
      {conflicts && conflicts.length === 0 && (
        <EmptyState title="No conflicts" action={<ButtonLink to="/settings">Back to Settings</ButtonLink>}>
          Everything was combined automatically.
        </EmptyState>
      )}
      {conflicts?.map((c) => {
        const { title, detail } = describeConflict(c)
        return (
          <Card key={c.key}>
            <div className="space-y-3 p-4 text-[13px]">
              <div>
                <h2 className="text-sm font-semibold">{title}</h2>
                <p className="text-muted">{detail}</p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Side title="This device" record={c.local} fields={c.fields} />
                <Side title="Other device" record={c.remote} fields={c.fields} />
              </div>
              <div className="flex flex-wrap gap-2">
                {choicesFor(c).map((choice) => (
                  <Button
                    key={choice}
                    size="sm"
                    variant={choice === 'local' ? 'primary' : 'secondary'}
                    disabled={busy}
                    onClick={() => void choose(c.key, choice)}
                  >
                    {label(c, choice)}
                  </Button>
                ))}
                <ButtonLink size="sm" variant="ghost" to="/">
                  Decide later
                </ButtonLink>
              </div>
            </div>
          </Card>
        )
      })}
    </div>
  )
}
