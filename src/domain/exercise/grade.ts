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
  /** Why a value that prints the same still failed, for example a list where a tuple is expected. */
  note?: string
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

/** Characters of printed output kept per run; the rest is counted, not stored. */
export const PYTHON_OUTPUT_LIMIT = 8000

/**
 * The Python side of the runner. It receives the learner's source and the cases as JSON
 * and returns a JSON `PythonRun`. Kept here so the browser worker and the verification
 * script run exactly the same code.
 *
 * What it guards against, so that a mistake cannot pass by accident:
 * - Expectations are Python literals, parsed with `ast.literal_eval` before any learner
 *   code runs, so learner names cannot change them.
 * - Comparison is strict about types and never calls a method of a learner-defined class:
 *   a list is not a tuple, 1 is not True, and an object whose `__eq__` always says yes
 *   does not pass. Floats compare with a relative tolerance of 1e-9.
 * - The harness keeps its own references to the functions it uses, and `raises` is
 *   resolved before the learner's names, so redefining or patching them has no effect
 *   on grading.
 * - Each run starts from the same state: builtins, standard streams, trace hooks, the
 *   recursion limit and the set of imported modules are restored first.
 * - Output is capped as it is written, not after.
 *
 * It is not tamper-proof: learner code runs in the same interpreter and could reach the
 * harness deliberately. This is a self-study tool; the point is that honest mistakes fail.
 */
export const PYTHON_HARNESS = `
import ast, builtins, contextlib, io, json, math, reprlib, sys, traceback

_type, _len, _all, _zip, _str, _bool = type, len, all, zip, str, bool
_list, _min, _max, _enumerate = list, min, max, enumerate
_isclose, _literal_eval, _dumps, _loads = math.isclose, ast.literal_eval, json.dumps, json.loads
_format_exception, _compile, _exec, _eval = traceback.format_exception, compile, exec, eval
_BUILTINS = dict(builtins.__dict__)
_STDOUT, _STDERR = sys.stdout, sys.stderr
_RECURSION = sys.getrecursionlimit()
_SCALARS = (int, str, bytes, bool, type(None), complex)
_OUTPUT_LIMIT = ${PYTHON_OUTPUT_LIMIT}
_NL = chr(10)

_shown = reprlib.Repr()
_shown.maxstring = 300
_shown.maxother = 300
_shown.maxlist = _shown.maxtuple = _shown.maxdict = _shown.maxset = _shown.maxfrozenset = 30
_shown.maxlevel = 6

def _show(value):
    try:
        return _str(_shown.repr(value))[:400]
    except BaseException as e:
        return '<value whose repr() raised ' + _type(e).__name__ + '>'

class _CappedOutput(io.TextIOBase):
    """Keeps the first characters written and counts the rest."""
    def __init__(self, limit):
        self.limit, self.size, self.dropped, self.parts = limit, 0, 0, []
    def writable(self):
        return True
    def write(self, s):
        if _type(s) is not str:
            raise TypeError('write() argument must be str, not ' + _type(s).__name__)
        room = self.limit - self.size
        if room > 0:
            piece = s[:room]
            self.parts.append(piece)
            self.size += _len(piece)
        self.dropped += _len(s) - _min(_len(s), _max(room, 0))
        return _len(s)
    def text(self):
        text = ''.join(self.parts)
        if self.dropped:
            text += _NL + '... ' + _str(self.dropped) + ' more characters of output were not kept.'
        return text

def raises(fn, exc_type=Exception):
    """True when calling fn raises exc_type."""
    try:
        fn()
    except exc_type:
        return True
    except BaseException:
        return False
    return False

def _plain_key(x):
    t = _type(x)
    if t in _SCALARS or t is float:
        return True
    if t is tuple or t is frozenset:
        return _all(_plain_key(e) for e in x)
    return False

def _same(want, got):
    """Equality on the expected value's terms: exact builtin types all the way down."""
    t = _type(want)
    if _type(got) is not t:
        return False
    if t is float:
        if want != want:
            return got != got
        return _isclose(got, want, rel_tol=1e-9, abs_tol=1e-12)
    if t in _SCALARS:
        return want == got
    if t is list or t is tuple:
        return _len(got) == _len(want) and _all(_same(w, g) for w, g in _zip(want, got))
    if t is dict:
        if _len(got) != _len(want) or not _all(_plain_key(k) for k in got):
            return False
        return _all(k in got and _same(w, got[k]) for k, w in want.items())
    if t is set or t is frozenset:
        return _len(got) == _len(want) and _all(_plain_key(e) for e in got) and got == want
    return False

def _why(want, got):
    tw, tg = _type(want), _type(got)
    if tw is not tg:
        return 'returned a ' + tg.__name__ + ' where a ' + tw.__name__ + ' is expected'
    if (tw is list or tw is tuple) and _len(want) == _len(got):
        for i, (w, g) in _enumerate(_zip(want, got)):
            if not _same(w, g):
                inner = _why(w, g)
                return 'item ' + _str(i) + ': ' + inner if inner else ''
    return ''

def _restore():
    current = builtins.__dict__
    for name in _list(current):
        if name not in _BUILTINS:
            del current[name]
    current.update(_BUILTINS)
    sys.stdout, sys.stderr = _STDOUT, _STDERR
    sys.settrace(None)
    sys.setprofile(None)
    sys.setrecursionlimit(_RECURSION)

def _forget_imports(before):
    """Drops modules the learner's code imported, so a patched copy does not outlive the run.
    The engine's own modules are kept: removing them could break the runtime."""
    for name in _list(sys.modules):
        if name not in before and not name.startswith(('pyodide', '_pyodide', 'js', 'micropip')):
            del sys.modules[name]

def __run(source, test_setup, cases_json):
    _restore()
    before = frozenset(sys.modules)
    try:
        return _graded(source, test_setup, cases_json)
    finally:
        _forget_imports(before)

def _graded(source, test_setup, cases_json):
    cases = _loads(cases_json)
    # Expectations are parsed first, by trusted code, before the learner's code exists.
    wanted = []
    for c in cases:
        try:
            wanted.append(_literal_eval(c['expect']))
        except BaseException as e:
            return _dumps({'error': 'Exercise error: the expectation ' + c['expect'] + ' is not a Python literal (' + _type(e).__name__ + ').', 'stdout': '', 'cases': []})
    out = _CappedOutput(_OUTPUT_LIMIT)
    # The learner's module namespace. Test setups run in it too, and calls share it, so a
    # sequence of calls on one object (an intentional stateful test) keeps its state.
    ns = {'__name__': 'solution', 'raises': raises}
    try:
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            _exec(_compile(source, 'solution.py', 'exec'), ns)
            if test_setup:
                _exec(_compile(test_setup, 'test_setup.py', 'exec'), ns)
    except BaseException as e:
        lines = _format_exception(_type(e), e, e.__traceback__)
        shown = [l for l in lines if 'File "<exec>"' not in l and 'harness' not in l]
        return _dumps({'error': ''.join(shown).strip(), 'stdout': out.text(), 'cases': []})
    results = []
    for c, want in _zip(cases, wanted):
        note = ''
        try:
            with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
                # Harness names come first, so a learner's own 'raises' cannot change a check.
                got = _eval(c['call'], ns, {'raises': raises})
            ok = _bool(_same(want, got))
            shown = _show(got)
            if not ok:
                note = _why(want, got)
        except BaseException as e:
            ok = False
            try:
                message = _str(e)[:300]
            except BaseException:
                message = ''
            shown = _type(e).__name__ + (': ' + message if message else '')
        result = {'call': c['call'], 'ok': ok, 'got': shown, 'expected': _show(want), 'example': _bool(c.get('example'))}
        if note:
            result['note'] = note
        results.append(result)
    return _dumps({'stdout': out.text(), 'cases': results})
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
