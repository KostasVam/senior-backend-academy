/**
 * The optional getting-started guide (docs/PART8_2_PLAN.md, section 5.3): four short steps, each
 * with a default and a skip, that create a daily plan from the existing plan settings. Nothing is
 * saved until the last step, and nothing is saved over an existing plan.
 */
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { closeOnboarding } from '@/app/onboardingFlag'
import { updateSettings, useApp } from '@/app/store'
import { CURRICULUM } from '@/content/curriculum'
import { GOAL_BY_ID, GOALS } from '@/content/goals'
import { DEFAULT_ONBOARDING, onboardingPatch, type OnboardingChoices } from '@/domain/guided/onboarding'
import { Button, Callout, Card, Checkbox, Field, PageHeader, Segmented, Select } from '@/ui/primitives'

const BUDGETS = [15, 30, 45, 60, 90, 120] as const
const STEPS = ['Goal', 'Time', 'Focus', 'How to start'] as const

const STARTS = [
  {
    to: '/diagnostic',
    title: 'Take a short diagnostic',
    detail: 'From 20 questions across the curriculum, with no feedback until the end. It shows where to focus.',
  },
  {
    to: '/assess',
    title: 'Test Out of what I already know',
    detail: 'A short independent check on a concept, so the plan skips what you can already do.',
  },
  {
    to: '/paths',
    title: 'Follow a knowledge path',
    detail: 'From computing foundations to a backend skill, step by step.',
  },
  { to: '/', title: 'Just browse', detail: 'Start from the Home page; the plan is there when you want it.' },
] as const

export function GetStartedPage() {
  const navigate = useNavigate()
  const plan = useApp((s) => s.settings.plan)
  const [step, setStep] = useState(0)
  const [choices, setChoices] = useState<OnboardingChoices>(DEFAULT_ONBOARDING)
  const heading = useRef<HTMLHeadingElement>(null)
  const first = useRef(true)
  const set = (patch: Partial<OnboardingChoices>) => setChoices((c) => ({ ...c, ...patch }))

  // Each step's heading takes the focus, so keyboard and screen-reader users start at the new step.
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    heading.current?.focus()
  }, [step])

  const close = () => {
    closeOnboarding()
    navigate('/')
  }
  const finish = (to: string) => {
    const patch = onboardingPatch(useApp.getState().settings, choices)
    // A plan that arrived meanwhile (from another device) is never replaced; the page then says so.
    if (!patch) return
    updateSettings(patch)
    closeOnboarding()
    navigate(to)
  }

  if (plan) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <PageHeader title="Get started" />
        <Callout title="You already have a plan">
          This guide only sets up a first plan, so it changes nothing here. Your plan settings are on the{' '}
          <Link to="/plan" className="underline">
            Today page
          </Link>
          .
        </Callout>
      </div>
    )
  }

  const goal = choices.goalId ? GOAL_BY_ID.get(choices.goalId) : undefined
  const next = () => setStep((s) => Math.min(STEPS.length - 1, s + 1))
  const skip = () => {
    // A skipped step keeps its default.
    if (step === 0) set({ goalId: undefined, fundamentals: false })
    if (step === 1) set({ minutes: DEFAULT_ONBOARDING.minutes, daysPerWeek: DEFAULT_ONBOARDING.daysPerWeek })
    if (step === 2) set({ priorities: [] })
    next()
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader
        title="Get started"
        description="About a minute. Every step has a default and can be skipped; nothing is saved until the end."
        actions={
          <Button variant="ghost" onClick={close}>
            Close the guide
          </Button>
        }
      />
      <Card className="p-4 sm:p-5">
        <p className="text-[13px] text-muted">
          Step {step + 1} of {STEPS.length}
        </p>
        <h2 ref={heading} tabIndex={-1} className="mt-0.5 text-lg font-semibold outline-none">
          {STEPS[step]}
        </h2>

        {step === 0 && (
          <div className="mt-3 space-y-3">
            <Field label="What are you preparing for?" hint={goal?.summary ?? 'No goal: everything is in scope.'}>
              <Select value={choices.goalId ?? ''} onChange={(e) => set({ goalId: e.target.value || undefined })}>
                <option value="">No particular goal</option>
                {GOALS.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </Select>
            </Field>
            <Checkbox checked={choices.fundamentals} onChange={(fundamentals) => set({ fundamentals })}>
              Revisit fundamentals first: include the computer science foundations as new material.
            </Checkbox>
            <p className="text-[13px] text-muted">
              Years of experience are not evidence in the Academy, and revisiting foundations does not label you a
              beginner. Your target role stays your own choice on the Today page; it is not a rating of you.
            </p>
          </div>
        )}

        {step === 1 && (
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-[13px] font-medium">Minutes on a study day</p>
              <Segmented
                label="Minutes on a study day"
                value={choices.minutes}
                options={BUDGETS.map((m) => ({ value: m, label: String(m) }))}
                onChange={(minutes) => set({ minutes })}
              />
            </div>
            <Field label="Study days a week">
              <Select value={choices.daysPerWeek} onChange={(e) => set({ daysPerWeek: Number(e.target.value) })}>
                {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </Field>
            <p className="text-[13px] text-muted sm:col-span-2">
              The plan fits each day to this time. Days you do not study are not counted as missed.
            </p>
          </div>
        )}

        {step === 2 && (
          <fieldset className="mt-3">
            <legend className="text-[13px] text-muted">
              Optional. Modules to favour when the goal allows; leave all unticked to keep everything equal.
            </legend>
            <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {CURRICULUM.map((m) => (
                <Checkbox
                  key={m.id}
                  checked={choices.priorities.includes(m.id)}
                  onChange={(on) =>
                    set({
                      priorities: on
                        ? [...new Set([...choices.priorities, m.id])]
                        : choices.priorities.filter((p) => p !== m.id),
                    })
                  }
                >
                  {m.short}
                </Checkbox>
              ))}
            </div>
          </fieldset>
        )}

        {step === 3 && (
          <div className="mt-3 space-y-3">
            <p className="text-[13px] text-muted">
              Choose one to save your plan and begin. Test Out turns what you already know into evidence in minutes.
            </p>
            <ul className="space-y-2">
              {STARTS.map((s) => (
                <li key={s.to}>
                  <button
                    type="button"
                    onClick={() => finish(s.to)}
                    className="block w-full rounded-md border border-line p-3 text-left hover:border-line-strong hover:bg-surface-2"
                  >
                    <span className="block font-medium">{s.title}</span>
                    <span className="mt-0.5 block text-[13px] text-muted">{s.detail}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
          {step > 0 && <Button onClick={() => setStep((s) => s - 1)}>Back</Button>}
          {step < STEPS.length - 1 && (
            <>
              <Button variant="primary" onClick={next}>
                Next
              </Button>
              <Button variant="ghost" onClick={skip}>
                Skip this step
              </Button>
            </>
          )}
        </div>
      </Card>
      <p className="text-[13px] text-muted">
        Prefer the full form? The{' '}
        <Link to="/plan" className="underline">
          Today page
        </Link>{' '}
        has every plan setting. You can reopen this guide from Settings.
      </p>
    </div>
  )
}
