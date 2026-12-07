/**
 * The behavioural story bank: the competency themes interviewers probe, the
 * questions they ask for each, and a few mechanical checks on a written story.
 * The checks count words; they cannot judge whether the story is a good one.
 */
import type { Story } from './types'

export interface StoryTheme {
  id: string
  label: string
  /** Questions an interviewer asks to hear a story on this theme. */
  prompts: string[]
}

export const STORY_THEMES: StoryTheme[] = [
  {
    id: 'technical-decision',
    label: 'Technical decision and trade-off',
    prompts: ['Tell me about a significant technical decision you made. What were the alternatives and why did you reject them?', 'Describe a time you chose a simpler solution over a more elegant one.', 'Tell me about a design of yours that did not age well. What would you do now?'],
  },
  {
    id: 'incident',
    label: 'Production incident and ownership',
    prompts: ['Tell me about the worst production incident you were involved in. What was your part?', 'Describe a time you found a problem that was not yours to fix. What did you do?', 'Tell me about a time you had to make a call with incomplete information while users were affected.'],
  },
  {
    id: 'failure',
    label: 'Failure and learning',
    prompts: ['Tell me about a time you were wrong.', 'Describe a project that failed. What was your share of the failure?', 'Tell me about feedback that was hard to hear. What did you change?'],
  },
  {
    id: 'conflict',
    label: 'Conflict and disagreement',
    prompts: ['Tell me about a disagreement with a colleague about a technical direction. How was it resolved?', 'Describe a time you disagreed with your manager.', 'Tell me about a time you committed to a decision you did not agree with.'],
  },
  {
    id: 'influence',
    label: 'Influence without authority',
    prompts: ['Tell me about a time you got another team to change its priorities.', 'Describe a change you drove across teams that did not report to you.', 'Tell me about a time you had to convince people who were sceptical.'],
  },
  {
    id: 'mentoring',
    label: 'Mentoring and growing others',
    prompts: ['Tell me about someone you helped to grow. What did you actually do?', 'Describe a time you gave difficult feedback to an engineer.', 'How have you raised the bar of a team? Give a concrete example.'],
  },
  {
    id: 'delivery',
    label: 'Delivery under pressure',
    prompts: ['Tell me about a time you had to cut scope to meet a date. How did you choose what to cut?', 'Describe a deadline you missed. When did you know, and whom did you tell?', 'Tell me about a time you had to balance quality against speed.'],
  },
  {
    id: 'ambiguity',
    label: 'Ambiguity and unclear requirements',
    prompts: ['Tell me about a project where the problem itself was unclear at the start.', 'Describe a time you had to decide what to build with little guidance.', 'Tell me about a time requirements changed late. What did you do?'],
  },
  {
    id: 'legacy',
    label: 'Legacy systems and migrations',
    prompts: ['Tell me about a migration you led. How did you reduce the risk?', 'Describe a time you improved a system nobody wanted to touch.', 'Tell me about paying down technical debt. How did you justify the time?'],
  },
  {
    id: 'stakeholders',
    label: 'Working with product and stakeholders',
    prompts: ['Tell me about a time you said no to a stakeholder.', 'Describe a time you explained a technical constraint to a non-technical audience.', 'Tell me about a time you changed what was being built because of what you learned from users or data.'],
  },
]

export const themeLabel = (id: string): string => STORY_THEMES.find((t) => t.id === id)?.label ?? id

/** Speaking pace used for the estimate. Interview answers run slower than reading aloud. */
export const WORDS_PER_MINUTE = 140
/** A spoken STAR answer should fit in this window, leaving room for follow-ups. */
export const TARGET_SECONDS = { min: 90, max: 180 }

const words = (text: string): string[] => text.trim().split(/\s+/).filter(Boolean)
const count = (text: string, pattern: RegExp): number => text.match(pattern)?.length ?? 0

export interface StoryCheck {
  id: string
  ok: boolean
  text: string
}

export interface StoryAnalysis {
  words: number
  /** Share of the words in each part, 0 to 1. */
  share: { situation: number; task: number; action: number; result: number }
  speakingSeconds: number
  checks: StoryCheck[]
}

export function analyseStory(story: Pick<Story, 'situation' | 'task' | 'action' | 'result' | 'reflection'>): StoryAnalysis {
  const n = { situation: words(story.situation).length, task: words(story.task).length, action: words(story.action).length, result: words(story.result).length }
  const total = n.situation + n.task + n.action + n.result
  const share = (k: keyof typeof n) => (total ? n[k] / total : 0)
  const speakingSeconds = Math.round((total / WORDS_PER_MINUTE) * 60)
  const first = count(story.action, /\b(I|my|me)\b/g)
  const plural = count(story.action, /\b(we|our|us)\b/gi)
  const checks: StoryCheck[] = [
    { id: 'complete', ok: Object.values(n).every((v) => v > 0), text: 'All four parts are written.' },
    {
      id: 'length',
      ok: speakingSeconds >= TARGET_SECONDS.min && speakingSeconds <= TARGET_SECONDS.max,
      text: `Spoken length is between ${TARGET_SECONDS.min / 60} and ${TARGET_SECONDS.max / 60} minutes (now about ${Math.floor(speakingSeconds / 60)}:${String(speakingSeconds % 60).padStart(2, '0')}).`,
    },
    { id: 'action-share', ok: share('action') >= 0.45, text: `The action is at least 45% of the story (now ${Math.round(share('action') * 100)}%).` },
    { id: 'context-share', ok: total > 0 && share('situation') + share('task') <= 0.3, text: `Situation and task together take at most 30% (now ${Math.round((share('situation') + share('task')) * 100)}%).` },
    { id: 'first-person', ok: first > 0 && first >= plural, text: `The action says "I" at least as often as "we" (now ${first} against ${plural}).` },
    { id: 'measurable', ok: /\d/.test(story.result), text: 'The result contains a number: a measure, a size or a date.' },
    { id: 'reflection', ok: words(story.reflection).length >= 10, text: 'There is a reflection: what you learned or would do differently.' },
  ]
  return { words: total, share: { situation: share('situation'), task: share('task'), action: share('action'), result: share('result') }, speakingSeconds, checks }
}

/** Themes with no story yet, in the order interviewers most often ask about them. */
export function uncoveredThemes(stories: readonly Pick<Story, 'themes'>[]): StoryTheme[] {
  const covered = new Set(stories.flatMap((s) => s.themes))
  return STORY_THEMES.filter((t) => !covered.has(t.id))
}

export function emptyStory(id: string, at: number): Story {
  return { id, title: '', themes: [], situation: '', task: '', action: '', result: '', reflection: '', rehearsals: [], createdAt: at, updatedAt: at }
}
