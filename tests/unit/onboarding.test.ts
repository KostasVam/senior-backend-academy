/** Part 8.2 (P8.2.2): onboarding is for new profiles only and never replaces a plan. */
import { describe, expect, it } from 'vitest'
import { DEFAULT_ONBOARDING, isNewProfile, onboardingPatch, planFromChoices } from '@/domain/guided/onboarding'
import { DEFAULT_PLAN_SETTINGS } from '@/domain/types'

const empty = {
  attempts: [],
  events: [],
  stories: [],
  sessions: {},
  itemState: {},
  designs: {},
  projects: {},
  settings: {},
}

describe('isNewProfile', () => {
  it('is true only with no record of any kind and no plan', () => {
    expect(isNewProfile(empty)).toBe(true)
    expect(isNewProfile({ ...empty, attempts: [{}] })).toBe(false)
    expect(isNewProfile({ ...empty, events: [{}] })).toBe(false)
    expect(isNewProfile({ ...empty, stories: [{}] })).toBe(false)
    expect(isNewProfile({ ...empty, sessions: { s: {} } })).toBe(false)
    expect(isNewProfile({ ...empty, itemState: { q: {} } })).toBe(false)
    expect(isNewProfile({ ...empty, designs: { d: {} } })).toBe(false)
    expect(isNewProfile({ ...empty, projects: { p: {} } })).toBe(false)
    expect(isNewProfile({ ...empty, settings: { plan: DEFAULT_PLAN_SETTINGS } })).toBe(false)
  })
})

describe('planFromChoices', () => {
  it('keeps the plan defaults when every step is skipped', () => {
    expect(planFromChoices(DEFAULT_ONBOARDING)).toEqual(DEFAULT_PLAN_SETTINGS)
  })

  it('writes only existing plan fields, and never a target role', () => {
    const plan = planFromChoices({
      goalId: 'junior-backend',
      fundamentals: true,
      minutes: 60,
      daysPerWeek: 3,
      priorities: ['kafka'],
    })
    expect(plan).toEqual({
      ...DEFAULT_PLAN_SETTINGS,
      goalId: 'junior-backend',
      minutes: 60,
      daysPerWeek: 3,
      priorities: ['kafka'],
      foundations: 'include',
    })
    expect(plan).not.toHaveProperty('targetRole')
  })
})

describe('onboardingPatch', () => {
  it('creates a plan where there is none and refuses to replace one', () => {
    expect(onboardingPatch({}, DEFAULT_ONBOARDING)).toEqual({ plan: DEFAULT_PLAN_SETTINGS })
    const existing = { ...DEFAULT_PLAN_SETTINGS, minutes: 120 }
    expect(onboardingPatch({ plan: existing }, { ...DEFAULT_ONBOARDING, minutes: 15 })).toBeUndefined()
  })
})
