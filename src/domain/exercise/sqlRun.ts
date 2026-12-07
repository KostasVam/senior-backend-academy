/**
 * Runs SQL exercises against a PostgreSQL engine. The engine is passed in, so the
 * browser worker and the content verification script share this code.
 */
import type { SqlExercise } from '../content/exercise'
import { compareTables, type Cell, type SqlTable, type SqlVerdict } from './grade'

interface EngineField {
  name: string
  dataTypeID: number
}
interface EngineResult {
  rows: unknown[]
  fields: EngineField[]
  affectedRows?: number
}
type Parsers = Record<number, (text: string) => unknown>
export interface SqlEngine {
  exec(sql: string, options?: { rowMode: 'array'; parsers?: Parsers }): Promise<EngineResult[]>
}

export interface SqlRunOutput {
  /** The last result set the statements produced, or null when none returned rows. */
  table: SqlTable | null
  /** Set when only the first rows of `table` were kept: the full row count. */
  totalRows?: number
  /** Rows changed by the statements, when there is no result set to show. */
  affected?: number
  error?: { message: string; position?: number }
}

export interface SqlSubmitOutput extends SqlRunOutput {
  verdict: SqlVerdict
}

/** Thrown when the database cannot be returned to a clean state; the engine must be restarted. */
export class ResetFailed extends Error {
  constructor(cause: unknown) {
    super(`The practice database could not be reset (${cause instanceof Error ? cause.message : String(cause)}). The engine will restart.`)
    this.name = 'ResetFailed'
  }
}

export const OID = {
  bool: 16,
  int8: 20,
  int2: 21,
  int4: 23,
  oid: 26,
  json: 114,
  float4: 700,
  float8: 701,
  date: 1082,
  timestamp: 1114,
  timestamptz: 1184,
  numeric: 1700,
  jsonb: 3802,
} as const
const NUMERIC: ReadonlySet<number> = new Set([OID.int8, OID.int2, OID.int4, OID.oid, OID.float4, OID.float8, OID.numeric])

/** Removes trailing zeros from a plain decimal, so 200.50 and 200.5, or 2 and 2.0, compare equal. */
function canonicalNumber(text: string): string {
  return /^-?\d+\.\d*$/.test(text) ? text.replace(/0+$/, '').replace(/\.$/, '') : text
}

/** JSON with object keys sorted, so json and jsonb, or two key orders, compare equal. */
function canonicalJson(text: string): string {
  const sort = (value: unknown): unknown =>
    Array.isArray(value) ? value.map(sort) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => [k, sort(v)])) : value
  try {
    return JSON.stringify(sort(JSON.parse(text)))
  } catch {
    return text
  }
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0')

/**
 * `timestamptz` text in UTC. PostgreSQL prints it in the session's time zone, so the same
 * instant can print differently; the fraction is kept as text, never rounded.
 */
function canonicalTimestamptz(text: string): string {
  const m = /^(\d{4,})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)(\.\d+)?([+-])(\d\d)(?::(\d\d))?(?::(\d\d))?$/.exec(text)
  if (!m) return text
  const [, y, mo, d, h, mi, s, frac = '', sign, oh, om = '0', os = '0'] = m
  const offset = (sign === '-' ? -1 : 1) * (Number(oh) * 3600 + Number(om) * 60 + Number(os))
  const utc = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s)) - offset * 1000)
  if (Number.isNaN(utc.getTime())) return text
  return `${pad(utc.getUTCFullYear(), 4)}-${pad(utc.getUTCMonth() + 1)}-${pad(utc.getUTCDate())} ${pad(utc.getUTCHours())}:${pad(utc.getUTCMinutes())}:${pad(utc.getUTCSeconds())}${frac}+00`
}

/**
 * Splits a one- or more-dimensional PostgreSQL array literal (`{1,"a b",NULL,{2,3}}`).
 * Returns null for a literal it does not understand, which is then compared as text.
 */
export function parseArrayLiteral(text: string): unknown[] | null {
  let i = 0
  const parse = (): unknown[] | null => {
    if (text[i] !== '{') return null
    i += 1
    const items: unknown[] = []
    if (text[i] === '}') {
      i += 1
      return items
    }
    for (;;) {
      if (text[i] === '{') {
        const inner = parse()
        if (!inner) return null
        items.push(inner)
      } else if (text[i] === '"') {
        i += 1
        let value = ''
        while (i < text.length && text[i] !== '"') {
          if (text[i] === '\\') i += 1
          value += text[i] ?? ''
          i += 1
        }
        if (text[i] !== '"') return null
        i += 1
        items.push(value)
      } else {
        let value = ''
        while (i < text.length && text[i] !== ',' && text[i] !== '}') value += text[i++]
        items.push(value === 'NULL' ? null : value)
      }
      if (text[i] === ',') i += 1
      else if (text[i] === '}') {
        i += 1
        return items
      } else return null
    }
  }
  if (text.startsWith('[')) {
    // Arrays with explicit bounds ("[0:1]={1,2}") are compared as text.
    return null
  }
  const result = parse()
  return result && i === text.length ? result : null
}

/** Element type of each array type, from the engine's catalog. */
export type ArrayElements = ReadonlyMap<number, number>

/**
 * One canonical text per value, from PostgreSQL's own text output. Values are never
 * converted to JavaScript numbers or dates, so precision and fractional seconds survive.
 */
export function canonicalCell(text: string | null, typeId: number, arrays: ArrayElements = new Map()): Cell {
  if (text === null) return null
  if (typeId === OID.bool) return text === 't' ? 'true' : text === 'f' ? 'false' : text
  if (NUMERIC.has(typeId)) return canonicalNumber(text)
  if (typeId === OID.timestamptz) return canonicalTimestamptz(text)
  if (typeId === OID.json || typeId === OID.jsonb) return canonicalJson(text)
  const element = arrays.get(typeId)
  if (element !== undefined) {
    const items = parseArrayLiteral(text)
    if (!items) return text
    const walk = (value: unknown): unknown => (Array.isArray(value) ? value.map(walk) : canonicalCell(value as string | null, element, arrays))
    return JSON.stringify(items.map(walk))
  }
  return text
}

interface TypeInfo {
  parsers: Parsers
  arrays: ArrayElements
}
const typeInfo = new WeakMap<SqlEngine, Promise<TypeInfo>>()

/** Asks the engine for every type, once, so that all values come back as PostgreSQL's text. */
function types(engine: SqlEngine): Promise<TypeInfo> {
  let info = typeInfo.get(engine)
  if (!info) {
    info = engine.exec('SELECT oid::int, typelem::int FROM pg_catalog.pg_type', { rowMode: 'array' }).then((results) => {
      const rows = (results[0]?.rows ?? []) as [number, number][]
      const identity = (value: string) => value
      return {
        parsers: Object.fromEntries(rows.map(([oid]) => [oid, identity])),
        arrays: new Map(rows.filter(([, elem]) => elem > 0).map(([oid, elem]) => [oid, elem])),
      }
    })
    typeInfo.set(engine, info)
  }
  return info
}

function toTable(result: EngineResult, arrays: ArrayElements): SqlTable {
  return {
    columns: result.fields.map((f) => f.name),
    rows: (result.rows as unknown[][]).map((row) => row.map((v, i) => canonicalCell(v === null || v === undefined ? null : String(v), result.fields[i]?.dataTypeID ?? 0, arrays))),
  }
}

/**
 * Returns the session to a known state before every run, so nothing one run does reaches the
 * next one, and in particular the reference run that grades it:
 * - `DISCARD ALL` (sent first, on its own) drops temporary tables, prepared statements, cursors and advisory locks,
 *   and resets every setting, including a changed `search_path` or `TimeZone`;
 * - every schema other than PostgreSQL's own is dropped, with event triggers first, so
 *   objects created in `public` or in a new schema are gone;
 * - the settings that change how values print are fixed.
 * Deliberate changes to PostgreSQL's own catalog are not undone; "Restart engine" does that.
 */
export const RESET_SQL = [
  `DO $reset$ DECLARE r record; BEGIN
  FOR r IN SELECT evtname FROM pg_catalog.pg_event_trigger LOOP EXECUTE format('DROP EVENT TRIGGER %I', r.evtname); END LOOP;
  FOR r IN SELECT nspname FROM pg_catalog.pg_namespace WHERE nspname <> 'information_schema' AND nspname NOT LIKE 'pg\\_%' LOOP EXECUTE format('DROP SCHEMA %I CASCADE', r.nspname); END LOOP;
END $reset$`,
  'CREATE SCHEMA public',
  'CREATE SCHEMA lab',
  'SET search_path TO lab',
  "SET TimeZone TO 'UTC'",
  "SET DateStyle TO 'ISO, MDY'",
  "SET IntervalStyle TO 'postgres'",
  'SET extra_float_digits TO 1',
  "SET bytea_output TO 'hex'",
].join(';\n')

function describeError(e: unknown): { message: string; position?: number } {
  const err = e as { message?: unknown; position?: unknown; hint?: unknown }
  const message = typeof err?.message === 'string' ? err.message : String(e)
  const hint = typeof err?.hint === 'string' ? ` Hint: ${err.hint}` : ''
  const position = Number(err?.position)
  return Number.isFinite(position) && position > 0 ? { message: message + hint, position } : { message: message + hint }
}

async function fresh(engine: SqlEngine, setup: string): Promise<void> {
  try {
    // A failed statement can leave an open transaction behind; end it before resetting.
    await engine.exec('ROLLBACK').catch(() => undefined)
    // Alone: several statements in one call form an implicit transaction, and DISCARD ALL cannot run in one.
    await engine.exec('DISCARD ALL')
    await engine.exec(RESET_SQL)
  } catch (error) {
    throw new ResetFailed(error)
  }
  await engine.exec(setup)
}

/** Runs the statements on freshly loaded exercise data and returns what they produce. */
export async function runSql(engine: SqlEngine, setup: string, sql: string, check?: string): Promise<SqlRunOutput> {
  const { parsers, arrays } = await types(engine)
  await fresh(engine, setup)
  if (!sql.trim()) return { table: null, error: { message: 'Nothing to run: the editor is empty.' } }
  let results: EngineResult[]
  try {
    results = await engine.exec(sql, { rowMode: 'array', parsers })
    if (check) {
      // The check reads the final state, whatever the learner's statements did to the session.
      await engine.exec('ROLLBACK').catch(() => undefined)
      await engine.exec("SET search_path TO lab; SET TimeZone TO 'UTC'; SET DateStyle TO 'ISO, MDY'; SET extra_float_digits TO 1")
      results = await engine.exec(check, { rowMode: 'array', parsers })
    }
  } catch (e) {
    return { table: null, error: describeError(e) }
  }
  const last = results.findLast((r) => r.fields.length > 0)
  if (last) return { table: toTable(last, arrays) }
  return { table: null, affected: results.reduce((sum, r) => sum + (r.affectedRows ?? 0), 0) }
}

type Gradable = Pick<SqlExercise, 'setup' | 'solution' | 'ordered' | 'check'> & { datasets?: SqlExercise['datasets'] | undefined }

/**
 * Runs the reference solution and the learner's statements on every data set, each on fresh
 * data, and compares the results. The output shown is the run on the visible data set.
 */
export async function submitSql(engine: SqlEngine, exercise: Gradable, sql: string): Promise<SqlSubmitOutput> {
  const sets = [{ label: 'the example data', setup: exercise.setup, visible: true }, ...(exercise.datasets ?? []).map((d) => ({ ...d, visible: false }))]
  let shown: SqlRunOutput | undefined
  for (const set of sets) {
    const reference = await runSql(engine, set.setup, exercise.solution, exercise.check)
    if (!reference.table) throw new Error(`The reference solution did not produce a result on ${set.label}: ${reference.error?.message ?? 'no result set'}`)
    const mine = await runSql(engine, set.setup, sql, exercise.check)
    shown ??= mine
    if (mine.error) {
      return { ...shown, verdict: { ok: false, message: set.visible ? 'Your statements failed with an error.' : `Your statements failed with an error on another data set (${set.label}): ${mine.error.message}` } }
    }
    const verdict = compareTables(reference.table, mine.table, exercise.ordered)
    if (!verdict.ok) {
      return { ...shown, verdict: set.visible ? verdict : { ok: false, message: `Right on the example data, but not on another data set (${set.label}): ${verdict.message}` } }
    }
  }
  return { ...(shown as SqlRunOutput), verdict: { ok: true, message: sets.length > 1 ? `Correct: your result matches the reference on all ${sets.length} data sets.` : 'Correct: your result matches the reference.' } }
}

/** Keeps the first `max` rows for display. Grading has already seen every row. */
export function capRows<T extends SqlRunOutput>(output: T, max: number): T {
  if (!output.table || output.table.rows.length <= max) return output
  return { ...output, table: { ...output.table, rows: output.table.rows.slice(0, max) }, totalRows: output.table.rows.length }
}

/** Wraps a single statement so that PostgreSQL reports the plan it actually ran. */
export function explainStatement(sql: string): string {
  const statement = sql.trim().replace(/;\s*$/, '')
  return /^explain\b/i.test(statement) ? statement : `EXPLAIN (ANALYZE, BUFFERS) ${statement}`
}
