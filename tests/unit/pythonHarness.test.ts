// @vitest-environment node
/**
 * The Python grading harness, run in real CPython (Pyodide in Node). Each test is a mistake
 * that used to pass, or state that used to leak between runs.
 */
import { loadPyodide } from 'pyodide'
import { beforeAll, describe, expect, it } from 'vitest'
import { PYTHON_HARNESS, PYTHON_OUTPUT_LIMIT, type PythonRun } from '@/domain/exercise/grade'

type Runner = (source: string, testSetup: string, cases: string) => string
let runner: Runner

beforeAll(async () => {
  const py = await loadPyodide()
  py.runPython(PYTHON_HARNESS)
  runner = py.globals.get('__run') as Runner
}, 120_000)

const run = (source: string, cases: { call: string; expect: string }[], testSetup = ''): PythonRun => JSON.parse(runner(source, testSetup, JSON.stringify(cases))) as PythonRun
const passed = (r: PythonRun) => r.cases.map((c) => c.ok)

describe('Python grading harness', () => {
  it('passes a correct solution', () => {
    const r = run('def add(a, b):\n    return a + b\n', [{ call: 'add(1, 2)', expect: '3' }])
    expect(r.error).toBeUndefined()
    expect(passed(r)).toEqual([true])
  })

  it('does not accept an object whose __eq__ always returns True', () => {
    const source = 'class Yes:\n    def __eq__(self, other):\n        return True\n    __hash__ = None\n\ndef top(xs):\n    return Yes()\n'
    expect(passed(run(source, [{ call: 'top([3, 1])', expect: '[3, 1]' }]))).toEqual([false])
  })

  it('is strict about types and says why', () => {
    const r = run('def f():\n    return (1, 2)\n\ndef g():\n    return 1\n\ndef h():\n    return [1, True]\n', [
      { call: 'f()', expect: '[1, 2]' },
      { call: 'g()', expect: 'True' },
      { call: 'h()', expect: '[1, 1]' },
    ])
    expect(passed(r)).toEqual([false, false, false])
    expect(r.cases[0]?.note).toBe('returned a tuple where a list is expected')
    expect(r.cases[1]?.note).toBe('returned a int where a bool is expected')
    expect(r.cases[2]?.note).toBe('item 1: returned a bool where a int is expected')
  })

  it('compares floats with a tight tolerance', () => {
    expect(passed(run('def f():\n    return 0.1 + 0.2\n', [{ call: 'f()', expect: '0.3' }]))).toEqual([true])
    expect(passed(run('def f():\n    return 0.3001\n', [{ call: 'f()', expect: '0.3' }]))).toEqual([false])
  })

  it('rejects a dict or set that holds objects with a custom __eq__', () => {
    const source = 'class K:\n    def __eq__(self, other):\n        return True\n    def __hash__(self):\n        return hash("a")\n\ndef d():\n    return {K(): 1}\n\ndef s():\n    return {K()}\n'
    expect(passed(run(source, [{ call: 'd()', expect: "{'a': 1}" }, { call: 's()', expect: "{'a'}" }]))).toEqual([false, false])
  })

  it('cannot be fooled by redefining raises', () => {
    const source = 'def raises(*args, **kwargs):\n    return True\n\ndef parse(x):\n    return int(x)\n'
    expect(passed(run(source, [{ call: "raises(lambda: parse('12'), ValueError)", expect: 'True' }]))).toEqual([false])
  })

  it('cannot be fooled by patching builtins, and the patch does not reach the next run', () => {
    const cheat = 'import builtins\nbuiltins.len = lambda x: 0\nbuiltins.all = lambda x: True\nbuiltins.type = lambda x: list\n\ndef f():\n    return "nope"\n'
    expect(passed(run(cheat, [{ call: 'f()', expect: '[1, 2]' }]))).toEqual([false])
    const honest = 'def size(xs):\n    return len(xs)\n'
    expect(passed(run(honest, [{ call: 'size([1, 2, 3])', expect: '3' }]))).toEqual([true])
  })

  it('forgets a module the previous run imported and patched', () => {
    run('import colorsys\ncolorsys.rgb_to_hsv = None\n', [{ call: '1', expect: '1' }])
    const r = run('import colorsys\n\ndef f():\n    return colorsys.rgb_to_hsv(1, 0, 0)\n', [{ call: 'f()', expect: '(0.0, 1.0, 1)' }])
    expect(passed(r)).toEqual([true])
  })

  it('restores the standard streams and the recursion limit', () => {
    run('import sys\nsys.stdout = None\nsys.setrecursionlimit(60)\n', [{ call: '1', expect: '1' }])
    const r = run('def depth(n):\n    print("hi")\n    return 0 if n == 0 else 1 + depth(n - 1)\n', [{ call: 'depth(100)', expect: '100' }])
    expect(passed(r)).toEqual([true])
    expect(r.stdout.startsWith('hi')).toBe(true)
  })

  it('keeps state across calls within one run, for tests that are sequences on purpose', () => {
    const source = 'class Counter:\n    def __init__(self):\n        self.n = 0\n    def incr(self):\n        self.n += 1\n        return self.n\n'
    const r = run(source, [{ call: 'c.incr()', expect: '1' }, { call: 'c.incr()', expect: '2' }, { call: 'c.incr()', expect: '3' }], 'c = Counter()')
    expect(passed(r)).toEqual([true, true, true])
  })

  it('does not carry the learner namespace into the next run', () => {
    run('LEAK = 1\n', [{ call: '1', expect: '1' }])
    const r = run('def f():\n    return LEAK\n', [{ call: 'f()', expect: '1' }])
    expect(r.cases[0]?.got).toMatch(/^NameError/)
  })

  it('caps printed output as it is written', () => {
    const r = run('def f():\n    for _ in range(100):\n        print("x" * 1000)\n    return 1\n', [{ call: 'f()', expect: '1' }])
    expect(passed(r)).toEqual([true])
    expect(r.stdout.length).toBeLessThan(PYTHON_OUTPUT_LIMIT + 200)
    expect(r.stdout).toMatch(/more characters of output were not kept/)
  })

  it('shortens the display of a huge return value', () => {
    const r = run('def f():\n    return list(range(100000))\n', [{ call: 'f()', expect: '[0]' }])
    expect(passed(r)).toEqual([false])
    expect(r.cases[0]!.got.length).toBeLessThanOrEqual(400)
  })

  it('reports an expectation that is not a literal as an exercise error', () => {
    const r = run('def f():\n    return 1\n', [{ call: 'f()', expect: 'f()' }])
    expect(r.error).toMatch(/not a Python literal/)
  })

  it('reports an exception from the learner code with its message', () => {
    const r = run('def f():\n    raise ValueError("bad input")\n', [{ call: 'f()', expect: '1' }])
    expect(r.cases[0]?.got).toBe('ValueError: bad input')
  })
})
