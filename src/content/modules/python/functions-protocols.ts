import { code, defineQuestions } from '@/content/define'

export default defineQuestions('python', 'functions-protocols', [
  {
    id: 'python-functions-001',
    tags: ['closures', 'late-binding', 'lambda', 'scoping'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Formatters created inside a loop',
    prompt: 'What does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          def build_formatters():
              formatters = {}
              for currency in ("EUR", "USD", "JPY"):
                  formatters[currency] = lambda amount: f"{amount} {currency}"
              currency = "GBP"
              return formatters


          def build_bound_formatters():
              formatters = {}
              for currency in ("EUR", "USD", "JPY"):
                  formatters[currency] = lambda amount, currency=currency: f"{amount} {currency}"
              currency = "GBP"
              return formatters


          late = build_formatters()
          bound = build_bound_formatters()
          print(late["EUR"](100), "|", late["JPY"](100))
          print(bound["EUR"](100), "|", bound["JPY"](100))
        `,
        expectedOutput: '100 GBP | 100 GBP\n100 EUR | 100 JPY\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`100 EUR | 100 JPY` then `100 EUR | 100 JPY`',
        rationale:
          'This assumes each lambda captures the value of `currency` at the moment it is created. A closure captures the variable, and the variable is read when the lambda is called.',
      },
      {
        id: 'b',
        text: '`100 JPY | 100 JPY` then `100 EUR | 100 JPY`',
        rationale:
          'This is the usual rule of thumb, "closures see the last loop value". The real rule is that they see the *current* value of the variable when called, and the variable was rebound to `"GBP"` after the loop.',
      },
      {
        id: 'c',
        text: '`100 GBP | 100 GBP` then `100 EUR | 100 JPY`',
        rationale:
          'Correct. In the first function all three lambdas share one variable, which holds `"GBP"` by the time they are called. In the second, the default value `currency=currency` was evaluated when each lambda was defined, so each has its own value.',
      },
      {
        id: 'd',
        text: '`100 GBP | 100 GBP` then `100 GBP | 100 GBP`',
        rationale:
          'Default parameter values are evaluated once, at definition time. Inside the second lambda, `currency` is a parameter with its own stored default and no longer refers to the enclosing variable.',
      },
      {
        id: 'e',
        text: '`100 JPY | 100 JPY` then `100 JPY | 100 JPY`',
        rationale:
          'Neither half holds: the enclosing variable ends up as `"GBP"`, not `"JPY"`, and the default-argument version binds a separate value per lambda.',
      },
    ],
    answer: 'c',
    explanation:
      'A closure does not copy values. The lambda refers to the **variable** `currency` in the enclosing function scope (a *cell*), and looks up its value **each time the lambda runs**. A `for` loop does not create a new scope per iteration, so all three lambdas share the same cell. When they are finally called, the cell holds whatever was assigned last, here `"GBP"`.\n\nThe second function uses the standard fix. A default value is evaluated **when the function object is created**, so `currency=currency` stores the current value on each lambda as its own parameter default. The later rebinding of the outer variable is irrelevant.\n\nOther fixes with the same effect: `functools.partial(format_amount, currency=currency)`, or a factory function `make_formatter(currency)` that returns the inner function, because each call of the factory creates a new scope and therefore a new cell.',
    productionImplications:
      'The pattern appears whenever callbacks are created in a loop: registering one handler per topic, scheduling one job per tenant, building one retry task per endpoint, or adding routes dynamically. Every callback then acts on the last tenant or topic. It is easy to miss in tests that register a single item. Prefer `functools.partial` or a factory function over the default-argument trick in shared code: the default adds a real parameter that a caller can overwrite by accident. Ruff and flake8-bugbear flag the pattern as B023.',
    misconceptions: [
      {
        claim: 'A closure captures the value a variable had when the inner function was created.',
        correction: 'It captures the variable. The value is looked up when the inner function executes.',
      },
      {
        claim: 'Each iteration of a `for` loop has its own copy of the loop variable.',
        correction: 'Python has function scope, not block scope. The loop rebinds one variable, and it stays bound after the loop ends.',
      },
    ],
    modelAnswer:
      'The first line prints GBP twice and the second prints EUR and JPY. Closures in Python are late-binding: the lambda holds a reference to the variable in the enclosing scope and reads it when it is called. The loop does not create a scope per iteration, so the three lambdas share one variable, and that variable was reassigned to GBP after the loop. In the second function the default argument is evaluated when each lambda is defined, so the value is frozen per lambda. In real code I would use functools.partial or a small factory function, because a default argument can be overridden by a caller by mistake.',
    followUps: [
      {
        prompt: 'How could you inspect, at runtime, what a closure has captured?',
        difficulty: 'intermediate',
        keyPoints: [
          '`func.__closure__` is a tuple of cell objects; `cell.cell_contents` gives the current value',
          '`func.__code__.co_freevars` gives the names of the captured variables',
          'All three lambdas in the first function hold the same cell object',
        ],
      },
      {
        prompt: 'What does `nonlocal` change, and when do you need it?',
        difficulty: 'advanced',
        keyPoints: [
          'Reading an enclosing variable needs no declaration; assigning to it creates a new local unless `nonlocal` is declared',
          'Without it, `count += 1` in an inner function raises UnboundLocalError',
          '`nonlocal` makes the assignment target the enclosing cell, which is how counters and accumulators in closures work',
          'Shared mutable closure state is not thread-safe by itself',
        ],
      },
    ],
    prerequisites: ['First-class functions', 'Local, enclosing, global and built-in scopes'],
    versions: [{ tech: 'Python', range: '3.x' }],
    references: [
      {
        title: 'Python FAQ: Why do lambdas defined in a loop with different values all return the same result?',
        url: 'https://docs.python.org/3/faq/programming.html#why-do-lambdas-defined-in-a-loop-with-different-values-all-return-the-same-result',
        kind: 'official',
      },
      {
        title: 'The Python Language Reference: Naming and binding',
        url: 'https://docs.python.org/3/reference/executionmodel.html#naming-and-binding',
        kind: 'spec',
      },
    ],
    hints: ['When is `currency` looked up: when the lambda is created or when it is called?', 'What is the value of the enclosing variable at the time of the calls?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'python-functions-002',
    tags: ['decorators', 'functools-wraps', 'decorator-factory', 'retry'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'A retry decorator that takes an argument',
    prompt:
      'Complete the decorator so that `@retry(times=3)` calls the function up to three times on `ConnectionError`, returns its result on success, and leaves the decorated function\'s `__name__`, docstring and signature visible to tools.',
    template: {
      language: 'python',
      code: code`
        import functools


        def retry(times):
            def decorator(func):
                @{{preserve}}
                def wrapper(*args, **kwargs):
                    last_error = None
                    for _ in range(times):
                        try:
                            return {{call}}
                        except ConnectionError as exc:
                            last_error = exc
                    raise last_error
                return wrapper
            return {{outer}}


        @retry(times=3)
        def fetch_rate(pair):
            """Fetch the latest FX rate for a currency pair."""
            ...
      `,
    },
    blanks: [
      {
        id: 'preserve',
        options: [
          {
            id: 'wraps-func',
            text: '`functools.wraps(func)`',
            rationale:
              'Correct. `wraps(func)` copies `__name__`, `__qualname__`, `__doc__`, `__module__` and the attribute dict from `func` onto `wrapper`, and sets `wrapper.__wrapped__ = func`.',
          },
          {
            id: 'wraps-bare',
            text: '`functools.wraps`',
            rationale:
              '`wraps` must be called with the original function. Used bare, it receives `wrapper` as its argument and replaces `wrapper` with a partial object, so the first call of `fetch_rate` fails inside `functools.update_wrapper`.',
          },
          {
            id: 'wraps-wrapper',
            text: '`functools.wraps(wrapper)`',
            rationale:
              'The decorator expression is evaluated before `wrapper` is bound, so this raises `UnboundLocalError` as soon as `decorator` runs. Metadata must be copied *from* `func`.',
          },
        ],
        answer: 'wraps-func',
      },
      {
        id: 'call',
        options: [
          {
            id: 'wrapper-call',
            text: '`wrapper(*args, **kwargs)`',
            rationale: 'The wrapper would call itself without end and fail with `RecursionError`.',
          },
          {
            id: 'func-packed',
            text: '`func(args, kwargs)`',
            rationale:
              'This passes two positional arguments, a tuple and a dict, instead of forwarding the original arguments. `fetch_rate("EUR/USD")` would fail with a `TypeError` about the number of arguments.',
          },
          {
            id: 'func-call',
            text: '`func(*args, **kwargs)`',
            rationale: 'Correct. Unpacking forwards positional and keyword arguments exactly as the caller supplied them.',
          },
          {
            id: 'func-ref',
            text: '`func`',
            rationale: 'This returns the function object without calling it, so no request is made and nothing can be retried.',
          },
        ],
        answer: 'func-call',
      },
      {
        id: 'outer',
        options: [
          {
            id: 'wrapper-name',
            text: '`wrapper`',
            rationale: '`wrapper` exists only inside `decorator`. In the scope of `retry` the name is undefined, so `@retry(times=3)` raises `NameError`.',
          },
          {
            id: 'decorator-ref',
            text: '`decorator`',
            rationale:
              'Correct. `retry(times=3)` must return a callable that takes the function. Python then calls that callable with `fetch_rate`.',
          },
          {
            id: 'decorator-called',
            text: '`decorator()`',
            rationale: '`decorator` requires the function as its argument, so calling it with none raises `TypeError` when the module is imported.',
          },
        ],
        answer: 'decorator-ref',
      },
    ],
    explanation:
      'A decorator that takes arguments has **three levels**:\n\n1. `retry(times)` is a *factory*. `@retry(times=3)` first evaluates the call and must get back a decorator.\n2. `decorator(func)` receives the function being decorated and returns its replacement.\n3. `wrapper(*args, **kwargs)` runs on every call and has `times` and `func` in its closure.\n\nSo `@retry(times=3)` above `def fetch_rate` is shorthand for `fetch_rate = retry(times=3)(fetch_rate)`.\n\nWithout `functools.wraps(func)`, the name `fetch_rate` is bound to a function whose `__name__` is `"wrapper"` and whose docstring is `None`. `wraps` copies the metadata and sets `__wrapped__`, which `inspect.signature` follows to report the original parameters.\n\n`return func(*args, **kwargs)` both forwards the arguments and **returns the result**; forgetting the `return` is the other frequent defect, and it makes every decorated function return `None`.',
    productionImplications:
      'Missing `wraps` breaks more than cosmetics: log lines, metrics and traces labelled with the function name all say `wrapper`; frameworks that register handlers by function name can raise a duplicate-endpoint error or overwrite one handler with another; and frameworks that inspect signatures for dependency injection or validation see `(*args, **kwargs)` instead of the real parameters. For the retry itself: retry only errors that are transient, add backoff with jitter and a total deadline, and retry only operations that are idempotent. A blind retry around a payment call converts a timeout into a duplicate payment. For `async def` functions the wrapper must itself be `async` and `await` the call, otherwise the exception is raised outside the `try`.',
    misconceptions: [
      {
        claim: '`functools.wraps` is optional polish.',
        correction:
          'Tools and frameworks read `__name__`, `__doc__`, `__wrapped__` and the signature. Without `wraps` they see the wrapper, which changes behaviour, not only appearance.',
      },
      {
        claim: 'A decorator with arguments is an ordinary decorator with extra parameters.',
        correction:
          'The call with arguments happens first and must return the real decorator, which is why there is one more level of nesting.',
      },
    ],
    modelAnswer:
      'There are three levels. retry takes the argument and returns the actual decorator, so the outer return is decorator. The decorator takes the function and returns the wrapper. Inside the wrapper I call func with star args and double-star kwargs and return its result, so arguments and the return value pass through unchanged. And I decorate the wrapper with functools.wraps of func, which copies the name, docstring and module and sets dunder wrapped, so logging, metrics and frameworks that inspect the signature still see fetch_rate and not a function called wrapper. I would add that a retry decorator is only safe around idempotent calls, and in real code it needs backoff with jitter and a limit.',
    followUps: [
      {
        prompt: 'How would you make the same decorator usable both as `@retry` and as `@retry(times=5)`?',
        difficulty: 'advanced',
        keyPoints: [
          'Give the factory the signature `retry(func=None, *, times=3)`',
          'If `func` is None, return the decorator; otherwise apply the decorator to `func` directly',
          'Keyword-only options avoid confusing a first positional option with the function',
        ],
      },
      {
        prompt: 'What must change for the decorator to work on `async def` functions?',
        difficulty: 'advanced',
        keyPoints: [
          'Calling a coroutine function only creates a coroutine object; the exception is raised when it is awaited',
          'The wrapper must be `async def` and `await func(*args, **kwargs)` inside the `try`',
          'Detect with `inspect.iscoroutinefunction(func)` to support both kinds',
          'Sleep between attempts with `await asyncio.sleep`, never `time.sleep`',
        ],
      },
    ],
    prerequisites: ['Closures', 'Argument unpacking with `*args` and `**kwargs`', 'Functions as first-class objects'],
    versions: [{ tech: 'Python', range: '3.x' }],
    references: [
      { title: 'functools.wraps', url: 'https://docs.python.org/3/library/functools.html#functools.wraps', kind: 'official' },
      { title: 'PEP 318: Decorators for Functions and Methods', url: 'https://peps.python.org/pep-0318/', kind: 'spec' },
    ],
    hints: ['Write out what `@retry(times=3)` expands to as an assignment.', 'Which object carries the name and docstring you want to keep?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'python-functions-003',
    tags: ['generators', 'send', 'lazy-evaluation', 'coroutines'],
    difficulty: 'advanced',
    format: 'predict-output',
    interaction: 'single',
    title: 'Driving a generator with next and send',
    prompt: 'What does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          def running_total():
              print("start")
              total = 0
              while True:
                  amount = yield total
                  total += amount


          gen = running_total()
          print("created")
          print(next(gen))
          print(gen.send(40))
          print(gen.send(2))
          try:
              print(next(gen))
          except TypeError:
              print("TypeError")
        `,
        expectedOutput: 'created\nstart\n0\n40\n42\nTypeError\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`start`, `created`, `0`, `40`, `42`, `TypeError`',
        rationale:
          'Calling a generator function does not run any of its body. It only creates the generator object, so `created` is printed before `start`.',
      },
      {
        id: 'b',
        text: '`created`, `start`, `0`, `40`, `42`, `42`',
        rationale:
          '`next(gen)` is equivalent to `gen.send(None)`. The paused `yield` expression evaluates to `None`, and `total += None` raises `TypeError` inside the generator, which propagates to the caller.',
      },
      {
        id: 'c',
        text: '`created`, `start`, `0`, `0`, `40`, `TypeError`',
        rationale:
          '`send` does not return the value that was yielded before. It resumes the generator, which runs to the *next* `yield`, and returns that new value: 40, then 42.',
      },
      {
        id: 'd',
        text: '`created`, `start`, `0`, `40`, `42`, `TypeError`',
        rationale:
          'Correct. The body starts on the first `next`, runs to the `yield` and hands out 0. Each `send(x)` makes the `yield` expression evaluate to `x`, the loop adds it and yields the new total. The final `next` sends `None`, and adding `None` fails.',
      },
      {
        id: 'e',
        text: '`created`, `TypeError`',
        rationale:
          'A `TypeError` on the first step would occur if a non-`None` value were *sent* to a generator that has not started. Here the generator is started correctly with `next`.',
      },
    ],
    answer: 'd',
    explanation:
      'Three rules explain the output.\n\n**Laziness.** Calling `running_total()` runs none of the body; it returns a generator object. That is why `created` appears before `start`.\n\n**`yield` is an expression.** `next(gen)` runs the body up to the first `yield total`, hands `0` to the caller and pauses *in the middle of the assignment*. `gen.send(40)` resumes: the `yield` expression evaluates to `40`, which is assigned to `amount`; the loop continues to the next `yield` and that yielded value (`40`) is the return value of `send`. The same happens with `2`, giving `42`.\n\n**`next(gen)` is `gen.send(None)`.** On the last call `amount` becomes `None`, `total += None` raises `TypeError` inside the generator, and the exception propagates out of `next`. The generator is finished after that: any further `next` raises `StopIteration`.\n\nA generator that has not started accepts only `None`, which is why the first step is `next(gen)` (the so-called priming call).',
    productionImplications:
      'Laziness cuts both ways. A generator pipeline processes a multi-gigabyte file or result set in constant memory, but nothing happens until something iterates it, and it can be consumed only once: logging `list(rows)` for debugging silently empties the stream for the real consumer. Errors surface at iteration time, far from where the generator was created, and possibly after the database session or file it depends on has been closed. Hand-written `send`-based coroutines are rare in application code today, but the protocol is what `contextlib.contextmanager` is built on and what `async`/`await` grew out of, so understanding it helps when reading tracebacks from both.',
    misconceptions: [
      {
        claim: 'Calling a generator function executes it up to the first `yield`.',
        correction: 'The call only creates the generator object. The body starts on the first `next()` or `send(None)`.',
      },
      {
        claim: '`send(x)` returns the value of the `yield` it resumes.',
        correction: 'It delivers `x` into the paused `yield` expression and returns the value of the *next* `yield` the generator reaches.',
      },
    ],
    modelAnswer:
      'It prints created, start, zero, forty, forty-two and then TypeError. Calling the generator function only builds the generator object, so created comes first. The first next runs the body to the yield and returns zero. Send resumes the generator with the sent value as the result of the yield expression, the loop adds it, and send returns whatever the next yield produces, so forty and then forty-two. A plain next is the same as sending None, so the last step tries to add None to an integer inside the generator, and that TypeError propagates to the caller and also terminates the generator. In day-to-day code I rely on the lazy part for streaming large data, and I keep in mind that a generator can be consumed only once.',
    followUps: [
      {
        prompt: 'What happens inside a generator when the caller invokes `gen.close()` or the generator is garbage-collected while paused?',
        difficulty: 'advanced',
        keyPoints: [
          '`GeneratorExit` is raised at the paused `yield`',
          '`finally` blocks and `with` statements inside the generator run, which is how resources are released',
          'If the generator yields another value in response, `RuntimeError` is raised',
          'Relying on garbage collection for the cleanup is fragile; close explicitly or use `contextlib.closing`',
        ],
      },
      {
        prompt: 'How does `@contextlib.contextmanager` turn a generator into a context manager, including exception handling?',
        difficulty: 'expert',
        keyPoints: [
          '`__enter__` calls `next()` and returns the yielded value',
          'On normal exit `__exit__` calls `next()` again and expects `StopIteration`',
          'On an exception `__exit__` calls `gen.throw(exc)`, so the exception is re-raised at the `yield` inside the generator',
          'The exception is suppressed only if the generator catches it and does not re-raise; a `try/finally` around the `yield` cleans up without suppressing',
        ],
      },
    ],
    prerequisites: ['Iterator protocol (`__iter__`, `__next__`, `StopIteration`)', 'Generator functions and `yield`'],
    versions: [{ tech: 'Python', range: '3.x', note: '`send`, `throw` and `close` were introduced by PEP 342 in Python 2.5.' }],
    references: [
      {
        title: 'The Python Language Reference: Generator-iterator methods',
        url: 'https://docs.python.org/3/reference/expressions.html#generator-iterator-methods',
        kind: 'spec',
      },
      { title: 'PEP 342: Coroutines via Enhanced Generators', url: 'https://peps.python.org/pep-0342/', kind: 'spec' },
    ],
    hints: ['When does the body of a generator function start to run?', 'What value does the paused `yield` expression take when the caller uses `next` instead of `send`?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'python-functions-004',
    tags: ['exceptions', 'try-finally', 'control-flow', 'pep-765'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'A return statement inside a finally block',
    prompt:
      'Assume CPython 3.11 to 3.13. In a function, if the `finally` block of a `try` statement executes `return`, an exception raised in the `try` block is discarded, and the caller receives the returned value as if nothing had failed.',
    answer: true,
    explanation:
      'The statement is **true**. When the `try` block raises, the exception is saved and the `finally` block runs. If the `finally` block finishes normally, the saved exception is re-raised. If it leaves the block with `return`, `break` or `continue`, the saved exception is **discarded**; the language reference states this explicitly.\n\n```python\ndef post_entry():\n    try:\n        raise ValueError("ledger closed")\n    finally:\n        return "ok"     # the ValueError is lost\n\npost_entry()            # returns "ok"\n```\n\nThe same applies to an exception raised inside an `except` block, and a `return` in `finally` also overrides a `return` in the `try` block.\n\n**Version note.** PEP 765 made the compiler emit a `SyntaxWarning` from Python 3.14 when `return`, `break` or `continue` leaves a `finally` block. The runtime behaviour is unchanged; the warning exists because the pattern almost always hides errors by accident.',
    productionImplications:
      'A `return` in `finally` turns failures into silent successes: a payment that failed to post reports "ok", a cleanup helper hides the original error, and nothing reaches logs or error tracking. Keep `finally` for releasing resources and put return values after the `try` statement. Linters flag the pattern (Ruff rule B012), and from 3.14 the compiler warns; treat that warning as an error in CI.',
    misconceptions: [
      {
        claim: '`finally` only runs cleanup and can never change whether an exception propagates.',
        correction: 'Leaving `finally` with `return`, `break` or `continue` discards the pending exception, and raising a new exception in `finally` replaces it.',
      },
      {
        claim: 'Python 3.14 forbids `return` in `finally`.',
        correction: 'It emits a `SyntaxWarning` at compile time (PEP 765). The code still runs with the old semantics.',
      },
    ],
    modelAnswer:
      'True. When the try block raises, Python stores the exception and runs finally. If finally completes normally, the exception is re-raised, but if finally returns, breaks or continues, the stored exception is thrown away and the caller just gets the value. That is why I never return from finally: it turns real failures into silent successes. Since 3.14, PEP 765 makes the compiler warn about it, and linters already flag it.',
    followUps: [
      {
        prompt: 'An exception is raised inside the `finally` block while another exception is already propagating. What does the caller see?',
        difficulty: 'intermediate',
        keyPoints: [
          'The new exception propagates and replaces the original one',
          'The original is not lost entirely: it is attached as `__context__` of the new exception',
          'The traceback shows "During handling of the above exception, another exception occurred"',
          'Cleanup code in `finally` should itself be guarded so that it does not mask the primary error',
        ],
      },
      {
        prompt: 'How does `contextlib.ExitStack` help when several cleanup steps can each fail?',
        difficulty: 'advanced',
        keyPoints: [
          'It runs registered callbacks in reverse order, like nested `with` statements',
          'Each callback still runs when an earlier one raises',
          'Exceptions from later cleanups are chained to earlier ones through `__context__`, so none is silently dropped',
        ],
      },
    ],
    prerequisites: ['The try statement'],
    versions: [
      { tech: 'Python', range: '3.11 to 3.13', note: 'No warning; the exception is discarded silently.' },
      { tech: 'Python', range: '3.14+', note: 'Same semantics, plus a compile-time SyntaxWarning (PEP 765).' },
    ],
    references: [
      { title: 'The Python Language Reference: The try statement (finally clause)', url: 'https://docs.python.org/3/reference/compound_stmts.html#finally-clause', kind: 'spec' },
      { title: 'PEP 765: Disallow return/break/continue that exit a finally block', url: 'https://peps.python.org/pep-0765/', kind: 'spec' },
    ],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'python-functions-005',
    tags: ['context-managers', 'exit-protocol', 'exception-suppression', 'with-statement'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Two context managers in one with statement',
    prompt: 'What does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          class Step:
              def __init__(self, name, swallow=False):
                  self.name = name
                  self.swallow = swallow

              def __enter__(self):
                  print("enter", self.name)
                  return self

              def __exit__(self, exc_type, exc, tb):
                  print("exit", self.name, exc_type.__name__ if exc_type else None)
                  return self.swallow


          def transfer():
              with Step("outer"), Step("inner", swallow=True):
                  print("body")
                  raise ValueError("limit exceeded")
              print("after with")
              return "done"


          print(transfer())
        `,
        expectedOutput: 'enter outer\nenter inner\nbody\nexit inner ValueError\nexit outer None\nafter with\ndone\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`enter outer`, `enter inner`, `body`, `exit inner ValueError`, `exit outer ValueError`, `after with`, `done`',
        rationale:
          'Once the inner `__exit__` returns a true value, the exception is gone. The outer manager exits as if the block had completed normally and receives `None`.',
      },
      {
        id: 'b',
        text: '`enter outer`, `enter inner`, `body`, `exit inner ValueError`, `exit outer None`, `after with`, `done`',
        rationale:
          'Correct. Managers exit in reverse order. The inner one sees the `ValueError` and suppresses it by returning `True`, so the outer one sees no exception and execution continues after the `with` statement.',
      },
      {
        id: 'c',
        text: '`enter outer`, `enter inner`, `body`, `exit inner ValueError`, `exit outer ValueError`, then a `ValueError` traceback',
        rationale:
          'This assumes the return value of `__exit__` is ignored. A true return value tells the interpreter to suppress the exception.',
      },
      {
        id: 'd',
        text: '`enter outer`, `enter inner`, `body`, `exit outer ValueError`, `exit inner None`, `after with`, `done`',
        rationale:
          'Exits do not happen in entry order. `with A(), B():` is equivalent to a `with B()` nested inside `with A()`, so the inner manager exits first.',
      },
      {
        id: 'e',
        text: '`enter outer`, `enter inner`, `body`, `exit inner ValueError`, `exit outer None`, `done`',
        rationale:
          'Suppression does not jump to the end of the function. Execution resumes with the first statement after the `with` statement, so `after with` is printed.',
      },
    ],
    answer: 'b',
    explanation:
      '`with A(), B():` means the same as `with A():` containing `with B():`. So:\n\n1. `outer.__enter__` runs, then `inner.__enter__`.\n2. The body prints and raises `ValueError`.\n3. The innermost manager exits first. `inner.__exit__` receives the exception type, value and traceback.\n4. It returns `True`, which **suppresses** the exception. From the outer manager\'s point of view the inner `with` completed normally, so `outer.__exit__` receives `(None, None, None)`.\n5. Execution continues after the `with` statement: `after with`, then the function returns `"done"`.\n\nAny truthy return value suppresses; `None` (the result of a method without `return`) and `False` let the exception propagate. `contextlib.suppress(SomeError)` is a standard manager that does exactly this for listed exception types.',
    productionImplications:
      'Suppression in `__exit__` is powerful and dangerous. A helper that returns `True` unconditionally, often by accident (for example `return self.ok` where `ok` happens to be true), swallows every error in the block, including bugs, and the code after the `with` runs on half-finished state. Transaction managers should roll back and return a false value so the error propagates. When reviewing a custom context manager, check the return value of `__exit__` first, and prefer `contextlib.suppress` with a narrow exception type when suppression is intended.',
    misconceptions: [
      {
        claim: 'The return value of `__exit__` does not matter.',
        correction: 'A true value suppresses the exception that ended the block. Return `None` or `False` unless suppression is the explicit purpose.',
      },
      {
        claim: 'Every context manager in a `with` statement sees the exception raised in the body.',
        correction: 'Only managers that exit while the exception is still propagating see it. Once an inner manager suppresses it, outer managers see a normal exit.',
      },
    ],
    modelAnswer:
      'It prints enter outer, enter inner, body, exit inner with ValueError, exit outer with None, after with, and done. Multiple managers in one with statement behave like nesting, so they exit in reverse order. The inner exit gets the exception and returns True, which suppresses it, so the outer manager sees a clean exit and execution continues after the with block. In reviews I check every custom exit method for its return value, because an accidental truthy return silently swallows errors.',
    followUps: [
      {
        prompt: 'With `@contextlib.contextmanager`, how do you suppress an exception, and how do you make sure cleanup runs without suppressing it?',
        difficulty: 'intermediate',
        keyPoints: [
          'The exception is thrown into the generator at the `yield`',
          'Catching it around the `yield` and not re-raising suppresses it',
          '`try: yield` with `finally:` runs cleanup and lets the exception propagate',
          'A generator manager without `try` around `yield` skips its cleanup when the block raises',
        ],
      },
      {
        prompt: 'What is the difference between an exception raised in `__enter__` and one raised in the body, from the point of view of the same manager\'s `__exit__`?',
        difficulty: 'advanced',
        keyPoints: [
          'If `__enter__` raises, the `with` statement never started, so that manager\'s `__exit__` is not called',
          'Managers already entered to its left are exited, receiving the exception',
          'A manager that acquires two resources in `__enter__` must clean up the first itself if acquiring the second fails',
          '`contextlib.ExitStack` makes such partial acquisition safe',
        ],
      },
    ],
    prerequisites: ['The with statement', 'Exception propagation'],
    versions: [{ tech: 'Python', range: '3.x' }],
    references: [
      { title: 'The Python Language Reference: The with statement', url: 'https://docs.python.org/3/reference/compound_stmts.html#the-with-statement', kind: 'spec' },
      { title: 'Data model: With statement context managers', url: 'https://docs.python.org/3/reference/datamodel.html#with-statement-context-managers', kind: 'spec' },
    ],
    hints: ['Rewrite the `with` line as two nested `with` statements.', 'What does a true return value from `__exit__` mean to the interpreter?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'python-functions-006',
    tags: ['exceptions', 'exception-chaining', 'library-design', 'error-handling'],
    difficulty: 'intermediate',
    format: 'open-ended',
    interaction: 'open',
    title: 'Error handling in a shared HTTP client library',
    prompt:
      'Your team maintains a Python client library for a partner payments API; twelve services use it. Today it lets the HTTP library\'s exceptions leak out unchanged, some methods catch `Exception` and return `None`, and production tracebacks often end inside the library without showing the original cause.\n\nHow would you redesign the library\'s error handling? Cover the exception types callers see, how you preserve the cause, what you catch and what you let through, and how callers decide whether to retry.',
    rubric: [
      { id: 'hierarchy', text: 'Defines a library-specific hierarchy with one base class and a few subclasses by what the caller can do: transient or timeout, rejected by the partner, authentication, unexpected response', weight: 3, level: 'must' },
      { id: 'chaining', text: 'Wraps low-level errors with `raise LibraryError(...) from exc` so that `__cause__` and the original traceback are kept', weight: 3, level: 'must' },
      { id: 'no-swallow', text: 'Removes `except Exception: return None`; failures are raised, not encoded as `None`', weight: 3, level: 'must' },
      { id: 'narrow', text: 'Catches only the specific exceptions it can translate, and never `BaseException`, `KeyboardInterrupt` or `asyncio.CancelledError`', weight: 2, level: 'senior' },
      { id: 'structured', text: 'Gives exceptions structured attributes (HTTP status, partner error code, request id, a retryable flag) instead of making callers parse messages', weight: 2, level: 'senior' },
      { id: 'ambiguous', text: 'Distinguishes a definite failure from an unknown outcome, such as a timeout after the request was sent, and ties retries of non-idempotent calls to an idempotency key', weight: 3, level: 'senior' },
      { id: 'logging', text: 'Logs at one boundary instead of logging and re-raising at every layer, and keeps secrets and card data out of exception messages', weight: 2, level: 'senior' },
      { id: 'compat', text: 'Plans the migration: keeps the old exception types catchable for a deprecation period (for example by multiple inheritance), versions the change and documents it', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Keeps returning None or a status string on failure',
      'Catches BaseException or a bare except and continues',
      'Retries every error automatically, including timeouts on payment creation',
      'Uses raise ... from None by default, discarding the cause',
    ],
    explanation:
      'The rubric lists signals of a strong answer, not one required design.\n\n**Types by caller decision.** Callers need to answer a few questions: can I retry, should I fix my request, are my credentials wrong, is the partner broken. A small hierarchy such as `PaymentsError` with `PaymentsTimeout`, `PaymentsUnavailable`, `PaymentRejected`, `AuthenticationFailed` and `UnexpectedResponse` answers them. Too many types are as unhelpful as one.\n\n**Chaining.** Inside the library, translate at the boundary with `raise PaymentsUnavailable(...) from exc`. The traceback then shows both exceptions ("The above exception was the direct cause of the following exception"), and the original stays available as `__cause__`. Raising inside an `except` block without `from` still records `__context__`, but `from` states the intent. `from None` suppresses the context and is right only when the cause is noise or would leak sensitive data.\n\n**Catch narrowly.** Translate the HTTP library\'s documented exceptions and nothing else. Programming errors (`TypeError`, `KeyError` in the library\'s own code) should surface as such. Never catch `BaseException`: `KeyboardInterrupt`, `SystemExit` and, since Python 3.8, `asyncio.CancelledError` derive from it, and swallowing cancellation breaks timeouts and shutdown.\n\n**Structured data and retry signals.** Attach status, partner error code, a request or correlation id, and a `retryable` attribute. A timeout after the request body was sent is an **unknown outcome**: the payment may exist. Retrying is safe only with an idempotency key that the partner deduplicates on.\n\n**Logging.** Log once, where the error is handled, with the correlation id. Exception messages end up in logs and error trackers, so they must not contain tokens or card numbers.\n\n**Migration.** New exception classes can also inherit from the old leaked types for one major version, so existing `except` clauses keep working while callers move.',
    productionImplications:
      'Error handling in a shared library is a public API: changing which exception a method raises can break twelve services\' retry and alerting logic at once. The most expensive defects come from two patterns. Returning `None` on failure moves the crash to an unrelated line far from the cause, often `NoneType has no attribute ...`, and loses the partner\'s error code. Retrying ambiguous failures without idempotency creates duplicate payments. Good exception design shows up in operations: dashboards can count errors by class and partner code, and on-call engineers see the original HTTP error in the chained traceback instead of a bare library frame.',
    misconceptions: [
      {
        claim: 'Wrapping an exception in a library-specific type loses the original error.',
        correction: '`raise New(...) from exc` keeps the original as `__cause__` and prints both tracebacks.',
      },
      {
        claim: '`except Exception` catches everything, including cancellation and Ctrl+C.',
        correction: '`KeyboardInterrupt`, `SystemExit` and `asyncio.CancelledError` derive from `BaseException`, not `Exception`. That is deliberate, and code should not catch them to continue.',
      },
    ],
    modelAnswer:
      'I would start from what callers need to decide: retry, fix the request, fix credentials, or alert. So the library gets one base exception and a handful of subclasses for those cases: timeout or unavailable, rejected by the partner, authentication, and unexpected response. Each carries structured fields: HTTP status, the partner\'s error code, a request id and a retryable flag, so nobody parses messages.\n\nAt the boundary I translate only the HTTP library\'s documented exceptions, using raise from, so the original exception stays as dunder cause and appears in the traceback. Everything else, including programming errors, propagates unchanged, and I never catch BaseException, because cancellation and shutdown live there.\n\nThe return-None pattern goes. A failure is an exception, otherwise the crash happens later somewhere unrelated.\n\nFor retries I separate definite failures from unknown outcomes. A timeout after the payment request was sent might have created the payment, so retrying is only safe with an idempotency key the partner deduplicates on. Finally, it is a breaking change for twelve services, so for one major version the new exceptions also inherit from the old ones, and I document the mapping.',
    followUps: [
      {
        prompt: 'When is `raise ... from None` the right choice, and what does it cost?',
        difficulty: 'advanced',
        keyPoints: [
          'It sets `__suppress_context__`, so the implicit context is not printed',
          'Appropriate when the inner exception is an implementation detail that adds only noise, such as a `KeyError` in a lookup translated to a domain error',
          'Also appropriate when the inner message could leak secrets or personal data',
          'The cost is diagnosability: the original is still reachable as `__context__` in code, but no longer printed, so be sure nobody needs it',
        ],
        modelAnswer:
          'I use from None when the inner exception is pure implementation detail, for example a KeyError from a dictionary lookup that I translate into UnknownCurrency, or when its message might contain a token or personal data. It sets the suppress-context flag so the traceback shows only my exception. The original is still attached as dunder context if someone inspects it in code, but it is not printed, so I lose that diagnostic by default. For anything involving I/O or the partner, I keep the cause with a plain raise from.',
      },
      {
        prompt: 'A batch method submits 500 payments concurrently and several fail for different reasons. How should it report the failures?',
        difficulty: 'expert',
        keyPoints: [
          'Raising only the first exception hides the rest and leaves the caller unsure which payments succeeded',
          'Return a per-item result (success or error) when partial success is normal, so callers can reconcile',
          'Use an `ExceptionGroup` (3.11+) when the whole call should fail; callers can handle categories with `except*`',
          'Every item outcome must be identifiable by a client reference or idempotency key so retries target only failed or unknown items',
        ],
        modelAnswer:
          'Raising the first error is wrong because the caller cannot tell which of the other payments went through. If partial success is a normal outcome, I return a result per item, success with the partner id or failure with a typed error, keyed by the client reference. If the contract is that the batch either succeeds or fails, I raise an ExceptionGroup containing all item errors, and callers can handle categories with except star, for example retrying the timeouts and alerting on rejections. Either way, each outcome is tied to an idempotency key, so a retry resubmits only failed or unknown items and never duplicates a payment.',
      },
    ],
    prerequisites: ['Exception hierarchies', 'raise and except', 'Idempotency'],
    versions: [
      { tech: 'Python', range: '3.8+', note: '`asyncio.CancelledError` derives from `BaseException`.' },
      { tech: 'Python', range: '3.11+', note: '`ExceptionGroup` and `except*` (PEP 654).' },
    ],
    references: [
      { title: 'Built-in exceptions: exception context and chaining', url: 'https://docs.python.org/3/library/exceptions.html#exception-context', kind: 'official', locator: 'Exception context; Exception hierarchy; Exception groups' },
      { title: 'The Python Language Reference: The raise statement', url: 'https://docs.python.org/3/reference/simple_stmts.html#the-raise-statement', kind: 'spec', locator: 'Section 7.8: bare raise, the from clause, from None, implicit __context__' },
      { title: 'PEP 3134: Exception Chaining and Embedded Tracebacks', url: 'https://peps.python.org/pep-3134/', kind: 'spec' },
      { title: 'asyncio exceptions: CancelledError', url: 'https://docs.python.org/3/library/asyncio-exceptions.html#asyncio.CancelledError', kind: 'official', locator: 'Changed in version 3.8: subclass of BaseException' },
    ],
    estimatedSeconds: 420,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'references', 'versions'], limitations: 'Exception chaining, hierarchy and exception-group statements read in Python documentation and confirmed by running Python 3.11.2. The library design and migration advice is guidance, read for balance, not verified.', fingerprint: '05c343be388cf235' },
  },
  {
    id: 'python-functions-007',
    tags: ['decorators', 'functools-cache', 'memory-leak', 'methods'],
    difficulty: 'advanced',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A rate client whose workers grow until they are restarted',
    prompt:
      'Worker memory grows steadily until the processes are recycled, the number of open sockets keeps rising, and the rates endpoint calls the partner on almost every request although only about 200 currency pairs are quoted per day.\n\nA requirement you must keep: every request uses its own tenant-scoped HTTP session, so a `RateClient` is created per request.\n\nSelect the **one line** that causes the problem.',
    snippet: {
      language: 'python',
      code: code`
        import functools


        class RateClient:
            def __init__(self, base_url: str, session):
                self.base_url = base_url
                self.session = session

            @functools.cache
            def rate(self, pair: str, day: str) -> str:
                resp = self.session.get(f"{self.base_url}/rates/{pair}/{day}")
                return resp.json()["rate"]


        def handle_request(request, tenant_session):
            client = RateClient("https://rates.example", tenant_session(request.tenant))
            return client.rate(request.pair, request.day)
      `,
    },
    answer: [9],
    lineNotes: {
      '5': 'Storing the session on the instance is normal. It becomes a leak only because something keeps the instance alive.',
      '11': 'The HTTP call is expected on a cache miss. The question is why nearly every call is a miss.',
      '16': 'Creating a client per request is the stated requirement. Without something holding on to it, the client and its session would be freed when the request ends.',
    },
    explanation:
      '`functools.cache` (an unbounded `lru_cache`) stores results in a dictionary that belongs to the **decorated function**, which here is defined once on the class and shared by all instances. Its key is made of every argument, **including `self`**.\n\nTwo consequences follow:\n\n- **Leak.** Each cache entry holds a strong reference to its `RateClient`, and through it to the tenant session with its connection pool. No client created by a request is ever freed, so memory and sockets grow for the life of the process.\n- **No hits.** `RateClient` uses the default identity-based hash, and every request creates a new instance, so the key is always new. The cache never returns a stored value, which is why the partner is called every time.\n\nFixes, keeping one client per request:\n\n- Cache on what the result really depends on: a module-level function such as `@functools.lru_cache(maxsize=1024)` on `fetch_rate(pair, day)`, or a TTL cache keyed by `(pair, day)`, with the session passed separately and not part of the key.\n- If a per-instance cache is wanted, keep a dictionary on the instance, so it dies with the instance.\n\nThe Python FAQ discusses this exact trade-off ("How do I cache method calls?"), and Ruff and flake8-bugbear flag `cache` or `lru_cache` on methods as B019.',
    productionImplications:
      'Unbounded caches keyed by objects are a common cause of slow memory growth that only shows after hours or days, and container restarts hide it. Here it also exhausts sockets and partner rate limits, because the cache achieves nothing. When adding a cache, decide what the key really is, bound its size, set a time to live for data that changes (exchange rates do), and export its hit ratio: a hit ratio near zero is the clearest symptom of a key that includes something unique per call. `tracemalloc` snapshots or `gc.get_referrers` on a leaked client would point straight at the cache.',
    misconceptions: [
      {
        claim: '`functools.cache` on a method creates a separate cache for each instance.',
        correction: 'There is one cache on the function object, shared by all instances, and `self` is part of every key, so the cache keeps every instance alive.',
      },
      {
        claim: 'An unbounded cache is harmless when the number of distinct real-world keys is small.',
        correction: 'The number of distinct *argument tuples* is what counts. One argument that is unique per call, such as a fresh object, makes the cache grow without limit.',
      },
    ],
    modelAnswer:
      'It is the functools.cache decorator on the method. That cache lives on the function, which is shared by all instances, and self is part of the key. So every request\'s client, with its session and connection pool, stays referenced by the cache forever, which explains the memory and socket growth. And since each request creates a new client with an identity hash, the key is always new, so the cache never hits and we call the partner every time. I would keep the per-request client and move caching to a module-level function keyed by pair and day, bounded and with a time to live because rates change.',
    followUps: [
      {
        prompt: 'Why is `functools.cached_property` not affected by the same leak?',
        difficulty: 'advanced',
        keyPoints: [
          'It stores the computed value in the instance\'s own `__dict__`',
          'The cached value lives and dies with the instance; nothing global references the instance',
          'It caches one value per instance and takes no arguments, so it does not replace an argument-keyed cache',
        ],
      },
      {
        prompt: 'The service runs eight worker processes. What does that imply for the fixed module-level cache, and when would you move to a shared cache?',
        difficulty: 'expert',
        keyPoints: [
          'Each process has its own cache, so the partner sees up to eight misses per key and the processes can briefly disagree',
          'For about 200 keys a day, per-process caching is usually acceptable and avoids a network hop',
          'A shared cache such as Redis gives one miss per key and consistent values but adds latency, a dependency and a failure mode',
          'Protect against a stampede when a popular key expires: single-flight per process, or a lock or early refresh in the shared cache',
        ],
      },
    ],
    prerequisites: ['Decorators', 'Hashing and identity', 'Reference counting'],
    versions: [{ tech: 'Python', range: '3.9+', note: '`functools.cache` was added in 3.9; `lru_cache` behaves the same way on methods.' }],
    references: [
      { title: 'functools.cache and functools.lru_cache', url: 'https://docs.python.org/3/library/functools.html#functools.lru_cache', kind: 'official' },
      { title: 'Python FAQ: How do I cache method calls?', url: 'https://docs.python.org/3/faq/programming.html#how-do-i-cache-method-calls', kind: 'official' },
    ],
    hints: ['Where does the cache dictionary live, and what is in its key?', 'How many `RateClient` instances exist after a thousand requests?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'python-functions-008',
    tags: ['exception-groups', 'except-star', 'pep-654', 'exceptions'],
    difficulty: 'advanced',
    format: 'predict-output',
    interaction: 'single',
    title: 'Handling an exception group with except star clauses',
    prompt: 'What does this program print on Python 3.11 or later?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          def settle(batch):
              try:
                  raise ExceptionGroup(
                      "settlement",
                      [ValueError("bad amount"), KeyError("iban"), ValueError("bad date"), TypeError("bad row")],
                  )
              except* ValueError as eg:
                  print("values:", len(eg.exceptions))
              except* KeyError as eg:
                  print("keys:", len(eg.exceptions))
              print("settled")


          try:
              settle([])
          except Exception as exc:
              print(type(exc).__name__, [type(e).__name__ for e in exc.exceptions])
        `,
        expectedOutput: "values: 2\nkeys: 1\nExceptionGroup ['TypeError']\n",
      },
    ],
    options: [
      {
        id: 'a',
        text: "`values: 2`, `keys: 1`, `settled`",
        rationale:
          'Unmatched exceptions are not dropped. The `TypeError` matches no `except*` clause, so it is re-raised in a new group and `settled` is never reached.',
      },
      {
        id: 'b',
        text: "`values: 2`, then `ExceptionGroup ['KeyError', 'TypeError']`",
        rationale:
          'This applies the rule of ordinary `except`, where only the first matching clause runs. With `except*`, every clause that matches part of the group runs.',
      },
      {
        id: 'c',
        text: "`values: 1`, `values: 1`, `keys: 1`, `ExceptionGroup ['TypeError']`",
        rationale:
          'An `except*` clause runs at most once. It receives a group containing all matching exceptions, here both `ValueError`s.',
      },
      {
        id: 'd',
        text: "`values: 2`, `keys: 1`, `ExceptionGroup ['TypeError']`",
        rationale:
          'Correct. The `ValueError` clause gets a group of two, the `KeyError` clause a group of one, and the unhandled `TypeError` propagates wrapped in an `ExceptionGroup`.',
      },
      {
        id: 'e',
        text: "`values: 2`, `keys: 1`, then the last `print` fails because a bare `TypeError` has no `exceptions` attribute",
        rationale:
          'The leftover exception is not unwrapped, even when only one remains. What escapes the `try` is an exception group, which has an `exceptions` attribute.',
      },
    ],
    answer: 'd',
    explanation:
      'PEP 654 added `ExceptionGroup` and `except*` in Python 3.11 for code that can fail in several independent ways at once, such as concurrent tasks or batch validation.\n\nThe rules for a `try` with `except*` clauses:\n\n- Each clause is tried **in order** against what is still unhandled. If any exceptions in the group match its type, the clause runs **once**, and the variable is bound to an exception group containing only the matching ones (`split` semantics, nested groups included).\n- Several clauses can run for one group: here both the `ValueError` clause (two exceptions) and the `KeyError` clause (one).\n- Whatever no clause handles is **re-raised as an exception group** after the clauses finish, so the code after the `try` does not run. The leftover `TypeError` reaches the caller inside an `ExceptionGroup`.\n\nThe caller\'s plain `except Exception` catches the group, because `ExceptionGroup` derives from `Exception`.',
    productionImplications:
      'Exception groups appear in application code mostly through `asyncio.TaskGroup` (3.11+), which raises an `ExceptionGroup` when tasks fail. A plain `except ValueError:` around a task group does **not** catch a `ValueError` raised inside a task, because what propagates is the group; handlers must use `except*` or inspect the group. Logging and error-tracking code should record every member of a group, not only its summary message. When an `except*` clause handles some errors and others propagate, the remaining group still needs a handler further up, or the request fails with all the details intact.',
    misconceptions: [
      {
        claim: 'With `except*`, only the first matching clause runs, as with `except`.',
        correction: 'Every clause that matches some of the remaining exceptions runs once, in order.',
      },
      {
        claim: 'Exceptions that no `except*` clause matches are discarded.',
        correction: 'They are re-raised together as an exception group after the clauses run.',
      },
    ],
    modelAnswer:
      'It prints values two, keys one, and then the caller prints ExceptionGroup with a list holding TypeError. Each except star clause runs once with a sub-group of the matching exceptions, so the ValueError clause sees both value errors and the KeyError clause sees one. Unlike plain except, several clauses can run. The TypeError matches nothing, so it is re-raised as a new exception group, settled is never printed, and the caller\'s except Exception catches the group. This matters with asyncio TaskGroup, where a plain except ValueError does not catch errors from the tasks.',
    followUps: [
      {
        prompt: 'Code inside an `asyncio.TaskGroup` has `try: ... except TimeoutError:` around the whole group, and a task times out. Why is the handler skipped, and how do you fix it?',
        difficulty: 'advanced',
        keyPoints: [
          'The task group cancels the remaining tasks and raises an `ExceptionGroup` containing the `TimeoutError`',
          'A plain `except TimeoutError` does not match an `ExceptionGroup`',
          'Use `except* TimeoutError`, or handle the timeout inside the task itself',
          'Decide whether one task\'s failure should cancel the others; if not, catch inside the task or use `gather(..., return_exceptions=True)`',
        ],
      },
      {
        prompt: 'Can you use `break`, `continue` or `return` inside an `except*` clause, and why was it designed that way?',
        difficulty: 'expert',
        keyPoints: [
          'No: they are a `SyntaxError` inside `except*`',
          'Several clauses may need to run for one group, and the unhandled rest must still be re-raised',
          'Jumping out of one clause would skip the other handlers and silently drop unhandled exceptions',
          'Record state in the clause and act on it after the `try` statement',
        ],
      },
    ],
    prerequisites: ['try and except', 'Exception hierarchy'],
    versions: [{ tech: 'Python', range: '3.11+', note: '`ExceptionGroup`, `BaseExceptionGroup` and `except*` were added by PEP 654.' }],
    references: [
      { title: 'PEP 654: Exception Groups and except*', url: 'https://peps.python.org/pep-0654/', kind: 'spec' },
      {
        title: 'Python tutorial: Raising and handling multiple unrelated exceptions',
        url: 'https://docs.python.org/3/tutorial/errors.html#raising-and-handling-multiple-unrelated-exceptions',
        kind: 'official',
      },
    ],
    hints: ['How many times can one `except*` clause run, and with what?', 'What happens to the part of the group that no clause matched?'],
    estimatedSeconds: 110,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'python-functions-009',
    tags: ['arguments', 'keyword-only', 'args-kwargs', 'defaults'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'Positional, keyword-only and variadic parameters',
    prompt:
      'What does this program print on Python 3.11?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          def charge(amount, currency="EUR", *tags, retries=3, **meta):
              return amount, currency, tags, retries, meta


          print(charge(10, "USD", "web", 5))
          print(charge(10, retries=1, source="api"))
          try:
              charge(currency="USD")
          except TypeError as exc:
              print(type(exc).__name__)
        `,
        expectedOutput: '(10, \'USD\', (\'web\', 5), 3, {})\n(10, \'EUR\', (), 1, {\'source\': \'api\'})\nTypeError\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`(10, \'USD\', (\'web\', 5), 3, {})`, `(10, \'EUR\', (), 1, {\'source\': \'api\'})`, `TypeError`',
        rationale:
          'Correct. Extra positional arguments after `currency` are collected into the tuple `tags`; `retries` is keyword-only, so it keeps its default unless named; unknown keywords go into `meta`; omitting the required `amount` raises `TypeError`.',
      },
      {
        id: 'b',
        text: '`(10, \'USD\', (\'web\',), 5, {})`, `(10, \'EUR\', (), 1, {\'source\': \'api\'})`, `TypeError`',
        rationale:
          '`retries` comes after `*tags`, so it can only be given by keyword. A fourth positional value joins `tags`; it never reaches `retries`.',
      },
      {
        id: 'c',
        text: '`(10, \'USD\', (\'web\', 5), 3, {})`, `(10, \'EUR\', (), 1, {})`, `TypeError`',
        rationale:
          'Keyword arguments that match no named parameter are collected into the `**meta` dictionary; they are not discarded.',
      },
      {
        id: 'd',
        text: '`(10, \'USD\', (\'web\', 5), 3, {})`, `(10, \'EUR\', (), 1, {\'source\': \'api\'})`, `KeyError`',
        rationale:
          'Failing to supply a required parameter is a call-binding error, reported as `TypeError` (missing 1 required positional argument), not a `KeyError`.',
      },
      {
        id: 'e',
        text: '`(10, \'USD\', \'web\', 5, {})`, `(10, \'EUR\', (), 1, {\'source\': \'api\'})`, `TypeError`',
        rationale:
          '`*tags` always produces a tuple, and `5` would not stay a separate positional value or reach `retries`: every extra positional value goes into `tags`.',
      },
    ],
    answer: 'a',
    explanation:
      'Python binds a call to a signature in a fixed order.\n\n1. Positional arguments fill the positional parameters from left to right (`amount`, `currency`).\n2. Any extra positional arguments are collected into the tuple named after `*` (`tags`).\n3. Parameters after `*tags` are **keyword-only**: they can be supplied only by name, otherwise they use their default (`retries=3`).\n4. Keyword arguments that match no parameter are collected into the dictionary named after `**` (`meta`).\n5. A required parameter with no value (here `amount`) makes the call fail with `TypeError`.\n\nA bare `*` (as in `def f(a, *, b)`) makes later parameters keyword-only without collecting extra positionals, and a `/` makes earlier parameters positional-only (Python 3.8+).',
    productionImplications:
      'Keyword-only parameters make call sites readable and let you add options later without breaking callers: `retry(fn, attempts=3)` cannot be misread as a positional flag. `*args, **kwargs` is the standard way to forward arguments (in decorators and wrappers), but it hides the signature, so prefer explicit parameters in your own APIs. A `TypeError` from a bad call is raised before the function body runs, which is why such errors usually point at the caller.',
    misconceptions: [
      {
        claim: 'A parameter written after *args can still be passed positionally.',
        correction:
          'Parameters after `*args` are keyword-only. Extra positional values always go into `args`.',
      },
      {
        claim: '**kwargs silently drops unknown keyword arguments.',
        correction:
          'They are collected into a dictionary. Without `**kwargs`, an unknown keyword raises `TypeError`.',
      },
    ],
    modelAnswer:
      'Positional arguments fill amount and currency, and the remaining positional ones are collected into the tags tuple. Retries sits after the star, so it is keyword-only and keeps its default of three unless I name it, and unknown keywords such as source end up in the meta dictionary. Calling without the required amount raises a TypeError before the body runs.',
    followUps: [
      {
        prompt: 'When would you make a parameter positional-only or keyword-only in a public function?',
        difficulty: 'intermediate',
        keyPoints: [
          'Keyword-only for options and flags so call sites stay readable and new options do not break callers',
          'Positional-only (`/`) when the parameter name is not part of the API, for example to allow renaming',
          'Both are enforced at call time with `TypeError`',
        ],
      },
    ],
    prerequisites: ['Functions', 'Names and objects'],
    versions: [{ tech: 'Python', range: '3.x' }],
    references: [
      { title: 'The Python Tutorial: More on defining functions', url: 'https://docs.python.org/3/tutorial/controlflow.html#more-on-defining-functions', kind: 'official' },
      { title: 'The Python Language Reference: Calls', url: 'https://docs.python.org/3/reference/expressions.html#calls', kind: 'spec' },
    ],
    hints: ['Which parameters can only be reached by name?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', fingerprint: 'c5a469ad5746e167', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed', 'output'], limitations: 'Code run on Python 3.11.2 and the keyed output matches; key, distractors and claims checked against the cited docs.python.org pages. Production-implications text is editorial and was not checked against sources. Not run on 3.12 or later.' },
  },
  {
    id: 'python-functions-010',
    tags: ['scope', 'legb', 'global', 'nonlocal', 'unbound-local-error'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'Assigning to a name that exists at module level',
    prompt:
      'What does this program print on Python 3.11?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          total = 0


          def add(n):
              total += n
              return total


          def read():
              return total


          try:
              add(5)
          except UnboundLocalError as exc:
              print(type(exc).__name__)
          print(read())


          def make_counter():
              count = 0

              def inc():
                  nonlocal count
                  count += 1
                  return count

              return inc


          c = make_counter()
          c()
          print(c())
        `,
        expectedOutput: 'UnboundLocalError\n0\n2\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`UnboundLocalError`, `0`, `2`',
        rationale:
          'Correct. Assigning to `total` inside `add` makes it local for the whole function, so reading it before assignment fails. `read` only reads, so it finds the global `0`. `nonlocal` lets `inc` rebind the enclosing `count`, so the second call returns 2.',
      },
      {
        id: 'b',
        text: '`5`, `2` (no error is raised)',
        rationale:
          'This assumes that `total += n` updates the global because a global of that name exists. Without a `global` declaration, any assignment in the function body makes the name local, so `add` raises.',
      },
      {
        id: 'c',
        text: '`UnboundLocalError`, `5`, `2`',
        rationale:
          'The error means `add` never completed, so the global `total` was not modified and `read()` still returns `0`.',
      },
      {
        id: 'd',
        text: '`UnboundLocalError`, `0`, `1`',
        rationale:
          '`c()` is called twice, and `nonlocal` makes both calls update the same enclosing `count`, so the printed second result is `2`. Without `nonlocal`, `count += 1` would itself raise `UnboundLocalError`.',
      },
    ],
    answer: 'a',
    explanation:
      'Python decides whether a name is local **when the function is compiled**: if the body assigns to it anywhere (including `+=`), it is local to that function for the whole body. Reading `total` in `add` before the assignment therefore finds an unbound local, not the global, and raises `UnboundLocalError` (a subclass of `NameError`).\n\nName lookup follows **LEGB**: Local, Enclosing function scopes, Global (module) and Built-in. `read` only reads `total`, so lookup falls through to the module global, which is still 0.\n\nTo rebind instead of read, declare the scope: `global total` in `add`, or `nonlocal count` in the nested function `inc`. `nonlocal` refers to a variable of an enclosing function, which is how a closure keeps state between calls.',
    productionImplications:
      'This error appears when someone adds an assignment to a function that used to only read a module variable. Prefer passing values in and returning results; module-level mutable state changed through `global` is hard to test and unsafe across threads. A closure with `nonlocal` is a lightweight way to keep a counter or a cache, though a small class is often clearer. Shadowing built-ins by accident (`list = [...]`, `id = 5`) is the same lookup rule at work.',
    misconceptions: [
      {
        claim: 'A function can read a global and then modify it with += without any declaration.',
        correction:
          'Any assignment makes the name local for the whole function. Declare `global` or `nonlocal`, or avoid rebinding.',
      },
      {
        claim: 'UnboundLocalError means the variable was never defined anywhere.',
        correction:
          'It means a local of that name exists in this function but had no value yet; a global with the same name does not help.',
      },
    ],
    modelAnswer:
      'Python decides scope at compile time. Because add assigns to total, total is local for the whole function and reading it first raises UnboundLocalError, so the global stays zero and read returns zero. Lookup goes local, enclosing, global, built-in. The counter uses nonlocal to rebind the enclosing count, so two calls give two.',
    followUps: [
      {
        prompt: 'How would you avoid both `global` and `nonlocal` in this code, and why?',
        difficulty: 'intermediate',
        keyPoints: [
          'Pass the current value as an argument and return the new one, or keep state on an object',
          'Explicit data flow is easier to test and does not depend on hidden module state',
          'Use `global` only for deliberate module-level configuration set once at startup',
        ],
      },
    ],
    prerequisites: ['Functions'],
    versions: [{ tech: 'Python', range: '3.x' }],
    references: [
      { title: 'The Python Tutorial: Python scopes and namespaces', url: 'https://docs.python.org/3/tutorial/classes.html#python-scopes-and-namespaces', kind: 'official' },
      { title: 'The Python Language Reference: Naming and binding', url: 'https://docs.python.org/3/reference/executionmodel.html#naming-and-binding', kind: 'spec' },
      { title: 'Python FAQ: Why am I getting an UnboundLocalError?', url: 'https://docs.python.org/3/faq/programming.html#why-am-i-getting-an-unboundlocalerror-when-the-variable-has-a-value', kind: 'official' },
    ],
    hints: ['Is `total` local or global inside `add`, and when is that decided?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', fingerprint: '871710a0a178e0ff', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed', 'output'], limitations: 'Code run on Python 3.11.2 and the keyed output matches; key, distractors and claims checked against the cited docs.python.org pages. Production-implications text is editorial and was not checked against sources. Not run on 3.12 or later.' },
  },
  {
    id: 'python-functions-011',
    tags: ['iteration', 'comprehensions', 'generator-expressions', 'zip', 'enumerate'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'List comprehension, generator expression, enumerate and zip',
    prompt:
      'What does this program print on Python 3.11?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          prices = [3, 8, 5, 12]
          doubled = [p * 2 for p in prices]
          lazy = (p * 2 for p in prices)
          prices.append(20)
          print(len(doubled), sum(lazy), sum(lazy))
          for i, (a, b) in enumerate(zip(prices, "xyz"), start=1):
              print(i, a, b)
        `,
        expectedOutput: '4 96 0\n1 3 x\n2 8 y\n3 5 z\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`4 96 0`, then `1 3 x`, `2 8 y`, `3 5 z`',
        rationale:
          'Correct. The list comprehension ran at once over four items. The generator expression runs only when consumed, so it sees the appended 20: 2 * (3 + 8 + 5 + 12 + 20) = 96. A second `sum` finds it exhausted. `zip` stops at the shortest input, and `enumerate(..., start=1)` numbers from 1.',
      },
      {
        id: 'b',
        text: '`5 96 0`, then `1 3 x`, `2 8 y`, `3 5 z`',
        rationale:
          'The list comprehension was evaluated before `prices.append(20)`, so `doubled` has four items. Only the lazy generator reflects the later change.',
      },
      {
        id: 'c',
        text: '`4 76 76`, then `1 3 x`, `2 8 y`, `3 5 z`',
        rationale:
          'This assumes the generator captured the four original values and can be summed repeatedly. It reads `prices` while it runs, so it sees 20, and it is single-use.',
      },
      {
        id: 'd',
        text: '`4 96 96`, then `1 3 x`, `2 8 y`, `3 5 z`',
        rationale:
          'A generator expression produces its values once. After the first `sum` it is exhausted, so a second `sum` returns 0 without an error.',
      },
      {
        id: 'e',
        text: '`4 96 0`, then `1 3 x`, `2 8 y`, `3 5 z`, `4 12 None`',
        rationale:
          '`zip` stops when the shortest iterable is exhausted (`"xyz"` has three characters); it does not pad with `None` (that is `itertools.zip_longest`).',
      },
    ],
    answer: 'a',
    explanation:
      'A **list comprehension** builds the whole list immediately: `doubled` holds four doubled values before `append(20)` runs. A **generator expression** (parentheses) builds an iterator that computes values on demand. Its outermost iterable (`prices`) is evaluated when the expression is created, but the list is only read while the generator runs, so the appended 20 is included when `sum(lazy)` runs: 6 + 16 + 10 + 24 + 40 = 96.\n\nIterators are single-use. The first `sum` consumes the generator; the second `sum` finds it empty and returns 0, with no error.\n\n`enumerate(iterable, start=1)` yields `(index, item)` pairs, and `zip` pairs items until the shortest input ends, so only three lines are printed. Both are lazy: they create iterators, not lists.',
    productionImplications:
      'Generator expressions let you aggregate large inputs in constant memory (`sum(len(line) for line in f)`), but the single-use rule causes a classic bug: passing a generator to two consumers, or logging it and then using it. Comprehensions are the clearer choice when you need the data twice. `zip` silently truncating mismatched inputs can drop records; `zip(a, b, strict=True)` (Python 3.10+) raises `ValueError` on a length mismatch instead.',
    misconceptions: [
      {
        claim: 'A generator expression holds a snapshot of the values it will produce.',
        correction:
          'It computes values when consumed, from whatever the underlying iterable holds at that time.',
      },
      {
        claim: 'zip pads shorter inputs with None.',
        correction:
          'It stops at the shortest input. Use itertools.zip_longest for padding, or strict=True to detect mismatches.',
      },
    ],
    modelAnswer:
      'The list comprehension is evaluated immediately, so it has four doubled values. The generator expression is lazy and reads the list when summed, so it includes the appended twenty and gives ninety-six; once consumed it is exhausted, so the second sum is zero. Zip stops at the shortest input, so only three pairs print, numbered from one by enumerate.',
    followUps: [
      {
        prompt: 'When is `zip(a, b, strict=True)` the right choice?',
        difficulty: 'intermediate',
        keyPoints: [
          'When the two inputs must have equal length and a mismatch is a bug, such as parallel columns',
          'It raises `ValueError` instead of silently dropping the extra items (Python 3.10+)',
          'For unequal lengths on purpose use `itertools.zip_longest` with a fill value',
        ],
      },
    ],
    prerequisites: ['Built-in types', 'Functions'],
    versions: [{ tech: 'Python', range: '3.10+ for zip(strict=True)' }],
    references: [
      { title: 'The Python Tutorial: List comprehensions', url: 'https://docs.python.org/3/tutorial/datastructures.html#list-comprehensions', kind: 'official' },
      { title: 'The Python Language Reference: Generator expressions', url: 'https://docs.python.org/3/reference/expressions.html#generator-expressions', kind: 'spec' },
      { title: 'The Python Standard Library: zip', url: 'https://docs.python.org/3/library/functions.html#zip', kind: 'official' },
    ],
    hints: ['Which of the two is evaluated before `append`, and which one after?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', fingerprint: '0b65b571fd2ee027', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed', 'output'], limitations: 'Code run on Python 3.11.2 and the keyed output matches; key, distractors and claims checked against the cited docs.python.org pages. Production-implications text is editorial and was not checked against sources. Not run on 3.12 or later.' },
  },
  {
    id: 'python-functions-012',
    tags: ['exceptions', 'try-except', 'else', 'finally', 'control-flow'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'Order of except, else and finally clauses',
    prompt:
      'What does this program print on Python 3.11?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          def parse(raw):
              try:
                  value = int(raw)
              except ValueError:
                  print("bad")
                  return None
              except Exception:
                  print("other")
              else:
                  print("ok")
                  return value
              finally:
                  print("done")


          print(parse("7"))
          print(parse("x"))
          print(parse(None))
        `,
        expectedOutput: 'ok\ndone\n7\nbad\ndone\nNone\nother\ndone\nNone\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`ok`, `done`, `7`, `bad`, `done`, `None`, `other`, `done`, `None`',
        rationale:
          'Correct. `else` runs only when `try` raised nothing, and `finally` runs on every path, including before a `return` takes effect. `int(\'x\')` raises `ValueError`; `int(None)` raises `TypeError`, which only the second clause matches; that clause does not return, so the function returns `None`.',
      },
      {
        id: 'b',
        text: '`ok`, `7`, `done`, `bad`, `None`, `done`, `other`, `None`, `done`',
        rationale:
          '`finally` runs before the function actually returns, so `done` is printed before the caller prints the returned value, not after.',
      },
      {
        id: 'c',
        text: '`ok`, `done`, `7`, `bad`, `done`, `None`, `other`, `done`',
        rationale:
          'The last call still prints something: the function falls off its end and returns `None`, and `print(None)` outputs `None`.',
      },
      {
        id: 'd',
        text: '`done`, `ok`, `7`, `bad`, `done`, `None`, `done`, `other`, `None`',
        rationale:
          '`finally` runs last in the statement, after `else` or the matching `except`, not first.',
      },
      {
        id: 'e',
        text: '`ok`, `done`, `7`, `bad`, `done`, `None`, `bad`, `other`, `done`, `None`',
        rationale:
          'Only the first matching `except` clause runs, and a `TypeError` is not a `ValueError`, so the `bad` branch is skipped for `parse(None)`.',
      },
    ],
    answer: 'a',
    explanation:
      'The clauses of a `try` statement run in a fixed order.\n\n- The `except` clauses are tried **top to bottom** and **only the first matching one** runs. `ValueError` and `TypeError` are both `Exception` subclasses, which is why specific clauses must come before general ones.\n- `else` runs only if the `try` block finished without raising. Code there is not covered by the `except` clauses, which keeps them narrow.\n- `finally` always runs, last, even when a clause executes `return`: the return value is computed, `finally` runs, and then the function returns.\n\nSo `parse("7")` prints `ok`, `done` and returns 7. `parse("x")` prints `bad`, `done` and returns `None`. `parse(None)` raises `TypeError` in `int(None)`; it matches `except Exception`, prints `other`, then `finally` prints `done`, and the function falls off the end and returns `None`.',
    productionImplications:
      'Keep `try` blocks small and the `except` clauses specific; catching `Exception` as in the second clause above turns programming errors into logged noise unless the clause logs or re-raises. Put the success path in `else` so exceptions raised there are not mistaken for the expected failure. Use `finally` (or a context manager) for cleanup, and never `return` inside it, which discards an in-flight exception.',
    misconceptions: [
      {
        claim: 'All matching except clauses run, one after another.',
        correction:
          'Only the first matching clause runs; order them from specific to general.',
      },
      {
        claim: 'finally runs only when an exception occurred.',
        correction:
          'It runs on every exit path from the try statement, with or without an exception, and also when return, break or continue leaves it.',
      },
    ],
    modelAnswer:
      'Except clauses are checked in order and only the first match runs. Else runs only when nothing was raised, and finally runs on every path, just before the function actually returns. So seven gives ok then done, x gives bad then done, and None raises a TypeError that the generic clause handles, after which the function returns None. I would keep try blocks narrow and put the success path in else.',
    followUps: [
      {
        prompt: 'Why put code in `else` instead of at the end of the `try` block?',
        difficulty: 'intermediate',
        keyPoints: [
          'Exceptions raised in `else` are not caught by the preceding `except` clauses',
          'It makes clear which statements are expected to fail',
          'It keeps the `try` block to the minimum that can raise the handled exception',
        ],
      },
    ],
    prerequisites: ['Functions'],
    versions: [{ tech: 'Python', range: '3.x' }],
    references: [
      { title: 'The Python Tutorial: Errors and exceptions', url: 'https://docs.python.org/3/tutorial/errors.html', kind: 'official' },
      { title: 'The Python Language Reference: The try statement', url: 'https://docs.python.org/3/reference/compound_stmts.html#the-try-statement', kind: 'spec' },
    ],
    hints: ['When does `else` run, and when does `finally` run relative to a `return`?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', fingerprint: '0882816818ead66b', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed', 'output'], limitations: 'Code run on Python 3.11.2 and the keyed output matches; key, distractors and claims checked against the cited docs.python.org pages. Production-implications text is editorial and was not checked against sources. Not run on 3.12 or later.' },
  },
  {
    id: 'python-functions-013',
    tags: ['context-managers', 'contextlib', 'generators', 'cleanup'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'A generator-based context manager when the body raises',
    prompt:
      'What does this program print on Python 3.11?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          from contextlib import contextmanager


          @contextmanager
          def span(name, log):
              log.append("start " + name)
              try:
                  yield name.upper()
              finally:
                  log.append("end " + name)


          log = []
          try:
              with span("load", log) as label:
                  log.append("body " + label)
                  raise RuntimeError("boom")
          except RuntimeError as exc:
              log.append("caught " + str(exc))
          print(log)
        `,
        expectedOutput: '[\'start load\', \'body LOAD\', \'end load\', \'caught boom\']\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`[\'start load\', \'body LOAD\', \'caught boom\']`',
        rationale:
          'This is what would happen without the `try/finally` around `yield`. Here the `finally` block runs when `with` throws the exception into the generator, so the cleanup entry is present.',
      },
      {
        id: 'b',
        text: '`[\'start load\', \'body LOAD\', \'end load\', \'caught boom\']`',
        rationale:
          'Correct. The value yielded (`\'LOAD\'`) is bound to `label`. When the body raises, `with` calls `__exit__`, which throws the exception into the generator at the `yield`; `finally` appends `end load`, and the exception then propagates to the outer `try`.',
      },
      {
        id: 'c',
        text: '`[\'start load\', \'body LOAD\', \'end load\']`',
        rationale:
          'The `RuntimeError` is not suppressed by this context manager, so it propagates out of the `with` statement and the outer `except` runs, appending `caught boom`.',
      },
      {
        id: 'd',
        text: '`[\'start load\', \'body load\', \'end load\', \'caught boom\']`',
        rationale:
          'The `with ... as label` target is the value that was yielded, which is `name.upper()`, so the body logs `body LOAD`.',
      },
    ],
    answer: 'b',
    explanation:
      '`@contextmanager` turns a generator function with a single `yield` into a context manager. `__enter__` runs the generator up to the `yield` and returns the yielded value (`\'LOAD\'`). When the `with` block ends, `__exit__` resumes the generator.\n\nIf the body raised, `__exit__` **throws the exception into the generator at the `yield`**. The `try/finally` therefore runs the cleanup (`end load`). Because the generator does not catch the exception, it propagates out of `with` and is caught by the outer `except`.\n\nThe cleanup must be written in `try/finally` (or an `except` that re-raises). Code placed after a bare `yield` is skipped when the body raises. To suppress an exception, the generator must catch it itself.',
    productionImplications:
      'Generator-based managers are the shortest way to guarantee release of locks, files, transactions and temporary state: `with transaction(conn):` commits or rolls back whatever the body does. The common defect is a missing `try/finally`, which leaks the resource only on error paths and survives code review because the happy path works. Remember to re-raise (or let the exception propagate) after rollback; swallowing it hides failures.',
    misconceptions: [
      {
        claim: 'Code after the yield in a @contextmanager function always runs.',
        correction:
          'It runs only if the body finishes normally, unless the yield is inside try/finally.',
      },
      {
        claim: 'The with-as target is the context manager object itself.',
        correction:
          'It is whatever `__enter__` returns, which for @contextmanager is the value yielded.',
      },
    ],
    modelAnswer:
      'The decorator turns the generator into a context manager. The yielded value becomes the as-target, so the body sees LOAD. When the body raises, the exception is thrown into the generator at the yield, the finally block appends the end entry, and because the generator does not catch it the exception propagates to the outer handler. Without try finally the cleanup would be skipped on errors.',
    followUps: [
      {
        prompt: 'How would the generator change if it should swallow `KeyError` from the body?',
        difficulty: 'advanced',
        keyPoints: [
          'Catch it around the `yield` with `except KeyError:` and do not re-raise',
          'If the generator catches the exception and finishes normally, `with` treats it as handled',
          'Keep the `finally` for cleanup; suppression should be narrow and documented, or use `contextlib.suppress`',
        ],
      },
    ],
    prerequisites: ['Functions', 'Exceptions'],
    versions: [{ tech: 'Python', range: '3.x' }],
    references: [
      { title: 'The Python Standard Library: contextlib.contextmanager', url: 'https://docs.python.org/3/library/contextlib.html#contextlib.contextmanager', kind: 'official' },
      { title: 'The Python Language Reference: The with statement', url: 'https://docs.python.org/3/reference/compound_stmts.html#the-with-statement', kind: 'spec' },
    ],
    hints: ['What does `with` do with the exception when the body raises?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', fingerprint: '578b1cf347b05d3a', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed', 'output'], limitations: 'Code run on Python 3.11.2 and the keyed output matches; key, distractors and claims checked against the cited docs.python.org pages. Production-implications text is editorial and was not checked against sources. Not run on 3.12 or later.' },
  },
  {
    id: 'python-functions-014',
    tags: ['pytest', 'fixtures', 'parametrize', 'test-isolation'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Fixture lifecycle with a parametrized pytest test',
    prompt:
      'Assume pytest 8 or later with default settings. The file below is run with `pytest -q -s test_fee.py`. What does `test_events_so_far` print?',
    exhibits: [
      {
        id: 'test-file',
        kind: 'code',
        language: 'python',
        title: 'test_fee.py',
        code: code`
          import pytest

          events = []


          def apply_fee(amount):
              return max(amount - 5, 0)


          @pytest.fixture
          def conn():
              events.append("open")
              yield "conn"
              events.append("close")


          @pytest.mark.parametrize("amount, expected", [(100, 95), (0, 0), (-5, 0)])
          def test_fee(conn, amount, expected):
              events.append(f"test {amount}")
              assert apply_fee(amount) == expected


          def test_events_so_far():
              print(events)
        `,
      },
    ],
    options: [
      {
        id: 'a',
        text: '`[\'open\', \'open\', \'open\', \'test 100\', \'test 0\', \'test -5\', \'close\', \'close\', \'close\']`',
        rationale:
          'Setting up all three fixtures before any test would need a different design. By default a fixture is set up and torn down around each test, so every test is bracketed by its own open and close.',
      },
      {
        id: 'b',
        text: '`[\'open\', \'test 100\', \'close\', \'open\', \'test 0\', \'close\', \'open\', \'test -5\', \'close\']`',
        rationale:
          'Correct. The parametrized test generates three test items. Each requests `conn`, so pytest runs the code before `yield` (setup), then the test, then the code after `yield` (teardown), three times, in the order the parameters are listed.',
      },
      {
        id: 'c',
        text: '`[\'open\', \'test 100\', \'close\', \'open\', \'test 0\', \'close\', \'open\', \'test -5\']`',
        rationale:
          'Teardown for each test runs when that test finishes, before the next test starts, even if an assertion fails. By the time `test_events_so_far` begins, the third test\'s teardown has also run, so the last `close` is present.',
      },
      {
        id: 'd',
        text: '`[\'open\', \'test 100\', \'test 0\', \'test -5\', \'close\']`',
        rationale:
          'This is what one `module`-scoped fixture would produce. The default scope is `function`, so the fixture is created and finalized for each test item rather than once for the file.',
      },
    ],
    answer: 'b',
    explanation:
      'pytest builds tests from plain functions and finds fixtures by **parameter name**. `test_fee` asks for `conn`, so pytest calls the fixture before the test. In a fixture that uses `yield`, the code before `yield` is setup, the yielded value is injected, and the code after `yield` is teardown, executed when the test finishes whether it passed or failed.\n\n`@pytest.mark.parametrize` expands one function into one test item per parameter tuple (three here), and fixtures are created per test item unless a wider `scope` is declared (`scope="module"` or `"session"`). So the log shows open, test, close, three times, and then `test_events_so_far` runs fourth and prints the list. A plain `assert` is enough: pytest rewrites assertions to show the compared values on failure.',
    productionImplications:
      'Function-scoped fixtures give each test a clean resource and make tests order-independent; widen the scope (module or session) only for expensive, read-only resources such as a database container, and keep test data isolated inside it. The shared module-level list `events` is used here only to show the lifecycle: in real suites, global mutable state between tests is a common cause of order-dependent failures. Parametrization replaces loops inside tests and reports each case separately.',
    misconceptions: [
      {
        claim: 'A fixture runs once per test file unless told otherwise.',
        correction:
          'The default scope is function: once per test item. Use the scope argument to widen it.',
      },
      {
        claim: 'The code after yield in a fixture is skipped when the test fails.',
        correction:
          'Teardown runs regardless of the test outcome; failures in the test do not prevent it.',
      },
    ],
    modelAnswer:
      'The fixture has function scope, so each of the three parametrized cases gets its own setup, test body and teardown: open, test one hundred, close, and so on for zero and minus five. The next test then prints the whole list of nine entries. Code after the yield is the teardown and runs even when the assertion fails.',
    followUps: [
      {
        prompt: 'When would you use a `module` or `session` scoped fixture, and what is the risk?',
        difficulty: 'intermediate',
        keyPoints: [
          'For expensive resources such as a started container or a database schema',
          'Tests must not leave state behind, or later tests depend on earlier ones',
          'Combine with a function-scoped fixture that resets state (for example a transaction rolled back per test)',
        ],
      },
    ],
    prerequisites: ['Functions', 'Generators', 'Context managers'],
    versions: [{ tech: 'Python', range: 'pytest 8 and 9' }],
    references: [
      { title: 'pytest documentation: How to use fixtures', url: 'https://docs.pytest.org/en/stable/how-to/fixtures.html', kind: 'official' },
      { title: 'pytest documentation: How to parametrize fixtures and test functions', url: 'https://docs.pytest.org/en/stable/how-to/parametrize.html', kind: 'official' },
    ],
    hints: ['How many test items does `parametrize` create, and how often is a function-scoped fixture created?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', fingerprint: '2923b9d7b3dc89e0', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed'], limitations: 'Run with pytest 9.2.0 and `-s`: output matches option b. Fixture and parametrize behaviour read in the pytest docs; pytest 8 was not run. Production advice is editorial and not checked.' },
  },
])
