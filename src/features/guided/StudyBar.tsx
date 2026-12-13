/**
 * The compact bar above a lesson or a session (docs/PART8_2_PLAN.md, section 5.6): where the learner
 * is, Exit (back to where they came from; nothing is submitted), Back to Today when Today started
 * the activity, and the focus layout switch on wide screens.
 */
import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { setFocusLayout, useFocusLayout } from '@/app/focusLayout'
import { Button, ButtonLink } from '@/ui/primitives'

export interface StudyExit {
  fromToday: boolean
  /** Where Exit goes when there is no earlier page in this tab. */
  fallback: string
  /** Said with Exit, e.g. that answers so far are kept. */
  exitNote?: string
}

export function StudyBar({ where, ...exit }: StudyExit & { where: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <span className="text-sm text-muted tabular-nums">{where}</span>
      <StudyControls {...exit} />
    </div>
  )
}

/** Focus, Back to Today and Exit. Exit only navigates: nothing is submitted, drafts stay. */
export function StudyControls({ fromToday, fallback, exitNote }: StudyExit) {
  const navigate = useNavigate()
  const location = useLocation()
  const focus = useFocusLayout()
  const exit = () => {
    if (fromToday) navigate('/plan')
    else if (location.key !== 'default') navigate(-1)
    else navigate(fallback)
  }
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Study controls">
      <Button
        size="sm"
        // Pressed looks pressed: the layout it controls is not always in view.
        variant={focus ? 'secondary' : 'ghost'}
        className={focus ? 'hidden bg-accent-soft lg:inline-flex' : 'hidden lg:inline-flex'}
        aria-pressed={focus}
        onClick={() => setFocusLayout(!focus)}
        title="Hide or show the menu while you study; remembered on this device"
      >
        Focus
      </Button>
      {fromToday && (
        <ButtonLink size="sm" to="/plan">
          Back to Today
        </ButtonLink>
      )}
      <Button size="sm" onClick={exit} {...(exitNote ? { title: exitNote } : {})}>
        Exit
      </Button>
    </div>
  )
}
