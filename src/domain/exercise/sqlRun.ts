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
export interface SqlEngine {
  exec(sql: string, options?: { rowMode: 'array' }): Promise<EngineResult[]>
}

export interface SqlRunOutput {
  /** The last result set the statements produced, or null when none returned rows. */
  table: SqlTable | null
  /** Rows changed by the statements, when there is no result set to show. */
  affected?: number
  error?: { message: string; position?: number }
}

export interface SqlSubmitOutput extends SqlRunOutput {
  verdict: SqlVerdict
}

const OID = { int8: 20, int2: 21, int4: 23, float4: 700, float8: 701, date: 1082, timestamp: 1114, timestamptz: 1184, numeric: 1700 }
const NUMERIC = new Set([OID.int8, OID.int2, OID.int4, OID.float4, OID.float8, OID.numeric])
const pad = (n: number) => String(n).padStart(2, '0')

/** One canonical text per value, so that 200.50 and 200.5 or a bigint and an int compare equal. */
export function cellText(value: unknown, typeId: number): Cell {
  if (value === null || value === undefined) return null
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return String(value)
    const day = `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`
    if (typeId === OID.date) return day
    const time = `${pad(value.getUTCHours())}:${pad(value.getUTCMinutes())}:${pad(value.getUTCSeconds())}`
    return typeId === OID.timestamptz ? `${day} ${time}+00` : `${day} ${time}`
  }
  if (NUMERIC.has(typeId)) {
    const text = String(value)
    return /^-?\d+\.\d+$/.test(text) ? text.replace(/0+$/, '').replace(/\.$/, '') : text
  }
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function toTable(result: EngineResult): SqlTable {
  return {
    columns: result.fields.map((f) => f.name),
    rows: (result.rows as unknown[][]).map((row) => row.map((v, i) => cellText(v, result.fields[i]?.dataTypeID ?? 0))),
  }
}

const RESET = 'DROP SCHEMA IF EXISTS lab CASCADE; CREATE SCHEMA lab; SET search_path TO lab;'

function describeError(e: unknown): { message: string; position?: number } {
  const err = e as { message?: unknown; position?: unknown; hint?: unknown }
  const message = typeof err?.message === 'string' ? err.message : String(e)
  const hint = typeof err?.hint === 'string' ? ` Hint: ${err.hint}` : ''
  const position = Number(err?.position)
  return Number.isFinite(position) && position > 0 ? { message: message + hint, position } : { message: message + hint }
}

async function fresh(engine: SqlEngine, setup: string): Promise<void> {
  // A failed statement can leave an open transaction behind; end it before rebuilding the schema.
  await engine.exec('ROLLBACK').catch(() => undefined)
  await engine.exec(RESET)
  await engine.exec(setup)
}

/** Runs the statements on freshly loaded exercise data and returns what they produce. */
export async function runSql(engine: SqlEngine, setup: string, sql: string, check?: string): Promise<SqlRunOutput> {
  await fresh(engine, setup)
  if (!sql.trim()) return { table: null, error: { message: 'Nothing to run: the editor is empty.' } }
  let results: EngineResult[]
  try {
    results = await engine.exec(sql, { rowMode: 'array' })
    if (check) results = await engine.exec(check, { rowMode: 'array' })
  } catch (e) {
    return { table: null, error: describeError(e) }
  }
  const last = results.findLast((r) => r.fields.length > 0)
  if (last) return { table: toTable(last) }
  return { table: null, affected: results.reduce((sum, r) => sum + (r.affectedRows ?? 0), 0) }
}

/** Runs the learner's statements and the reference solution, each on fresh data, and compares the results. */
export async function submitSql(engine: SqlEngine, exercise: Pick<SqlExercise, 'setup' | 'solution' | 'ordered' | 'check'>, sql: string): Promise<SqlSubmitOutput> {
  const reference = await runSql(engine, exercise.setup, exercise.solution, exercise.check)
  if (!reference.table) throw new Error(`The reference solution did not produce a result: ${reference.error?.message ?? 'no result set'}`)
  const mine = await runSql(engine, exercise.setup, sql, exercise.check)
  if (mine.error) return { ...mine, verdict: { ok: false, message: 'Your statements failed with an error.' } }
  return { ...mine, verdict: compareTables(reference.table, mine.table, exercise.ordered) }
}

/** Wraps a single statement so that PostgreSQL reports the plan it actually ran. */
export function explainStatement(sql: string): string {
  const statement = sql.trim().replace(/;\s*$/, '')
  return /^explain\b/i.test(statement) ? statement : `EXPLAIN (ANALYZE, BUFFERS) ${statement}`
}
