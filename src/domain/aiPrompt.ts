/**
 * Builds a self-contained review request that the learner can paste into an AI
 * assistant of their choice. The application never sends anything itself.
 */
import { SECTION_KEYS, type QuestionOf, type SystemDesignScenario } from './content/schema'
import type { DesignWorkspace, Story } from './types'

const REVIEWER =
  'You are a staff-level backend engineer acting as an interviewer for a senior/lead/staff backend role. Be direct and specific. Do not flatter.'

const OUTPUT = [
  'Reply with:',
  '1. A verdict in one sentence (no hire / lean no / lean hire / strong hire for a senior role) and the main reason.',
  '2. Each rubric criterion: met, partly met or missed, with a short quote or paraphrase from my answer as evidence.',
  '3. Anything in my answer that is technically wrong or would worry an interviewer.',
  '4. The three most valuable things I should add or change, most important first.',
  '5. Two follow-up questions you would ask me next.',
].join('\n')

const bullet = (items: readonly string[]) => items.map((i) => `- ${i}`).join('\n')

export function openAnswerPrompt(question: QuestionOf<'open'>, answer: string, followUpAnswers?: Record<string, string>): string {
  const followUps = question.followUps
    .map((f, i) => ({ f, text: followUpAnswers?.[String(i)]?.trim() }))
    .filter((x): x is { f: (typeof question.followUps)[number]; text: string } => Boolean(x.text))
  return [
    REVIEWER,
    'Review my answer to the interview question below against the rubric. The reference answer is one good answer, not the only one: credit a different approach if it is sound.',
    `## Question\n${question.prompt}`,
    `## Rubric\n${bullet(question.rubric.map((c) => `[${c.level}, weight ${c.weight}] ${c.text}`))}`,
    `## Red flags\n${bullet(question.redFlags)}`,
    `## Reference answer\n${question.modelAnswer}`,
    `## My answer\n${answer.trim() || '(I did not write an answer.)'}`,
    ...(followUps.length
      ? [`## Follow-up questions and my answers\n${followUps.map(({ f, text }) => `**${f.prompt}**\nExpected points: ${f.keyPoints.join('; ')}\nMy answer: ${text}`).join('\n\n')}`]
      : []),
    OUTPUT,
  ].join('\n\n')
}

export function designPrompt(scenario: SystemDesignScenario, ws: DesignWorkspace, sectionLabels: Record<string, string>): string {
  const nodeLabel = new Map(ws.graph.nodes.map((n) => [n.id, n.label || n.kind]))
  const nodes = ws.graph.nodes.map((n) => `${n.label || '(unnamed)'} [${n.kind}${n.instances && n.instances > 1 ? ` x${n.instances}` : ''}]`)
  const edges = ws.graph.edges.map((e) => `${nodeLabel.get(e.from) ?? e.from} -> ${nodeLabel.get(e.to) ?? e.to} [${e.kind}${e.label ? `: ${e.label}` : ''}]`)
  const written = SECTION_KEYS.map((k) => ({ k, text: ws.sectionAnswers[k]?.trim() })).filter((s) => s.text)
  const rubric = SECTION_KEYS.flatMap((k) => scenario.sections[k].rubric.map((c) => `[${sectionLabels[k] ?? k}; ${c.level}] ${c.text}`))
  return [
    REVIEWER,
    'Review my system design below. Judge it on its own merits: there are several valid architectures for this problem.',
    `## Problem: ${scenario.title}\n${scenario.sections.problem.brief}`,
    `## Functional requirements\n${scenario.sections.functional.brief}`,
    `## Non-functional requirements\n${scenario.sections.nonFunctional.brief}`,
    `## Workload\n${bullet(scenario.capacity.givens.map((g) => `${g.label}: ${g.value}`))}`,
    `## Rubric\n${bullet(rubric)}`,
    `## My architecture diagram\nComponents:\n${nodes.length ? bullet(nodes) : '(none drawn)'}\n\nConnections:\n${edges.length ? bullet(edges) : '(none drawn)'}`,
    `## My written design\n${written.length ? written.map((s) => `### ${sectionLabels[s.k] ?? s.k}\n${s.text}`).join('\n\n') : '(nothing written)'}`,
    `${OUTPUT}\n6. The failure mode of my design that worries you most, and how you would probe it.`,
  ].join('\n\n')
}

/** A request to review a behavioural story, for pasting into an AI assistant. */
export function storyPrompt(story: Pick<Story, 'title' | 'situation' | 'task' | 'action' | 'result' | 'reflection'>, themes: readonly string[], question?: string): string {
  const part = (label: string, text: string) => `### ${label}\n${text.trim() || '(empty)'}`
  return [
    'You are an experienced engineering manager interviewing for a senior, lead or staff backend engineer role. Review my answer to a behavioural question. Be direct and specific; do not flatter.',
    question ? `## Question\n${question}` : `## Themes this story should serve\n${themes.join(', ') || '(none chosen)'}`,
    `## My story: ${story.title.trim() || 'untitled'}`,
    part('Situation', story.situation),
    part('Task', story.task),
    part('Action', story.action),
    part('Result', story.result),
    part('Reflection', story.reflection),
    [
      '## What I want from you',
      '1. What level does this story show (mid, senior, staff) and which sentences make you say so?',
      '2. Where is my own contribution unclear, or hidden behind "we"?',
      '3. Is the result concrete and credible? What measure is missing?',
      '4. The three follow-up questions you would ask, hardest first.',
      '5. A tighter version of the weakest part, keeping my facts and inventing none.',
    ].join('\n'),
  ].join('\n\n')
}
