import type { MasteryState } from '@/domain/mastery'
import { MASTERY_STATE_LABEL } from '@/domain/mastery'
import { MASTERY_TONE } from './labels'
import { Badge } from './primitives'

export function MasteryBadge({ state, stale }: { state: MasteryState; stale?: boolean }) {
  return (
    <span className="inline-flex gap-1">
      <Badge tone={MASTERY_TONE[state]}>{MASTERY_STATE_LABEL[state]}</Badge>
      {stale && (
        <Badge tone="warn" title="Much of the evidence is old. Mastery decays when material is not revisited.">
          Stale
        </Badge>
      )}
    </span>
  )
}
