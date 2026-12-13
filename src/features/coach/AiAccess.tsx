/**
 * "AI access and privacy" (Part 8.1 closure): the AI clients the learner authorized on this site's
 * consent page, and revoking one. Two separate controls, kept apart on purpose:
 *
 * - Sharing (the card above) decides whether a summary is stored for a connector to read. Turning it
 *   off deletes the summary at once, so even a still-valid access token finds nothing.
 * - Authorization (this card) decides whether a client may keep getting access tokens. Revoking it
 *   refuses refresh; an access token already issued stays valid until it expires (up to an hour).
 *
 * Revoking asks for confirmation, offers to stop sharing first (ticked by default, and offered even
 * when this device is not sharing: another device may be), reports
 * each step's own outcome, and never turns sharing back on. The list is fetched only when asked for,
 * with the learner's own first-party session (src/app/coach/grants.ts); no id is ever typed in.
 */
import { useState } from 'react'
import { useSyncStatus } from '@/app/sync/status'
import type { AuthorizedClient, ListResult, RevokeResult } from '@/app/coach/grants'
import { formatDateTime } from '@/ui/labels'
import { Button, Card, CardHeader, Checkbox } from '@/ui/primitives'
import { stopSharing as stopSharingForAccount } from './sharing'

const grantsModule = () => import('@/app/coach/grants')

export interface AiAccessDeps {
  list: () => Promise<ListResult>
  revoke: (clientId: string) => Promise<RevokeResult>
  /** Turns sharing off for the account; resolves to whether the summary was deleted. */
  stopSharing: () => Promise<boolean>
}

const DEFAULT_DEPS: AiAccessDeps = {
  list: () => grantsModule().then((m) => m.listAuthorizedClients()),
  revoke: (id) => grantsModule().then((m) => m.revokeAuthorizedClient(id)),
  stopSharing: stopSharingForAccount,
}

async function failureText(reason: string): Promise<string> {
  const { GRANT_FAILURE_TEXT } = await grantsModule()
  return GRANT_FAILURE_TEXT[reason as keyof typeof GRANT_FAILURE_TEXT] ?? GRANT_FAILURE_TEXT.failed
}

type Outcome = { revoked: boolean; revokeMessage?: string; sharing: 'stopped' | 'not-deleted' | 'unchanged' }

export function AiAccess({ deps = DEFAULT_DEPS }: { deps?: AiAccessDeps } = {}) {
  const sync = useSyncStatus()
  const [clients, setClients] = useState<AuthorizedClient[] | undefined>()
  const [loading, setLoading] = useState(false)
  const [listError, setListError] = useState<string | undefined>()
  const [confirming, setConfirming] = useState<AuthorizedClient | undefined>()
  const [stopFirst, setStopFirst] = useState(true)
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<{ client: AuthorizedClient; result: Outcome } | undefined>()

  const signedIn = sync.available && !!sync.account

  const load = async () => {
    setLoading(true)
    setListError(undefined)
    const r = await deps.list()
    setLoading(false)
    if (r.ok) setClients(r.clients)
    else {
      setClients(undefined)
      setListError(await failureText(r.reason))
    }
  }

  const startRevoke = (client: AuthorizedClient) => {
    setOutcome(undefined)
    setStopFirst(true)
    setConfirming(client)
  }

  const revoke = async (client: AuthorizedClient) => {
    setBusy(true)
    let sharing: Outcome['sharing'] = 'unchanged'
    // Sharing first, so that the summary is gone before the authorization: a token that is still
    // valid for up to an hour then finds nothing to read.
    if (stopFirst) sharing = (await deps.stopSharing()) ? 'stopped' : 'not-deleted'
    const r = await deps.revoke(client.clientId)
    const result: Outcome = r.ok
      ? { revoked: true, sharing }
      : { revoked: false, revokeMessage: await failureText(r.reason), sharing }
    setOutcome({ client, result })
    setConfirming(undefined)
    setBusy(false)
    if (r.ok) await load()
  }

  return (
    <Card>
      <CardHeader
        title="AI access and privacy"
        description="The AI clients you authorized on this site’s consent page, and revoking them."
      />
      <div className="space-y-4 p-4 text-sm">
        <section aria-labelledby="access-two" className="space-y-1">
          <h3 id="access-two" className="text-sm font-semibold">
            Sharing and authorization are separate
          </h3>
          <ul className="list-disc space-y-0.5 pl-5 text-[13px]">
            <li>
              <strong>Stop sharing</strong> (the switch above) deletes the stored summary at once. A client you
              authorized then finds nothing to read, but stays authorized.
            </li>
            <li>
              <strong>Revoke authorization</strong> (here) stops a client from renewing its access. An access token it
              already holds stays valid until it expires, for up to an hour; turn sharing off first so that it finds
              nothing in that time.
            </li>
            <li>Revoking here does not remove the connector from your AI client: remove it there as well.</li>
          </ul>
        </section>

        {!signedIn ? (
          <p className="text-[13px] text-muted">
            {sync.available
              ? 'Sign in to see the AI clients you authorized.'
              : 'This site has no cloud sign-in, so no AI client can be authorized here.'}
          </p>
        ) : (
          <div className="space-y-3 border-t border-line pt-4">
            <Button onClick={() => void load()} disabled={loading || busy}>
              {clients ? 'Refresh the list' : 'Show authorized AI clients'}
            </Button>
            {loading && (
              <p className="text-[13px] text-muted" role="status">
                Loading…
              </p>
            )}
            {listError && (
              <p className="text-[13px] text-bad" role="alert">
                {listError}
              </p>
            )}
            {clients && !loading && clients.length === 0 && (
              <p className="text-[13px] text-muted" data-testid="ai-access-empty">
                No AI client is authorized for your account.
              </p>
            )}
            {clients && clients.length > 0 && (
              <ul className="space-y-2" aria-label="Authorized AI clients">
                {clients.map((c) => (
                  <li
                    key={c.clientId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-line p-2"
                  >
                    <span>
                      <span className="font-medium">{c.name}</span>
                      {c.grantedAt && (
                        <span className="text-[13px] text-muted">
                          {' '}
                          · authorized {formatDateTime(Date.parse(c.grantedAt))}
                        </span>
                      )}
                    </span>
                    <Button variant="danger" onClick={() => startRevoke(c)} disabled={busy}>
                      Revoke…
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            {confirming && (
              <div
                role="dialog"
                aria-label={`Revoke ${confirming.name}`}
                className="space-y-2 rounded border border-line p-3"
              >
                <p>
                  Revoke <strong>{confirming.name}</strong>? It can no longer renew its access to your summary. An
                  access token it already holds stays valid for up to an hour. To use it again, you connect it again and
                  agree on the consent page.
                </p>
                <Checkbox checked={stopFirst} onChange={setStopFirst} disabled={busy}>
                  Stop sharing first (recommended): switches sharing off for your account, on every device, and deletes
                  the stored summary now, so nothing is readable in that hour. Sharing stays off until you turn it on
                  again.
                </Checkbox>
                <div className="flex gap-2">
                  <Button variant="danger" onClick={() => void revoke(confirming)} disabled={busy}>
                    {busy ? 'Revoking…' : 'Revoke access'}
                  </Button>
                  <Button onClick={() => setConfirming(undefined)} disabled={busy}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}

            {outcome && (
              <div role="status" data-testid="ai-access-outcome" className="space-y-1 text-[13px]">
                {outcome.result.sharing === 'stopped' && <p>Sharing is off and the stored summary was deleted.</p>}
                {outcome.result.sharing === 'not-deleted' && (
                  <p className="text-bad">
                    Sharing is off on this device, but the stored summary could not be deleted yet. Use “Try deleting
                    again” in the card above.
                  </p>
                )}
                {outcome.result.revoked ? (
                  <p>
                    {outcome.client.name} can no longer renew its access. Its current access token may still work for up
                    to an hour{outcome.result.sharing === 'stopped' ? ', with nothing left to read' : ''}. Remove the
                    connector in your AI client too.
                  </p>
                ) : (
                  <p className="text-bad">
                    {outcome.client.name} was not revoked: {outcome.result.revokeMessage}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  )
}
