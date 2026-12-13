/** A row of the daily plan, with its actions. Shared by the Today page and the guided Home. */
import { useState } from 'react'
import { recordEvents } from '@/app/store'
import { newId, now } from '@/domain/clock'
import { ACTIVITY_STATUS_LABEL, PLAN_KIND_LABEL, type ActivityStatus, type PlanActivity } from '@/domain/plan/daily'
import type { LearningEvent } from '@/domain/types'
import { Badge, Button, Callout, Textarea, type Tone } from '@/ui/primitives'
import { useStartActivity } from './useStartActivity'

const STATUS_TONE: Record<ActivityStatus, Tone> = {
  todo: 'neutral',
  started: 'info',
  done: 'ok',
  skipped: 'neutral',
  postponed: 'neutral',
}

function record(type: LearningEvent['type'], activity: PlanActivity, reason?: string) {
  recordEvents([
    {
      id: newId(),
      type,
      at: now(),
      activity: activity.key,
      ...(activity.conceptId ? { conceptId: activity.conceptId.split('#')[0]! } : {}),
      ...(reason?.trim() ? { reason: reason.trim() } : {}),
    },
  ])
}

export function ActivityRow({
  activity,
  status,
  optional,
}: {
  activity: PlanActivity
  status?: ActivityStatus
  optional?: boolean
}) {
  const { start, error } = useStartActivity()
  const [skipping, setSkipping] = useState(false)
  const [reason, setReason] = useState('')
  const closed = status === 'done' || status === 'skipped' || status === 'postponed'
  const manual =
    activity.target.kind === 'primer' ||
    activity.target.kind === 'concept' ||
    activity.target.kind === 'project' ||
    (activity.target.kind === 'resource' &&
      (activity.target.ref.kind === 'visualizer' || activity.target.ref.kind === 'project'))
  return (
    <li className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <Badge>{PLAN_KIND_LABEL[activity.kind]}</Badge>
            <span className="text-muted">about {activity.minutes} min</span>
            {activity.carried && <Badge tone="info">Moved from an earlier day</Badge>}
            {status && status !== 'todo' && <Badge tone={STATUS_TONE[status]}>{ACTIVITY_STATUS_LABEL[status]}</Badge>}
          </div>
          <p className={`mt-1 font-medium ${closed ? 'text-muted' : ''}`}>{activity.title}</p>
          <p className="mt-0.5 text-[13px] text-muted">{activity.reason}</p>
        </div>
        {!closed && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={optional ? 'secondary' : 'primary'} onClick={() => start(activity)}>
              {status === 'started' ? 'Continue' : 'Start'}
            </Button>
            {!optional && (
              <>
                {manual && (
                  <Button size="sm" onClick={() => record('plan-activity-completed', activity)}>
                    Mark done
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => record('plan-activity-replaced', activity)}>
                  Replace
                </Button>
                <Button size="sm" variant="ghost" onClick={() => record('plan-activity-postponed', activity)}>
                  Tomorrow
                </Button>
                {!skipping && (
                  <Button size="sm" variant="ghost" onClick={() => setSkipping(true)}>
                    Skip
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </div>
      {skipping && !closed && (
        <div className="mt-3">
          <Textarea
            placeholder="Why? (optional, for your own record)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-label="Reason for skipping"
          />
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="primary" onClick={() => record('plan-activity-skipped', activity, reason)}>
              Skip it today
            </Button>
            <Button size="sm" onClick={() => setSkipping(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {error && (
        <Callout tone="warn" className="mt-3">
          {error}
        </Callout>
      )}
    </li>
  )
}

/** What the row actions do, in one sentence each (docs/PART8_2_PLAN.md, section 5.9). */
export function PlanActionsHelp() {
  return (
    <ul className="space-y-0.5 text-[13px] text-muted">
      <li>
        <strong className="font-medium text-fg">Replace:</strong> today’s plan offers the next activity instead. Nothing
        is recorded against you.
      </li>
      <li>
        <strong className="font-medium text-fg">Tomorrow:</strong> moved to the next study day, for up to 14 days.
      </li>
      <li>
        <strong className="font-medium text-fg">Skip:</strong> removed from today, with your reason if you give one.
      </li>
    </ul>
  )
}
