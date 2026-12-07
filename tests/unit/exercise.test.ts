import { beforeAll, describe, expect, it } from 'vitest'
import type { ContentIndex } from '@/content/repository'
import { compareTables, exerciseScore, pythonScore, type SqlTable } from '@/domain/exercise/grade'
import { canonicalCell, explainStatement, OID, parseArrayLiteral } from '@/domain/exercise/sqlRun'
import { derive } from '@/domain/replay'
import { subtopicKey } from '@/content/curriculum'
import { makeAttempt, T0, testContent } from '../helpers'

const table = (rows: (string | null)[][], columns = ['id', 'name']): SqlTable => ({ columns, rows })

describe('SQL result comparison', () => {
  const expected = table([
    ['1', 'a'],
    ['2', 'b'],
    ['2', 'b'],
  ])

  it('passes an identical result and ignores column names', () => {
    expect(compareTables(expected, table(expected.rows, ['x', 'y']), true).ok).toBe(true)
  })

  it('reports no result set, a wrong column count and a wrong row count', () => {
    expect(compareTables(expected, null, true)).toMatchObject({ ok: false, message: expect.stringContaining('no result set') })
    expect(compareTables(expected, table([['1']], ['id']), true).message).toContain('Expected 2 columns (id, name)')
    expect(compareTables(expected, table([['1', 'a']]), true).message).toContain('Expected 3 rows, but your result has 1')
  })

  it('tells a wrong order from wrong rows when the order is prescribed', () => {
    const shuffled = table([
      ['2', 'b'],
      ['1', 'a'],
      ['2', 'b'],
    ])
    expect(compareTables(expected, shuffled, true)).toMatchObject({ ok: false, message: expect.stringContaining('order') })
    expect(compareTables(expected, shuffled, false).ok).toBe(true)
    const wrong = table([
      ['1', 'a'],
      ['2', 'b'],
      ['3', 'c'],
    ])
    expect(compareTables(expected, wrong, true).message).toBe('Row 3 differs from the reference.')
  })

  it('compares unordered results as multisets, so duplicates count', () => {
    const once = table([
      ['1', 'a'],
      ['1', 'a'],
      ['2', 'b'],
    ])
    expect(compareTables(expected, once, false)).toMatchObject({ ok: false, message: expect.stringContaining('1 of your 3 rows does not appear') })
  })

  it('treats NULL as a value of its own', () => {
    expect(compareTables(table([['1', null]]), table([['1', 'null']]), true).ok).toBe(false)
  })
})

describe('cell normalisation (from PostgreSQL text output)', () => {
  it('gives equal numbers one text form, without converting them to floats', () => {
    expect(canonicalCell('200.50', OID.numeric)).toBe('200.5')
    expect(canonicalCell('7.00', OID.numeric)).toBe('7')
    expect(canonicalCell('7', OID.int8)).toBe('7')
    expect(canonicalCell('12345678901234567890.10', OID.numeric)).toBe('12345678901234567890.1')
    expect(canonicalCell('1e+20', OID.float8)).toBe('1e+20')
    expect(canonicalCell('0.30000000000000004', OID.float8)).not.toBe(canonicalCell('0.3', OID.numeric))
  })

  it('keeps fractional seconds and shows timestamptz in UTC', () => {
    expect(canonicalCell('2026-01-05 09:30:00.1', OID.timestamp)).not.toBe(canonicalCell('2026-01-05 09:30:00.9', OID.timestamp))
    expect(canonicalCell('2026-01-05', OID.date)).toBe('2026-01-05')
    expect(canonicalCell('2026-01-05 11:30:00.25+02', OID.timestamptz)).toBe('2026-01-05 09:30:00.25+00')
    expect(canonicalCell('2026-01-05 04:00:00-05:30', OID.timestamptz)).toBe('2026-01-05 09:30:00+00')
    expect(canonicalCell('2026-01-01 00:30:00+01', OID.timestamptz)).toBe('2025-12-31 23:30:00+00')
  })

  it('keeps text, booleans, JSON and NULL apart', () => {
    expect(canonicalCell('007', 25)).toBe('007')
    expect(canonicalCell('t', OID.bool)).toBe('true')
    expect(canonicalCell('f', OID.bool)).toBe('false')
    expect(canonicalCell('{"b": 1, "a": [1, 2]}', OID.jsonb)).toBe('{"a":[1,2],"b":1}')
    expect(canonicalCell('{"b":1,"a":[1,2]}', OID.json)).toBe(canonicalCell('{"a": [1, 2], "b": 1}', OID.jsonb))
    expect(canonicalCell(null, 25)).toBeNull()
    expect(canonicalCell('NULL', 25)).toBe('NULL')
  })

  it('normalises array elements by their element type', () => {
    const arrays = new Map([[1231, OID.numeric], [1009, 25]])
    expect(canonicalCell('{1.50,2}', 1231, arrays)).toBe(canonicalCell('{1.5,2.0}', 1231, arrays))
    expect(canonicalCell('{a,"b c",NULL,"NULL"}', 1009, arrays)).toBe('["a","b c",null,"NULL"]')
    expect(parseArrayLiteral('{{1,2},{3,4}}')).toEqual([['1', '2'], ['3', '4']])
    expect(parseArrayLiteral('{"a\\"b"}')).toEqual(['a"b'])
    expect(parseArrayLiteral('{1,2')).toBeNull()
  })
})

describe('explain', () => {
  it('wraps one statement and leaves an existing EXPLAIN alone', () => {
    expect(explainStatement('SELECT 1;\n')).toBe('EXPLAIN (ANALYZE, BUFFERS) SELECT 1')
    expect(explainStatement('explain select 1')).toBe('explain select 1')
  })
})

describe('exercise scoring', () => {
  it('scores a sitting by the submits it took', () => {
    expect(exerciseScore({ solved: true, failedSubmits: 0 })).toBe(1)
    expect(exerciseScore({ solved: true, failedSubmits: 2 })).toBe(0.7)
    expect(exerciseScore({ solved: true, failedSubmits: 20 })).toBe(0.4)
    expect(exerciseScore({ solved: false, failedSubmits: 0 })).toBe(0)
  })

  it('needs every Python case to pass and no load error', () => {
    const c = (ok: boolean) => ({ call: 'f()', ok, got: '1', expected: '1', example: false })
    expect(pythonScore({ stdout: '', cases: [c(true), c(true)] })).toMatchObject({ correct: true, raw: 1 })
    expect(pythonScore({ stdout: '', cases: [c(true), c(false)] })).toMatchObject({ correct: false, raw: 0.5, passed: 1, total: 2 })
    expect(pythonScore({ stdout: '', error: 'SyntaxError', cases: [] })).toMatchObject({ correct: false, raw: 0 })
    expect(pythonScore({ stdout: '', cases: [] }).correct).toBe(false)
  })
})

describe('exercises in the content bank', () => {
  let content: ContentIndex
  beforeAll(async () => {
    content = await testContent()
  })

  it('have unique ids that do not collide with other items', () => {
    const ids = content.exercises.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.some((id) => content.questionById.has(id) || content.designById.has(id) || content.incidentById.has(id))).toBe(false)
    expect(content.exercises.filter((e) => e.kind === 'sql').length).toBeGreaterThanOrEqual(12)
    expect(content.exercises.filter((e) => e.kind === 'python').length).toBeGreaterThanOrEqual(12)
  })

  it('count toward the mastery of their subtopic', () => {
    const e = content.exercises[0]!
    const attempt = makeAttempt({ itemId: e.id, itemKind: 'exercise', itemRev: e.rev, module: e.module, subtopic: e.subtopic, difficulty: e.difficulty, mode: 'code' })
    const before = derive(content, [], undefined, T0).mastery.subtopics.get(subtopicKey(e.module, e.subtopic))!
    const after = derive(content, [attempt], undefined, T0).mastery.subtopics.get(subtopicKey(e.module, e.subtopic))!
    expect(before.itemsTotal).toBe(after.itemsTotal)
    expect(after.itemsAttempted).toBe(before.itemsAttempted + 1)
    expect(after.mastery).toBeGreaterThan(before.mastery)
  })
})
