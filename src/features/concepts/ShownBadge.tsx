import { SHOWN_STATUS_LABEL, SHOWN_STATUS_MEANING } from '@/domain/concepts/states'
import { Badge } from '@/ui/primitives'
import { SHOWN_STATUS_TONE, useShownStatus } from './useConceptActions'

/** Whether a concept is shown, in the one wording every page uses (states.ts `shownStatus`). */
export function ShownBadge({ conceptId }: { conceptId: string }) {
  const status = useShownStatus()(conceptId)
  return (
    <Badge tone={SHOWN_STATUS_TONE[status]} title={SHOWN_STATUS_MEANING[status]}>
      {SHOWN_STATUS_LABEL[status]}
    </Badge>
  )
}
