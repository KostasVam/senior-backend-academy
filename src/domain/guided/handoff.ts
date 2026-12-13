/**
 * Copy for my Coach (docs/PART8_2_PLAN.md, section 5.8): short requests the learner previews,
 * copies and pastes into their own AI assistant. Each names the Academy resource by its id and
 * link, carries only its instructional context, and never an answer the learner has not reached.
 * Nothing here sends anything anywhere.
 */
import type { Concept } from '../content/knowledge'
import type { Question } from '../content/schema'
import type { ProgressCounts } from './progress'
import { stripMarkdown } from '@/ui/stripMarkdown'

/** Turns an Academy route into a full link, as the learner's own address bar would show it. */
export type LinkOf = (route: string) => string

const LINK_RULE =
  'Give me only Academy links that are in this message or that you found through the Senior Backend Academy connector; do not make up links.'
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text)
const plain = (md: string, max: number) => clip(stripMarkdown(md).replace(/\s+/g, ' ').trim(), max)

export function nextStepPrompt(link: LinkOf, plan?: { minutes?: number; goal?: string }): string {
  return [
    'I study backend engineering with Senior Backend Academy. What should I study next?',
    ...(plan?.minutes ? [`Time I have today: about ${plan.minutes} minutes.`] : []),
    ...(plan?.goal ? [`My goal: ${plan.goal}.`] : []),
    'If you can read my Academy progress through the Senior Backend Academy connector, use it and check that it is fresh. If you cannot, ask me two or three short questions instead of guessing.',
    'Suggest one concrete next step with the reason for it.',
    LINK_RULE,
    `My Today page: ${link('/plan')}`,
  ].join('\n')
}

export function conceptPrompt(concept: Concept, link: LinkOf): string {
  return [
    `Explain a concept I am studying in Senior Backend Academy: ${concept.title} (Academy id: ${concept.id}).`,
    `Summary: ${plain(concept.summary, 400)}`,
    'What I should be able to do:',
    ...concept.objectives.slice(0, 6).map((o) => `- ${plain(o.text, 200)}`),
    'First ask what I already know about it. Explain at the level I show, with a small backend example, then check my understanding with one question of your own. Do not answer the Academy’s own questions for me.',
    LINK_RULE,
    `Academy page: ${link(`/concepts/${concept.id}`)}`,
  ].join('\n')
}

/** Only after the learner answered: the explanation is then already on their screen. */
export function mistakePrompt(question: Question, link: LinkOf): string {
  return [
    `I answered a Senior Backend Academy question wrong and want to understand why (Academy id: ${question.id}).`,
    `Question: ${plain(question.prompt, 900)}`,
    `The Academy’s explanation, which I have now seen: ${plain(question.explanation, 1200)}`,
    'Ask me to explain my reasoning first, find the misunderstanding behind it, then give me one similar question of your own to check.',
    LINK_RULE,
    `Academy page: ${link(`/question/${question.id}`)}`,
  ].join('\n')
}

/** The prompt only: no options, answer, explanation or model answer. */
export function interviewPrompt(question: Question, link: LinkOf): string {
  return [
    `Practise this with me as an interview question, from Senior Backend Academy (Academy id: ${question.id}).`,
    `Question: ${plain(question.prompt, 900)}`,
    'Ask it as an interviewer would and wait for my answer. Then ask one or two follow-up questions. Give feedback only after I have answered; do not give a model answer first.',
    LINK_RULE,
    `Academy page: ${link(`/question/${question.id}`)}`,
  ].join('\n')
}

export function weekPrompt(c: ProgressCounts, link: LinkOf): string {
  const p = c.practical
  return [
    'Review my study with me. These counts are from my Senior Backend Academy record so far (not only this week). They are counts, not a score: finished activities are effort, and only independent answers show what I can do.',
    `- Lessons: ${c.lessons.completed} completed, ${c.lessons.started} started`,
    `- Concepts shown on my own: ${c.demonstrated} of ${c.conceptsTotal}; retained: ${c.retained}; not yet assessed: ${c.notAssessed}`,
    `- Confirmed misconceptions not yet resolved: ${c.misconceptions}`,
    `- Practical work: ${p.exercisesSolved} of ${p.exercisesAttempted} exercises solved, ${p.designs} designs and ${p.incidents} incidents attempted, ${p.projectsFinished} of ${p.projectsStarted} projects finished (self-reported)`,
    `- Self-assessed answers: ${c.selfAssessed}; reviews due now: ${c.reviewsDue}`,
    'Ask me how the week felt before judging. Then help me choose what to keep doing and one thing to change next week. If you can read my progress through the Senior Backend Academy connector, you may use it and check that it is fresh.',
    LINK_RULE,
    `My Progress page: ${link('/progress')}`,
  ].join('\n')
}
