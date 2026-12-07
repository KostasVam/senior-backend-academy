/**
 * Authoring helpers. Content files call these so that module and subtopic are
 * written once per file and code snippets can be indented naturally.
 */
import type {
  ConceptCard,
  IncidentScenario,
  ModuleId,
  Question,
  QuestionInput,
  SystemDesignScenario,
  Track,
} from '@/domain/content/schema'
import type { Exercise, ExerciseInput } from '@/domain/content/exercise'
import type { Primer } from '@/domain/content/primer'
import type { Concept, ConceptInput, FoundationDomainId, FoundationTopic, FoundationTopicInput } from '@/domain/content/knowledge'
import type { Lesson, LessonInput } from '@/domain/content/lesson'

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never

export type QuestionDraft = DistributiveOmit<QuestionInput, 'module' | 'subtopic'>

/**
 * Template tag for code snippets.
 *
 * - Removes the common leading indentation and the first and last blank lines,
 *   so snippets can be indented with the surrounding TypeScript.
 * - Keeps backslashes exactly as written, so a Java "\n" stays "\n".
 * - The only escapes are backslash-backtick for a backtick and
 *   backslash-dollar-brace for a literal dollar-brace.
 */
export function code(strings: TemplateStringsArray, ...values: unknown[]): string {
  const raw = strings.raw.reduce((acc, s, i) => acc + s + (i < values.length ? String(values[i]) : ''), '')
  const lines = raw
    .replace(/\r\n/g, '\n')
    .replace(/\\`/g, '`')
    .replace(/\\\$\{/g, '${')
    .split('\n')
  while (lines.length && lines[0]!.trim() === '') lines.shift()
  while (lines.length && lines[lines.length - 1]!.trim() === '') lines.pop()
  const indents = lines.filter((l) => l.trim() !== '').map((l) => /^[ \t]*/.exec(l)![0].length)
  const indent = indents.length ? Math.min(...indents) : 0
  return lines.map((l) => l.slice(indent).replace(/\s+$/, '')).join('\n')
}

export function defineQuestions(module: ModuleId, subtopic: string, drafts: QuestionDraft[]): Question[] {
  return drafts.map((d) => ({ ...d, rev: d.rev ?? 1, module, subtopic }) as Question)
}

export type ConceptDraft = Omit<ConceptCard, 'module'>

export function defineConcepts(module: ModuleId, drafts: ConceptDraft[]): ConceptCard[] {
  return drafts.map((d) => ({ ...d, module }))
}

type WithOptionalRev<T extends { rev: number }> = Omit<T, 'rev'> & { rev?: number }

export function defineDesign(draft: WithOptionalRev<SystemDesignScenario>): SystemDesignScenario {
  return { ...draft, rev: draft.rev ?? 1 }
}

export function defineIncident(draft: WithOptionalRev<IncidentScenario>): IncidentScenario {
  return { ...draft, rev: draft.rev ?? 1 }
}

export function defineTrack(track: Track): Track {
  return track
}

export function defineExercises(drafts: ExerciseInput[]): Exercise[] {
  return drafts.map((d) => ({ ...d, rev: d.rev ?? 1 }) as Exercise)
}

export function definePrimers(module: ModuleId, drafts: Omit<Primer, 'module'>[]): Primer[] {
  return drafts.map((d) => ({ ...d, module }))
}

/** Registry concepts. Fills the empty lists so that files only write what they use. */
export function defineKnowledge(drafts: ConceptInput[]): Concept[] {
  return drafts.map((d) => ({
    ...d,
    aliases: d.aliases ?? [],
    prerequisites: d.prerequisites ?? [],
    related: d.related ?? [],
    alternatives: d.alternatives ?? [],
    resources: d.resources ?? [],
    assessments: d.assessments ?? [],
    readings: d.readings ?? [],
    versions: d.versions ?? [],
  }))
}

/** The audited topics of one foundations domain. */
export function defineFoundations(domain: FoundationDomainId, topics: Omit<FoundationTopicInput, 'domain'>[]): FoundationTopic[] {
  return topics.map((t) => ({ ...t, domain, concepts: t.concepts ?? [] }))
}

export function defineLessons(drafts: LessonInput[]): Lesson[] {
  return drafts.map((d) => ({ ...d, resources: d.resources ?? [] }) as Lesson)
}
