/** Grading for Code Lab exercises. Pure: the engines that run the code live in the UI layer. */

export type Cell = string | null

export interface SqlTable {
  columns: string[]
  rows: Cell[][]
}

export interface SqlVerdict {
  ok: boolean
  /** One sentence for the learner. Says what differs without printing the expected rows. */
  message: string
}

const rowKey = (row: readonly Cell[]) => JSON.stringify(row)

/** Compares the learner's result with the reference result. Column names are not compared, only positions. */
export function compareTables(expected: SqlTable, actual: SqlTable | null, ordered: boolean): SqlVerdict {
  if (!actual) return { ok: false, message: 'Your statements returned no result set. End with the query that produces the answer.' }
  if (actual.columns.length !== expected.columns.length) {
    return { ok: false, message: `Expected ${expected.columns.length} column${expected.columns.length === 1 ? '' : 's'} (${expected.columns.join(', ')}), but your result has ${actual.columns.length}.` }
  }
  if (actual.rows.length !== expected.rows.length) {
    return { ok: false, message: `Expected ${expected.rows.length} row${expected.rows.length === 1 ? '' : 's'}, but your result has ${actual.rows.length}.` }
  }
  const want = expected.rows.map(rowKey)
  const got = actual.rows.map(rowKey)
  if (ordered) {
    const firstDiff = want.findIndex((w, i) => w !== got[i])
    if (firstDiff < 0) return { ok: true, message: 'Correct: your result matches the reference, row for row.' }
    const sameSet = [...want].sort().join('\n') === [...got].sort().join('\n')
    return { ok: false, message: sameSet ? `The rows are right but their order is not: row ${firstDiff + 1} is the first out of place.` : `Row ${firstDiff + 1} differs from the reference.` }
  }
  const remaining = new Map<string, number>()
  for (const w of want) remaining.set(w, (remaining.get(w) ?? 0) + 1)
  let wrong = 0
  for (const g of got) {
    const n = remaining.get(g) ?? 0
    if (n > 0) remaining.set(g, n - 1)
    else wrong += 1
  }
  if (!wrong) return { ok: true, message: 'Correct: your result matches the reference.' }
  return { ok: false, message: `${wrong} of your ${got.length} rows ${wrong === 1 ? 'does' : 'do'} not appear in the reference result.` }
}

export interface CaseResult {
  call: string
  ok: boolean
  /** `repr` of what the call returned, or the exception. */
  got: string
  expected: string
  example: boolean
}

export interface PythonRun {
  /** Set when the learner's code itself failed to load (syntax error, exception at import time). */
  error?: string
  stdout: string
  cases: CaseResult[]
}

export function pythonScore(run: PythonRun): { raw: number; correct: boolean; passed: number; total: number } {
  const total = run.cases.length
  const passed = run.cases.filter((c) => c.ok).length
  const correct = !run.error && total > 0 && passed === total
  return { raw: run.error || !total ? 0 : passed / total, correct, passed, total }
}

/**
 * The Python side of the runner. It receives the learner's source and the cases as JSON
 * and returns a JSON `PythonRun`. Kept here so the browser worker and the verification
 * script run exactly the same code.
 */
export const PYTHON_HARNESS = `
import contextlib, io, json, traceback

def raises(fn, exc_type=Exception):
    """True when calling fn raises exc_type."""
    try:
        fn()
    except exc_type:
        return True
    except BaseException:
        return False
    return False

def __run(source, test_setup, cases_json):
    cases = json.loads(cases_json)
    out = io.StringIO()
    ns = {'__name__': 'solution', 'raises': raises}
    try:
        with contextlib.redirect_stdout(out):
            exec(compile(source, 'solution.py', 'exec'), ns)
            if test_setup:
                exec(compile(test_setup, 'test_setup.py', 'exec'), ns)
    except BaseException as e:
        lines = traceback.format_exception(type(e), e, e.__traceback__)
        shown = [l for l in lines if 'File "<exec>"' not in l and 'harness' not in l]
        return json.dumps({'error': ''.join(shown).strip(), 'stdout': out.getvalue(), 'cases': []})
    results = []
    for c in cases:
        expected = c['expect']
        try:
            with contextlib.redirect_stdout(out):
                want = eval(c['expect'], ns)
                got = eval(c['call'], ns)
            ok = bool(got == want)
            shown = repr(got)
            expected = repr(want)
        except BaseException as e:
            ok = False
            shown = f'{type(e).__name__}: {e}'
        results.append({'call': c['call'], 'ok': ok, 'got': shown[:400], 'expected': expected[:400], 'example': bool(c.get('example'))})
    return json.dumps({'stdout': out.getvalue()[-4000:], 'cases': results})
`

/** Points removed for each failed submit before the one that passed, and the floor a solved exercise keeps. */
export const FAILED_SUBMIT_PENALTY = 0.15
export const SOLVED_FLOOR = 0.4

/**
 * Score of one sitting. Running code is free; only submits count.
 * Solved on the first submit scores 1. Revealing the solution scores 0.
 */
export function exerciseScore(outcome: { solved: boolean; failedSubmits: number }): number {
  if (!outcome.solved) return 0
  return Math.max(SOLVED_FLOOR, Math.round((1 - FAILED_SUBMIT_PENALTY * outcome.failedSubmits) * 100) / 100)
}
