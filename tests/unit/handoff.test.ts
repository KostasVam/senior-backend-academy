/** Part 8.2 (P8.2.6): Copy for my Coach requests name verified resources and never give away answers. */
import { beforeAll, describe, expect, it } from 'vitest'
import type { ContentIndex } from '@/content/repository'
import { conceptPrompt, interviewPrompt, mistakePrompt, nextStepPrompt, weekPrompt } from '@/domain/guided/handoff'
import type { ProgressCounts } from '@/domain/guided/progress'
import { stripMarkdown } from '@/ui/stripMarkdown'
import { testContent } from '../helpers'

let content: ContentIndex
beforeAll(async () => {
  content = await testContent()
})
const link = (route: string) => `https://academy.example/#${route}`
const links = (text: string) => text.match(/https?:\/\/\S+/g) ?? []
const snippet = (md: string) => stripMarkdown(md).replace(/\s+/g, ' ').trim().slice(0, 60)

describe('Copy for my Coach', () => {
  it('asks for the next step with the plan’s time and goal, and links only to Today', () => {
    const text = nextStepPrompt(link, { minutes: 45, goal: 'Senior backend interviews' })
    expect(text).toContain('about 45 minutes')
    expect(text).toContain('Senior backend interviews')
    expect(links(text)).toEqual([link('/plan')])
    expect(text).toMatch(/do not make up links/)
    expect(nextStepPrompt(link)).not.toMatch(/minutes\.|My goal/)
  })

  it('names a concept by id and link, with its objectives', () => {
    const concept = content.knowledge[0]!
    const text = conceptPrompt(concept, link)
    expect(text).toContain(`Academy id: ${concept.id}`)
    expect(links(text)).toEqual([link(`/concepts/${concept.id}`)])
    expect(text).toContain(snippet(concept.objectives[0]!.text).slice(0, 30))
  })

  it('never puts an answer, explanation or model answer into an interview request', () => {
    for (const q of content.questions.slice(0, 200)) {
      const text = interviewPrompt(q, link)
      expect(text).toContain(`Academy id: ${q.id}`)
      expect(links(text)).toEqual([link(`/question/${q.id}`)])
      expect(text).not.toContain(snippet(q.explanation))
      expect(text).not.toContain(snippet(q.modelAnswer))
    }
  })

  it('includes the explanation only in the request made after a wrong answer', () => {
    const q = content.questions[0]!
    const text = mistakePrompt(q, link)
    expect(text).toContain(snippet(q.explanation).slice(0, 40))
    expect(text).toMatch(/which I have now seen/)
    expect(text).not.toContain(snippet(q.modelAnswer))
  })

  it('reviews counts as counts, never as a percentage', () => {
    const counts: ProgressCounts = {
      lessons: { started: 3, completed: 2 },
      demonstrated: 5,
      retained: 1,
      conceptsTotal: 300,
      misconceptions: 2,
      notAssessed: 290,
      practical: {
        exercisesAttempted: 4,
        exercisesSolved: 3,
        designs: 1,
        incidents: 0,
        projectsStarted: 1,
        projectsFinished: 0,
      },
      selfAssessed: 6,
      reviewsDue: 7,
    }
    const text = weekPrompt(counts, link)
    expect(text).toContain('5 of 300')
    expect(text).not.toMatch(/%/)
    expect(links(text)).toEqual([link('/progress')])
  })

  it('never says a request was sent', () => {
    const q = content.questions[0]!
    for (const text of [
      nextStepPrompt(link),
      conceptPrompt(content.knowledge[0]!, link),
      interviewPrompt(q, link),
      mistakePrompt(q, link),
    ])
      expect(text).not.toMatch(/\bsent\b/i)
  })
})
