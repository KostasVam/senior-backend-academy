/**
 * The three public tools of the Academy MCP server (Part 8.1, P8.1.0; docs/MCP_TOOLS.md), as pure
 * handlers over a `Site` (site.ts). index.ts registers them with the MCP SDK; the unit tests
 * (tests/unit/mcpTools.test.ts) call them directly in Node.
 *
 * - Each tool has a strict, bounded Zod input schema. The handler validates its own input, so an
 *   invalid call gets the stable `invalid-input` code instead of the SDK's free-text message; the
 *   SDK only advertises the schema (`advertised`).
 * - Results are `structuredContent` plus the same JSON as text. Errors are tool results with
 *   `isError: true` and `{ error: { code, message } }`, never protocol errors.
 * - Every result is at most OUTPUT_MAX_BYTES as sent: the JSON of the whole tool result, that is
 *   `structuredContent` plus its escaped text copy (`wireSize`). A search page over the budget is
 *   cut short (with `truncated` and a `nextCursor` that continues it); resource sections beyond the
 *   budget are sent as stubs, with `truncation` saying so.
 * - Search and sections are the catalogue's own code (src/domain/coach/catalogue, bundled into
 *   ../_shared/catalogue.js). No private learner data: nothing here reads or writes progress.
 *
 * The private coaching tools (P8.1.2) are in private.ts; they reuse the result helpers below.
 */
import { z } from 'zod'
import {
  boundSections,
  CATALOGUE_KINDS,
  checkCatalogueVersion,
  DEFAULT_LIMIT,
  DIFFICULTIES,
  ID_PATTERN,
  lookupEntries,
  MAX_LIMIT,
  MAX_LIST,
  MAX_QUERY_LENGTH,
  REF_PATTERN,
  RELEVANCE,
  searchCatalogue,
  SECTION_MAX_CHARS,
  type CatalogueQuery,
  type Section,
  type SectionStub,
} from '../_shared/catalogue.js'
import { GUIDE_TEXT, GUIDE_VERSION } from './guide.ts'
import type { LearnerSource } from './learner.ts'
import { SiteError, type Site } from './site.ts'

/** The whole tool result as JSON (structured content and its text copy); the JSON-RPC envelope adds under 200 bytes. */
export const OUTPUT_MAX_BYTES = 32 * 1024

export const ERROR_CODES = [
  'invalid-input',
  'empty-query',
  'not-found',
  'invalid-cursor',
  'version-mismatch',
  'upstream-error',
  'output-too-large',
  'internal-error',
  // Private tools (P8.1.2, private.ts):
  'not-configured',
  'access-denied',
  'learner-data-unavailable',
  'context-too-large',
  'rate-limited',
] as const
export type ToolErrorCode = (typeof ERROR_CODES)[number]

export interface ToolError {
  error: { code: ToolErrorCode; message: string; expected?: string; actual?: string; ref?: string }
}

export interface ToolResult {
  content: { type: 'text'; text: string }[]
  structuredContent: Record<string, unknown>
  isError?: true
}

const utf8Length = (text: string) => new TextEncoder().encode(text).length

export function ok(value: Record<string, unknown>): ToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value }
}

/** Bytes of the whole tool result as JSON: what the output cap counts. */
export const wireSize = (value: Record<string, unknown>) => utf8Length(JSON.stringify(ok(value)))

export function toolError(
  code: ToolErrorCode,
  message: string,
  extra: Omit<ToolError['error'], 'code' | 'message'> = {},
): ToolResult {
  const value = { error: { code, message, ...extra } }
  return { content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value, isError: true }
}

/** A short, bounded description of a Zod failure: the first issues, with their paths. */
export function describeIssues(error: z.ZodError): string {
  const parts = error.issues.slice(0, 3).map((i) => `${i.path.length ? i.path.join('.') : 'input'}: ${i.message}`)
  return parts.join('; ').slice(0, 500)
}

/**
 * The schema for the SDK's tool listing, without the SDK's own validation: the JSON Schema is the
 * Zod schema's, and `validate` accepts anything, so the handler's own parse reports errors with a
 * stable code. A Standard Schema with JSON Schema (https://standardschema.dev), which the SDK accepts.
 */
export function advertised(schema: z.ZodType) {
  const std = schema['~standard'] as z.ZodType['~standard'] & { jsonSchema: unknown }
  return {
    '~standard': {
      version: 1 as const,
      vendor: 'academy-mcp',
      validate: (value: unknown) => ({ value }),
      jsonSchema: std.jsonSchema,
    },
  }
}

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

const VERSION = z
  .string()
  .regex(/^[0-9a-f]{16}$/, 'A curriculum version is 16 hexadecimal digits.')
  .describe('The curriculumVersion from an earlier result; a mismatch is reported as version-mismatch.')
const CONCEPT_ID = z
  .string()
  .max(80)
  .regex(/^[a-z0-9][a-z0-9-]*$/, 'A concept id is lowercase kebab-case.')
const MODULE_ID = z.string().max(80).regex(ID_PATTERN, 'A module id is lowercase kebab-case.')
const SECTION_ID = /^[a-z0-9][A-Za-z0-9._-]{0,99}$/

export const SearchInput = z
  .object({
    q: z.string().max(MAX_QUERY_LENGTH).optional().describe('Keywords; every word must match.'),
    kinds: z.array(z.enum(CATALOGUE_KINDS)).max(MAX_LIST).optional(),
    modules: z.array(MODULE_ID).max(MAX_LIST).optional(),
    technologies: z
      .array(
        z
          .string()
          .max(60)
          .regex(/^[A-Za-z0-9][A-Za-z0-9 .+#/-]*$/),
      )
      .max(MAX_LIST)
      .optional()
      .describe('For example "kafka" or "Spring Boot".'),
    difficulty: z.enum(DIFFICULTIES).optional(),
    level: z.number().int().min(1).max(5).optional().describe('Objective level, 1 (recognise) to 5 (lead).'),
    relevance: z.enum(RELEVANCE).optional().describe('Interview relevance.'),
    concept: CONCEPT_ID.optional().describe('Resources that serve this concept, and the concept itself.'),
    prerequisiteOf: CONCEPT_ID.optional().describe("Resources on this concept's prerequisites."),
    relatedTo: CONCEPT_ID.optional().describe('Resources on concepts related to this one.'),
    limit: z.number().int().min(1).max(MAX_LIMIT).optional().describe('Results per page; default 10, at most 25.'),
    cursor: z.string().max(40).optional().describe('nextCursor from the previous page of the same query.'),
    expectedCurriculumVersion: VERSION.optional(),
  })
  .strict()

export const ResourceInput = z
  .object({
    ref: z.string().max(200).regex(REF_PATTERN, 'A ref is kind:id, for example question:kafka-isr-basics.'),
    section: z
      .string()
      .regex(SECTION_ID, 'A section id is a short identifier such as prompt or segment.explain.')
      .optional()
      .describe('Only this section (an id from an earlier result).'),
    offset: z.number().int().min(0).max(10_000_000).optional().describe('With section: continue from nextOffset.'),
    maxChars: z.number().int().min(1).max(SECTION_MAX_CHARS).optional().describe('Characters per section.'),
    includeSpoilers: z
      .boolean()
      .default(false)
      .describe(
        'With section naming one spoiler section: return its text. After the learner has attempted the work, or when they ask for it.',
      ),
    expectedCurriculumVersion: VERSION.optional(),
  })
  .strict()

export const GuideInput = z.object({}).strict()

const ResultEntry = z.looseObject({
  ref: z.string(),
  kind: z.string(),
  title: z.string(),
  route: z.string(),
  url: z.string(),
  score: z.number(),
})
export const SearchOutput = z.object({
  curriculumVersion: z.string(),
  results: z.array(ResultEntry),
  nextCursor: z.string().optional(),
  total: z.number(),
  totalCapped: z.boolean(),
  truncated: z.boolean(),
  questionsExcluded: z.literal(true).optional(),
})

const SectionOut = z.looseObject({ id: z.string(), title: z.string(), kind: z.string(), text: z.string() })
const StubOut = z.looseObject({
  id: z.string(),
  title: z.string(),
  kind: z.string(),
  length: z.number(),
  withheld: z.literal(true),
})
export const ResourceOutput = z.object({
  curriculumVersion: z.string(),
  ref: z.string(),
  kind: z.string(),
  title: z.string(),
  route: z.string(),
  url: z.string(),
  public: z.array(SectionOut),
  spoiler: z.array(z.union([SectionOut, StubOut])),
  spoilerPolicy: z.string(),
  notice: z.string().optional(),
  truncation: z
    .object({ truncated: z.literal(true), limitBytes: z.number(), shortenedSections: z.array(z.string()) })
    .optional(),
})

export const GuideOutput = z.object({
  guideVersion: z.number(),
  format: z.literal('markdown'),
  privateLearnerToolsAvailable: z.boolean(),
  text: z.string(),
})

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

const dropUndefined = <T extends object>(value: T) =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined))

function fromCatalogueError(error: {
  code: string
  message: string
  expected?: string
  actual?: string
  ref?: string
}): ToolResult {
  const code: ToolErrorCode = error.code === 'invalid-query' ? 'invalid-input' : (error.code as ToolErrorCode)
  const { code: _code, message, ...extra } = error
  return toolError(code, message, dropUndefined(extra))
}

/** The result, or `output-too-large` when even the shortened form is over the budget. */
function capped(value: Record<string, unknown>): ToolResult {
  const bytes = wireSize(value)
  if (bytes > OUTPUT_MAX_BYTES)
    return toolError(
      'output-too-large',
      `The result is ${bytes} bytes, over ${OUTPUT_MAX_BYTES}; ask for less (a lower limit, one section, or maxChars).`,
    )
  return ok(value)
}

export async function searchCurriculum(site: Site, args: unknown): Promise<ToolResult> {
  const parsed = SearchInput.safeParse(args ?? {})
  if (!parsed.success) return toolError('invalid-input', describeIssues(parsed.error))
  const { expectedCurriculumVersion, ...rest } = parsed.data
  const query = dropUndefined({ ...rest, expectedVersion: expectedCurriculumVersion }) as CatalogueQuery
  const catalogue = await site.catalogue()
  let limit = query.limit ?? DEFAULT_LIMIT
  let shortened = false
  for (;;) {
    const page = searchCatalogue(catalogue, { ...query, limit })
    if ('error' in page) return fromCatalogueError(page.error)
    const value = {
      ...page,
      results: page.results.map((r) => ({ ...r, url: site.routeUrl(r.route) })),
      ...(shortened ? { truncated: true } : {}),
    }
    // Over the budget: the same page with fewer results. Its nextCursor continues where it stops.
    if (wireSize(value) <= OUTPUT_MAX_BYTES || page.results.length <= 1) return capped(value)
    limit = page.results.length - 1
    shortened = true
  }
}

export const SPOILER_POLICY =
  'Spoiler sections (hints, answers, model answers, solutions, debriefs) are stubs without text. Ask for one by ' +
  'section id with includeSpoilers: true only after the learner has attempted the work, or when they ask for it.'

export async function getResource(site: Site, args: unknown): Promise<ToolResult> {
  const parsed = ResourceInput.safeParse(args ?? {})
  if (!parsed.success) return toolError('invalid-input', describeIssues(parsed.error))
  const { ref, section, offset, maxChars, includeSpoilers, expectedCurriculumVersion } = parsed.data
  const catalogue = await site.catalogue()
  if (expectedCurriculumVersion !== undefined) {
    const version = checkCatalogueVersion(catalogue, expectedCurriculumVersion)
    if ('error' in version) return fromCatalogueError(version.error)
  }
  const looked = lookupEntries(catalogue, [ref])
  if ('error' in looked) return fromCatalogueError(looked.error)
  const entry = looked.found[0]
  if (!entry) return toolError('not-found', 'No such resource in this curriculum version.', { ref })
  const files = await site.resource(ref)
  const bounded = boundSections(
    { ref, public: files.public, spoiler: files.spoiler },
    dropUndefined({ section, offset, maxChars, includeSpoilers }),
  )
  if ('status' in bounded)
    return bounded.status === 'not-found'
      ? toolError('not-found', bounded.message, { ref: bounded.ref })
      : toolError('invalid-input', bounded.message)

  const value: Record<string, unknown> & { public: Section[]; spoiler: (Section | SectionStub)[] } = {
    curriculumVersion: catalogue.curriculumVersion,
    ref,
    kind: entry.kind,
    title: entry.title,
    route: entry.route,
    url: site.routeUrl(entry.route),
    public: bounded.public,
    spoiler: bounded.spoiler,
    spoilerPolicy: SPOILER_POLICY,
  }
  if (includeSpoilers && section === undefined)
    value.notice =
      'includeSpoilers applies only together with section naming one spoiler section; all spoilers are stubs.'
  if (section !== undefined && !includeSpoilers && bounded.spoiler.length && !bounded.public.length)
    value.notice =
      'That is a spoiler section: pass includeSpoilers: true to read it, once the learner has attempted the work or asked for it.'

  // Over the budget: later public sections become stubs to fetch by id, as boundSections does at its own limit.
  const shortened: string[] = []
  const size = () => wireSize(value)
  for (let i = value.public.length - 1; i >= 0 && size() > OUTPUT_MAX_BYTES - 200; i--) {
    const s = value.public[i]!
    if (!s.text) continue
    value.public[i] = {
      ...s,
      text: '',
      offset: 0,
      length: s.length ?? s.text.length,
      truncated: true,
      nextOffset: s.offset ?? 0,
    }
    shortened.unshift(s.id)
  }
  if (shortened.length)
    value.truncation = { truncated: true, limitBytes: OUTPUT_MAX_BYTES, shortenedSections: shortened }
  return capped(value)
}

/** `privateLearnerToolsAvailable`: whether this deployment can read learner data (learner.ts configured). */
export function getCoachingGuide(args: unknown, privateLearnerToolsAvailable = false): ToolResult {
  const parsed = GuideInput.safeParse(args ?? {})
  if (!parsed.success) return toolError('invalid-input', describeIssues(parsed.error))
  return ok({ guideVersion: GUIDE_VERSION, format: 'markdown', privateLearnerToolsAvailable, text: GUIDE_TEXT })
}

/** Runs a handler; a site failure becomes `upstream-error`, anything else `internal-error` (no details leak). */
export async function runTool(handler: () => Promise<ToolResult> | ToolResult): Promise<ToolResult> {
  try {
    return await handler()
  } catch (error) {
    if (error instanceof SiteError) return toolError('upstream-error', error.message)
    return toolError('internal-error', 'The tool failed unexpectedly.')
  }
}

// ---------------------------------------------------------------------------
// Definitions, for index.ts
// ---------------------------------------------------------------------------

/** Every tool only reads: the public curriculum from one fixed site, or the learner's own projection. */
export const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const

export const SERVER_INSTRUCTIONS =
  'Senior Backend Academy: public curriculum tools for coaching backend engineers. Call get_coaching_guide once ' +
  'before coaching, and call the private tools again before stating the learner’s current state. Search with search_curriculum, open a resource with get_resource, and always give the learner ' +
  'the url from the result. Spoiler sections stay hidden until the learner has attempted the work or asks for them. With the ' +
  'learner’s permission, read-only private tools (get_learner_context, get_progress_summary, get_priority_gaps, ' +
  'get_due_reviews, get_concept_evidence, get_daily_plan, get_recent_activity, get_project_progress) read the ' +
  'summary the learner shares from the Academy; check freshness.stale before relying on it, and never invent ' +
  'progress when status is sharing-off or no-context.'

/** Per-request inputs of a tool besides its arguments; set by index.ts from the verified identity. */
export interface ToolExtra {
  /** The caller's own learner data (learner.ts), bound to the verified token; undefined when not configured. */
  learner?: LearnerSource
  /** Whether this deployment can read learner data at all. */
  learnerConfigured?: boolean
  now?: () => number
}

export interface ToolDefinition {
  name: string
  title: string
  description: string
  input: z.ZodType
  output: z.ZodType
  annotations: typeof READ_ONLY & { title: string }
  run: (site: Site, args: unknown, extra?: ToolExtra) => Promise<ToolResult>
}

export const TOOLS: ToolDefinition[] = [
  {
    name: 'search_curriculum',
    title: 'Search the curriculum',
    description:
      'Keyword search over the Academy curriculum catalogue (concepts, lessons, primers, questions, exercises, ' +
      'designs, incidents, projects, visualizers, paths, specializations). Give q and/or filters; listing questions ' +
      'needs q, modules or concept. Returns at most 25 entries per page (default 10) with nextCursor, each with ref, title, ' +
      'summary, concepts, difficulty, minutes and a url to open it in the app. Never returns answers.',
    input: SearchInput,
    output: SearchOutput,
    annotations: { ...READ_ONLY, title: 'Search the curriculum' },
    run: (site, args) => runTool(() => searchCurriculum(site, args)),
  },
  {
    name: 'get_resource',
    title: 'Get a resource',
    description:
      'The sections of one resource by ref (from search_curriculum): public sections (statement, prompt, teaching) ' +
      'with text, spoiler sections (hints, answers, solutions) as stubs. Spoiler text only with section set to one ' +
      'spoiler section id and includeSpoilers: true, after the learner has attempted the work or asked for it. Sections are cut at ' +
      '4,000 characters; continue with section and offset. Includes the url to open the resource in the app.',
    input: ResourceInput,
    output: ResourceOutput,
    annotations: { ...READ_ONLY, title: 'Get a resource' },
    run: (site, args) => runTool(() => getResource(site, args)),
  },
  {
    name: 'get_coaching_guide',
    title: 'Get the coaching guide',
    description:
      'How the Academy teaches and how to coach with it: methodology, what evidence means (demonstrated, missing, ' +
      'weak; independent or assisted; self-assessed), how resources relate, recommended coaching behaviour, spoiler ' +
      'etiquette, the private learner tools and how to treat stale or missing data, and limitations. Read once ' +
      'before coaching. About 1,300 words of Markdown.',
    input: GuideInput,
    output: GuideOutput,
    annotations: { ...READ_ONLY, title: 'Get the coaching guide' },
    run: (_site, args, extra) => runTool(() => getCoachingGuide(args, extra?.learnerConfigured ?? false)),
  },
]
