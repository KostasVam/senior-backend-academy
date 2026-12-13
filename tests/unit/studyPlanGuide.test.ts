/**
 * Part 8.3 (P8.3.5): the coach-facing guide and request agree with what the Academy accepts.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FOURTEEN_DAY_EXAMPLE, SEVEN_DAY_EXAMPLE } from '@/domain/studyPlan/examples'
import { planRequestPrompt } from '@/domain/studyPlan/prompt'
import { PROPOSAL_FORMAT, SUPPORTED_REF_KINDS } from '@/domain/studyPlan/schema'

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')
const guide = read('docs/AI_STUDY_PLAN_GUIDE.md')
const validator = read('src/domain/studyPlan/validate.ts')

function block(name: string): unknown {
  const m = new RegExp(
    `<!-- example:${name}:start -->\\s*\`\`\`json\\n([\\s\\S]*?)\`\`\`\\s*<!-- example:${name}:end -->`,
  ).exec(guide)
  if (!m) throw new Error(`no ${name} example in the guide`)
  return JSON.parse(m[1]!)
}

describe('AI_STUDY_PLAN_GUIDE.md', () => {
  it('prints exactly the tested examples', () => {
    expect(block('seven-day')).toEqual(SEVEN_DAY_EXAMPLE)
    expect(block('fourteen-day')).toEqual(FOURTEEN_DAY_EXAMPLE)
  })

  it('names only error and warning codes the validator has', () => {
    const codes = [...guide.matchAll(/`([a-z]+(?:-[a-z]+)+|schema)`/g)].map((m) => m[1]!)
    const documented = codes.filter((c) => !c.includes('study-plan') && !/^(get|search)-/.test(c))
    expect(documented.length).toBeGreaterThan(15)
    for (const code of documented) expect(validator, code).toContain(`'${code}'`)
  })

  it('lists every kind a ref may name', () => {
    for (const kind of SUPPORTED_REF_KINDS) expect(guide, kind).toMatch(new RegExp(`"${kind}:|${kind}:<`))
  })
})

describe('the request a learner copies to their coach', () => {
  const text = planRequestPrompt({
    startDate: '2026-12-14',
    days: 7,
    minutesPerDay: 45,
    studyDays: ['mon', 'wed', 'fri'],
    goalId: 'java-backend',
    interviewDate: '2027-01-20',
    focus: '  HashMap internals  ',
  })

  it('carries the learner’s constraints and the contract', () => {
    expect(text).toContain(PROPOSAL_FORMAT)
    expect(text).toContain('Start 2026-12-14; study days: mon, wed, fri; about 45 minutes')
    expect(text).toContain('Goal: java-backend.')
    expect(text).toContain('Interview on 2027-01-20.')
    expect(text).toContain('What I want: HashMap internals')
    for (const kind of SUPPORTED_REF_KINDS) expect(text).toContain(kind)
  })

  it('asks for ids from the tools only and claims nothing for the coach', () => {
    expect(text).toMatch(/search_curriculum or get_resource/)
    expect(text).toMatch(/never ids from memory/)
    expect(text).toMatch(/not as a weakness/)
    expect(text).toMatch(/no claims that I have mastered anything/)
    expect(text).not.toMatch(/https?:\/\//)
  })
})
