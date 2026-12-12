/**
 * "Share with my AI connector" (Part 8.1, P8.1.2): the learner's consent to store the compact coach
 * context with their synced account, where an AI client they connect can read it. The sharing code
 * (src/app/coach/share.ts) is loaded only when the learner switches it, so this card makes no
 * request by itself. It never claims that a client is connected: the Academy cannot know.
 */
import { useEffect } from 'react'
import { updateSettings, useApp } from '@/app/store'
import { loadCoachShare, useCoachShare } from '@/app/coach/shareStatus'
import { useSyncStatus } from '@/app/sync/status'
import { now } from '@/domain/clock'
import type { CoachSettings } from '@/domain/types'
import { formatDateTime } from '@/ui/labels'
import { Button, Card, CardHeader, Checkbox } from '@/ui/primitives'
import { mcpEndpoint } from './connection'

function setCoach(
  current: CoachSettings | undefined,
  patch: { [K in keyof CoachSettings]?: CoachSettings[K] | undefined },
) {
  const next: Record<string, unknown> = { ...current, ...patch }
  for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key]
  updateSettings({ coach: Object.keys(next).length ? (next as CoachSettings) : undefined })
}

const loadSharer = () => import('@/app/coach/share').then((m) => m.coachSharer())

/**
 * `connectorConfigured`: the deployment has a connector endpoint (`VITE_MCP_URL`). Until it does, the
 * account's database may not have the sharing functions either, so sharing cannot be turned on;
 * turning it off stays possible.
 */
export function ConnectorSharing({
  connectorConfigured = mcpEndpoint() !== undefined,
}: { connectorConfigured?: boolean } = {}) {
  const sync = useSyncStatus()
  const coach = useApp((s) => s.settings.coach)
  const share = useCoachShare()
  const accountId = sync.account?.id

  useEffect(() => loadCoachShare(accountId), [accountId])

  const on = coach?.shareWithConnector === true
  const syncOn = !!sync.account && sync.enabled === true
  // Turning on needs cloud sync; turning off is always possible while signed in.
  const disabled = !sync.available || (on ? !sync.account : !syncOn || !connectorConfigured)
  const explanation = !sync.available
    ? 'Cloud sync is not set up for this site, so there is nothing to share with a connector. The export above works without it.'
    : !connectorConfigured && !on
      ? 'The AI connector is not set up for this site yet, so there is nothing to share with. The export above works without it.'
      : !sync.account
        ? on
          ? 'Sign in again to turn sharing off: the shared summary is deleted with your account’s permission.'
          : 'Sign in and turn on cloud sync in Settings first: the connector reads a summary stored with your synced account.'
        : !syncOn && !on
          ? 'Turn on cloud sync in Settings first: the summary is shared after each sync.'
          : undefined

  const toggle = (next: boolean) => {
    if (next) {
      const consentAt = new Date(now()).toISOString()
      setCoach(coach, { shareWithConnector: true, consentAt })
      void loadSharer().then((s) => s.turnOn(consentAt))
    } else {
      setCoach(coach, { shareWithConnector: undefined, consentAt: undefined })
      void loadSharer().then((s) => s.turnOff())
    }
  }

  const includeBackground = (next: boolean) => {
    setCoach(coach, { shareBackground: next || undefined })
    const consentAt = coach?.consentAt
    if (on && consentAt) void loadSharer().then((s) => s.turnOn(consentAt))
  }

  const last = share.last
  const status = (() => {
    if (share.state === 'removing') return 'Deleting the shared summary…'
    if (share.state === 'remove-failed') return share.message ?? 'The shared summary could not be deleted yet.'
    // Off here says nothing about the cloud: another device may have shared a summary.
    if (!on)
      return (
        share.message ??
        'Not sharing from this device. A summary shared from another of your devices stays stored until sharing is turned off.'
      )
    if (share.state === 'sharing') return 'Sharing the summary…'
    if (share.state === 'failed') return `Not shared: ${share.message ?? 'the last attempt failed.'}`
    if (last)
      return `Last shared from this device: revision ${last.revision}, ${formatDateTime(last.at)} (${(last.bytes / 1024).toFixed(1)} KB).`
    return syncOn ? 'Not shared yet: the summary is shared after the next sync.' : 'Not shared: cloud sync is off.'
  })()

  return (
    <Card>
      <CardHeader
        title="Share with my AI connector"
        description="Optional and off by default. Lets an AI client that you connect read a summary of your progress."
      />
      <div className="space-y-4 p-4 text-sm">
        <section aria-labelledby="share-what" className="space-y-1">
          <h3 id="share-what" className="text-sm font-semibold">
            What is shared
          </h3>
          <p>
            The compact summary described above (weekly progress review): your study settings, what your answers show by
            concept and module, recent activity counts, today’s plan and the suggested next steps.
            {coach?.shareBackground ? ' Your background text too, marked as written by you.' : ''} It is built in this
            browser after each sync and replaces the previous one.
          </p>
        </section>
        <section aria-labelledby="share-not" className="space-y-1">
          <h3 id="share-not" className="text-sm font-semibold">
            Never shared
          </h3>
          <p>
            Everything listed under “Never included” above: notes, answers, stories, design and project text, incident
            drafts, your e-mail address, account ids and sign-in tokens.
            {coach?.shareBackground
              ? ''
              : ' Your background text is not shared either, unless you tick “Share my background text too”.'}
          </p>
        </section>
        <section aria-labelledby="share-where" className="space-y-1">
          <h3 id="share-where" className="text-sm font-semibold">
            Where it goes
          </h3>
          <ul className="list-disc space-y-0.5 pl-5 text-[13px]">
            <li>
              It is stored with your synced account in this site’s cloud database. Only your own sign-in, and an AI
              client you connect yourself with it, can read it; the client cannot change anything.
            </li>
            <li>
              The AI provider processes what its client reads, and may keep it according to its terms and your account
              settings there.
            </li>
            <li>
              To stop: turn this off on any of your devices. That deletes the stored summary at once and switches
              sharing off for your account, so your other devices stop sharing too. Then remove or disconnect the
              connector in your AI client. What the provider has already read stays with it.
            </li>
            <li>
              Turning cloud sync off or signing out does not delete the summary: it stays stored, unchanged, until you
              turn sharing off. Deleting your cloud data or your account deletes it.
            </li>
            <li>Turning sharing on is remembered per device, with the time you agreed.</li>
          </ul>
        </section>

        <div className="space-y-2 border-t border-line pt-4">
          <Checkbox checked={on} disabled={disabled} onChange={toggle}>
            Share with my AI connector
          </Checkbox>
          {explanation && <p className="text-[13px] text-muted">{explanation}</p>}
          <Checkbox checked={coach?.shareBackground === true} disabled={!on || disabled} onChange={includeBackground}>
            Share my background text too
          </Checkbox>
          <p className="text-[13px] text-muted" role="status" data-testid="coach-share-status">
            {status}
          </p>
          {on && coach?.consentAt && (
            <p className="text-[13px] text-muted">Sharing turned on {formatDateTime(Date.parse(coach.consentAt))}.</p>
          )}
          <p className="text-[13px] text-muted">
            The Academy cannot see your AI client, so it does not know whether one has read the summary.
          </p>
          {share.state === 'remove-failed' && (
            <Button onClick={() => void loadSharer().then((s) => s.retryDelete())}>Try deleting again</Button>
          )}
        </div>
      </div>
    </Card>
  )
}
