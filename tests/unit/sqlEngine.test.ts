// @vitest-environment node
/**
 * SQL grading against the real engine (PGlite in Node). Each test is a false pass or a leak
 * between runs that the earlier implementation allowed, or a behaviour of the driver that
 * grading depends on.
 */
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { runSql, submitSql, type SqlEngine } from '@/domain/exercise/sqlRun'

let db: PGlite
let engine: SqlEngine

beforeAll(async () => {
  db = await PGlite.create()
  engine = db as unknown as SqlEngine
}, 120_000)
afterAll(async () => db.close())

const SETUP = `
CREATE TABLE events (id int PRIMARY KEY, at timestamp, at_tz timestamptz, amount numeric(10,2), ok boolean, doc jsonb, tags text[]);
INSERT INTO events VALUES
  (1, '2026-03-01 10:00:00.25', '2026-03-01 10:00:00.25+02', 10.50, true, '{"b": 1, "a": 2}', '{x,y}'),
  (2, '2026-03-01 10:00:00.75', '2026-03-01 10:00:00.75+02', 7.00, false, '{"a": 3}', '{}'),
  (3, NULL, NULL, NULL, NULL, NULL, NULL);
`

describe('SQL values as the engine returns them', () => {
  it('keeps fractional seconds and does not shift timestamps by the local time zone', async () => {
    const r = await runSql(engine, SETUP, 'SELECT at, at_tz FROM events ORDER BY id')
    expect(r.table?.rows).toEqual([
      ['2026-03-01 10:00:00.25', '2026-03-01 08:00:00.25+00'],
      ['2026-03-01 10:00:00.75', '2026-03-01 08:00:00.75+00'],
      [null, null],
    ])
  })

  it('does not let a query that truncates timestamps pass', async () => {
    const ex = { setup: SETUP, solution: 'SELECT id, at FROM events WHERE id < 3', ordered: false }
    const v = await submitSql(engine, ex, "SELECT id, date_trunc('second', at) FROM events WHERE id < 3")
    expect(v.verdict.ok).toBe(false)
  })

  it('treats equal numbers, booleans and JSON as equal and NULL as NULL', async () => {
    const r = await runSql(engine, SETUP, 'SELECT amount, ok, doc, tags, amount::float8 FROM events ORDER BY id')
    expect(r.table?.rows).toEqual([
      ['10.5', 'true', '{"a":2,"b":1}', '["x","y"]', '10.5'],
      ['7', 'false', '{"a":3}', '[]', '7'],
      [null, null, null, null, null],
    ])
  })

  it('accepts an equivalent query that spells the value differently', async () => {
    const ex = { setup: SETUP, solution: 'SELECT id, amount FROM events WHERE ok', ordered: false }
    expect((await submitSql(engine, ex, 'SELECT id, amount * 1.000 FROM events WHERE ok = true')).verdict.ok).toBe(true)
  })

  it('counts duplicate rows', async () => {
    const ex = { setup: SETUP, solution: 'SELECT ok FROM events WHERE ok IS NOT NULL', ordered: false }
    expect((await submitSql(engine, ex, 'SELECT ok FROM events WHERE ok IS NOT NULL UNION ALL SELECT true')).verdict.ok).toBe(false)
  })
})

describe('isolation between runs', () => {
  it('does not carry settings, temporary tables or other schemas into the next run', async () => {
    await runSql(engine, SETUP, "SET TimeZone TO 'Asia/Tokyo'; SET extra_float_digits TO -10; SET search_path TO public; CREATE TEMP TABLE scratch (x int); CREATE TABLE public.leak (x int); CREATE SCHEMA evil; CREATE TABLE evil.t (x int); PREPARE p AS SELECT 1")
    const r = await runSql(
      engine,
      SETUP,
      "SELECT current_setting('TimeZone'), current_setting('extra_float_digits'), current_setting('search_path'), (SELECT count(*) FROM pg_namespace WHERE nspname = 'evil'), to_regclass('public.leak') IS NULL, to_regclass('pg_temp.scratch') IS NULL, (SELECT count(*) FROM pg_prepared_statements)",
    )
    expect(r.table?.rows).toEqual([['UTC', '1', 'lab', '0', 'true', 'true', '0']])
  })

  it('ends a transaction the learner left open, so it does not swallow the next run', async () => {
    await runSql(engine, SETUP, 'BEGIN; UPDATE events SET amount = 0')
    const r = await runSql(engine, SETUP, 'SELECT sum(amount) FROM events')
    expect(r.table?.rows).toEqual([['17.5']])
  })

  it('removes an event trigger that would break the reset', async () => {
    await runSql(
      engine,
      SETUP,
      "CREATE FUNCTION public.no_drop() RETURNS event_trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'no'; END $$; CREATE EVENT TRIGGER stop_drops ON sql_drop EXECUTE FUNCTION public.no_drop()",
    )
    const r = await runSql(engine, SETUP, 'SELECT count(*) FROM events')
    expect(r.error).toBeUndefined()
    expect(r.table?.rows).toEqual([['3']])
  })

  it('grades a learner run against a reference computed on clean data', async () => {
    const ex = { setup: SETUP, solution: 'SELECT count(*) FROM events', ordered: false }
    // A learner who deletes rows in one submit must not change what the next submit is graded against.
    await submitSql(engine, ex, 'DELETE FROM events; SELECT count(*) FROM events')
    expect((await submitSql(engine, ex, 'SELECT 3::bigint')).verdict.ok).toBe(true)
  })
})

describe('several data sets', () => {
  const ex = {
    setup: SETUP,
    solution: 'SELECT id FROM events WHERE amount > 8',
    ordered: false,
    datasets: [{ label: 'amounts around the threshold', setup: SETUP.replace('7.00', '8.01') }],
  }

  it('rejects a hard-coded answer that only fits the visible data', async () => {
    const v = await submitSql(engine, ex, 'SELECT 1')
    expect(v.verdict.ok).toBe(false)
    expect(v.verdict.message).toMatch(/another data set \(amounts around the threshold\)/)
    // What is shown is the run on the visible data.
    expect(v.table?.rows).toEqual([['1']])
  })

  it('passes a correct query on every data set', async () => {
    expect((await submitSql(engine, ex, 'SELECT id FROM events WHERE amount > 8.00')).verdict.ok).toBe(true)
  })
})
