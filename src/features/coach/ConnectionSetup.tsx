/**
 * Part 8.1 (P8.1.3): the connection section of the Coach page. It reports only what this page
 * can know: whether cloud sync and sharing are on and whether the site has a connector endpoint.
 * It cannot see an AI client, so it never says that one is linked to the Academy. It never
 * requests the endpoint; it shows it for copying.
 */
import { useState } from 'react'
import { useApp } from '@/app/store'
import { useSyncStatus } from '@/app/sync/status'
import { Button, Callout, Card, CardHeader, Textarea } from '@/ui/primitives'
import { COACHING_PROTOCOL, claudeSteps, mcpEndpoint } from './connection'

/** A button that copies a text, with a fallback when the clipboard is blocked. */
function CopyText({ label, text, what }: { label: string; text: string; what: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setState('copied')
    } catch {
      setState('manual')
    }
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" onClick={() => void copy()}>
          {label}
        </Button>
        <span className="text-[13px] text-muted" role="status">
          {state === 'copied'
            ? `Copied ${what}.`
            : state === 'manual'
              ? 'Copying is blocked here; select the text below and copy it.'
              : ''}
        </span>
      </div>
      {state === 'manual' && (
        <Textarea
          className="font-mono text-xs"
          readOnly
          value={text}
          aria-label={what}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </div>
  )
}

function StatusRow({ name, value }: { name: string; value: string }) {
  return (
    <div className="flex flex-wrap gap-x-2">
      <dt className="font-medium">{name}:</dt> <dd>{value}</dd>
    </div>
  )
}

export function ConnectionSetup({ onShowExport }: { onShowExport: () => void }) {
  const sync = useSyncStatus()
  const coach = useApp((s) => s.settings.coach)
  const endpoint = mcpEndpoint()
  const client = coach?.preferredClient

  const syncStatus = !sync.available
    ? 'not configured for this site'
    : !sync.account
      ? 'configured; not signed in'
      : sync.enabled
        ? 'configured; signed in, sync on'
        : 'configured; signed in, sync off'
  const sharing = !sync.available
    ? 'not available (cloud sync is not configured for this site)'
    : coach?.shareWithConnector
      ? 'on (this device)'
      : 'off (this device)'
  const steps = claudeSteps(endpoint)
  const stepsText = steps.map((s, i) => `${i + 1}. ${s}`).join('\n')

  return (
    <Card>
      <CardHeader
        title="Connect an AI client"
        description="Set up an AI client to read your shared summary and the curriculum through the Academy connector."
      />
      <div className="space-y-5 p-4 text-sm">
        <section aria-labelledby="conn-status" className="space-y-2">
          <h3 id="conn-status" className="text-sm font-semibold">
            Status
          </h3>
          <dl className="space-y-1 text-[13px]" data-testid="connection-status">
            <StatusRow name="Cloud sync" value={syncStatus} />
            <StatusRow name="Connector sharing" value={sharing} />
            <StatusRow
              name="Connector endpoint"
              value={endpoint ? 'configured for this site' : 'not configured for this site'}
            />
          </dl>
          <p className="text-[13px] text-muted">
            Connection to an AI client is verified only by the owner; this page cannot see your AI client.
          </p>
        </section>

        <section aria-labelledby="conn-endpoint" className="space-y-2">
          <h3 id="conn-endpoint" className="text-sm font-semibold">
            Endpoint and setup
          </h3>
          {endpoint ? (
            <>
              <p className="text-[13px]">The connector endpoint of this site. It is a public address, not a secret.</p>
              <code className="block rounded-md border border-line bg-surface-2 px-3 py-2 font-mono text-xs break-all">
                {endpoint}
              </code>
              <CopyText label="Copy endpoint URL" text={endpoint} what="the endpoint URL" />
            </>
          ) : (
            <p className="text-[13px]">
              No connector endpoint is configured for this site, so an AI client cannot read your progress from it. The
              manual export works without one.
            </p>
          )}

          {client === 'chatgpt' || client === 'other' ? (
            <Callout tone="info" title={client === 'chatgpt' ? 'ChatGPT' : 'Other AI clients'}>
              Not tested; use the manual export.
            </Callout>
          ) : client === 'manual' ? (
            <p className="text-[13px] text-muted">
              You chose the manual export only. The steps for Claude stay here in case you change your mind.
            </p>
          ) : null}

          {client !== 'chatgpt' && client !== 'other' && (
            <div className="space-y-3 rounded-md border border-line p-3">
              <h4 className="text-[13px] font-semibold">Claude</h4>
              <p className="text-[13px] text-muted">
                Not yet verified end to end with Claude. Acceptance pending owner. Claude’s menus may differ from these
                words; the full guide is docs/CLAUDE_COACH_SETUP.md.
              </p>
              <ol className="list-decimal space-y-1 pl-5 text-[13px]">
                {steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                <CopyText label="Copy setup steps" text={stepsText} what="the setup steps" />
                <CopyText label="Copy Project instructions" text={COACHING_PROTOCOL} what="the Project instructions" />
              </div>
            </div>
          )}
        </section>

        <section aria-labelledby="conn-revoke" className="space-y-1">
          <h3 id="conn-revoke" className="text-sm font-semibold">
            Revoking access
          </h3>
          <ul className="list-disc space-y-0.5 pl-5 text-[13px]">
            <li>
              At the AI client: remove the connector (in Claude, Customize &gt; Connectors, the connector’s menu,
              Remove).
            </li>
            <li>In the Academy: turn “Share with my AI connector” off. That deletes the shared summary at once.</li>
            <li>
              At the provider: revoke the grant you gave on the consent screen, in this site’s sign-in service (Supabase
              Auth). The Academy has no button for this yet; the site owner can revoke it. Access can then no longer be
              renewed.
            </li>
          </ul>
          <p className="text-[13px] text-muted">
            An access token already issued stays valid until it expires, for up to 1 hour. Turning sharing off limits
            what it can still read.
          </p>
        </section>

        <section aria-labelledby="conn-fallback" className="space-y-2">
          <h3 id="conn-fallback" className="text-sm font-semibold">
            Without a connector
          </h3>
          <p className="text-[13px]">
            The manual export works with any AI client that accepts pasted text or an uploaded file, and needs no cloud.
          </p>
          <Button size="sm" onClick={onShowExport}>
            Go to the manual export
          </Button>
        </section>
      </div>
    </Card>
  )
}
