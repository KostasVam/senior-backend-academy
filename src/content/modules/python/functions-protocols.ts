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
])
