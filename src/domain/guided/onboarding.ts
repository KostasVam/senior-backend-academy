/**
 * Optional onboarding (docs/PART8_2_PLAN.md, section 5.3). It is offered only to a new profile,
 * and it only ever creates a plan where there is none: an existing learner's plan and history
 * are never changed by it.
 */
import { DEFAULT_PLAN_SETTINGS, type PlanSettings } from '../types'

export interface ProfileRecords {
  attempts: readonly unknown[]
  events: readonly unknown[]
  stories: readonly unknown[]
  sessions: Readonly<Record<string, unknown>>
  itemState: Readonly<Record<string, unknown>>
  designs: Readonly<Record<string, unknown>>
  projects: Readonly<Record<string, unknown>>
  settings: { plan?: PlanSettings }
}

/** A profile with no study record of any kind and no plan: the only one onboarding is offered to. */
export function isNewProfile(p: ProfileRecords): boolean {
  return (
    p.attempts.length === 0 &&
    p.events.length === 0 &&
    p.stories.length === 0 &&
    Object.keys(p.sessions).length === 0 &&
    Object.keys(p.itemState).length === 0 &&
    Object.keys(p.designs).length === 0 &&
    Object.keys(p.projects).length === 0 &&
    p.settings.plan === undefined
  )
}

export interface OnboardingChoices {
  goalId?: string | undefined
  /** "Revisit fundamentals first": foundation material is included as new material. */
  fundamentals: boolean
  minutes: number
  daysPerWeek: number
  priorities: string[]
}

export const DEFAULT_ONBOARDING: OnboardingChoices = {
  fundamentals: false,
  minutes: DEFAULT_PLAN_SETTINGS.minutes,
  daysPerWeek: DEFAULT_PLAN_SETTINGS.daysPerWeek,
  priorities: [],
}

/**
 * The plan the choices describe, in the existing plan settings and nothing else. The target role
 * is not asked: it stays the learner's own choice on the Today page.
 */
export function planFromChoices(c: OnboardingChoices): PlanSettings {
  return {
    ...DEFAULT_PLAN_SETTINGS,
    ...(c.goalId ? { goalId: c.goalId } : {}),
    minutes: c.minutes,
    daysPerWeek: c.daysPerWeek,
    priorities: [...c.priorities],
    foundations: c.fundamentals ? 'include' : DEFAULT_PLAN_SETTINGS.foundations,
  }
}

/**
 * The settings patch to save, or undefined when a plan already exists: onboarding never
 * overwrites a plan, even one made on another device and synced in meanwhile.
 */
export function onboardingPatch(
  current: { plan?: PlanSettings },
  c: OnboardingChoices,
): { plan: PlanSettings } | undefined {
  return current.plan ? undefined : { plan: planFromChoices(c) }
}
