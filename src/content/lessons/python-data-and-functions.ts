import { defineLessons } from '../define'

/**
 * Python fundamentals, first lesson (Part 4.1): built-in types and collections, functions and
 * arguments, scope and closures, iteration and generators. Every practice step reuses an
 * existing mapped item; the lesson adds the explanations, a diagram and two worked examples.
 */
export default defineLessons([
  {
    id: 'python-data-and-functions',
    title: 'Python data types, functions, scope and iteration',
    objectives: [
      { concept: 'python-built-in-types', objective: 'pbt-scalars' },
      { concept: 'python-built-in-types', objective: 'pbt-collections' },
      { concept: 'python-functions-and-scope', objective: 'pfs-parameters' },
      { concept: 'python-functions-and-scope', objective: 'pfs-binding' },
      { concept: 'python-functions-and-scope', objective: 'pfs-scope' },
      { concept: 'python-iteration-and-generators', objective: 'pig-iterate' },
      { concept: 'python-iteration-and-generators', objective: 'pig-protocol' },
      { concept: 'python-iteration-and-generators', objective: 'pig-generators' },
    ],
    level: 2,
    prerequisites: ['python-names-and-mutability'],
    minutes: 60,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['python-names-and-mutability'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: which Python collection fits',
        items: [{ kind: 'question', id: 'algorithms-complexity-006' }],
      },
      {
        id: 'types-and-collections',
        type: 'explanation',
        title: 'Built-in types and the four core collections',
        depths: {
          refresher: [
            '- **Numbers:** `int` has unlimited size; `/` always gives a `float`, `//` floors (`-7 // 2` is `-4`). `float` is binary, so `0.1 + 0.2 != 0.3`.',
            '- **`str`** is text (Unicode code points) and **`bytes`** is raw data (integers 0 to 255). Convert explicitly with `encode` and `decode`. Both are **immutable**: methods return new objects.',
            '- **`None`** is the single "no value" object; compare with `is None`.',
            '- **Truthiness:** zero, `None` and empty containers are false; everything else is true, including `"0"` and `[0]`.',
            '- **`list`** ordered, mutable, O(n) membership. **`tuple`** ordered, immutable. **`dict`** key to value, insertion ordered, expected O(1) lookup, keys must be hashable. **`set`** unique hashable items, expected O(1) membership, no order.',
            '- `dict.get(k, default)` never inserts; `setdefault` does. `keys()`, `values()` and `items()` are live views. Sets support `|`, `&` and `-`.',
          ].join('\n'),
          foundational: [
            'Every value in Python is an object with a type, and the built-in types cover most day-to-day data.',
            '',
            '**Numbers.** `int` has no fixed size (`2 ** 100` works). Division with `/` always produces a `float`; `//` is floor division and rounds toward negative infinity, so `-7 // 2` is `-4`. A `float` is a binary floating-point number, so `0.1 + 0.2` is `0.30000000000000004`; use `decimal.Decimal` for money.',
            '',
            '**Text and bytes.** A `str` is a sequence of Unicode characters; a `bytes` object is a sequence of integers between 0 and 255. They are different types: `"é"` has length 1, its UTF-8 encoding `b"\\xc3\\xa9"` has length 2, and indexing `bytes` gives an `int`. Convert with `s.encode("utf-8")` and `b.decode("utf-8")`. Both types are **immutable**, so `s.upper()` returns a new string and leaves `s` alone. Slicing (`s[0:6]`, `s[-4:]`, `s[::-1]`) also creates a new object.',
            '',
            '**`None` and truthiness.** `None` is the one object meaning "no value", and functions without a `return` give it back. In a condition, the values `0`, `0.0`, `None`, `""`, `[]`, `()`, `{}` and `set()` are false, and everything else is true. Truthiness looks at emptiness and zero, never at meaning: `"0"` and `"False"` are true.',
            '',
            '**Collections.** Choose by four questions: is order meaningful, may it change, are items unique, and how will I look things up?',
            '',
            '- **`list`**: ordered and mutable. Appending is cheap; searching for a value (`x in items`) compares one element after another, O(n). Removing from the front (`pop(0)`) shifts every element, O(n).',
            '- **`tuple`**: ordered and immutable, for fixed-size records and as dictionary keys (if its items are hashable).',
            '- **`dict`**: maps hashable keys to values and remembers insertion order. Lookup is expected O(1) because it is a hash table. `d.get(k)` returns `None` for a missing key; `d.setdefault(k, v)` inserts `v` if the key is missing and returns the stored value. `keys()`, `values()` and `items()` return live views, not copies.',
            '- **`set`**: unique hashable items with expected O(1) membership, and no order. `a | b` is the union, `a & b` the intersection and `a - b` the difference.',
            '',
            "Mutable objects are not hashable: `{[1]: 2}` and `hash((1, [2]))` both raise `TypeError: unhashable type: 'list'`.",
            '',
            '**Common misconceptions.** A non-empty string such as `"0"` is not false. String methods do not modify the string. `dict.keys()` is not a snapshot. A `set` does not preserve the order in which items were added, so never rely on its iteration order.',
          ].join('\n'),
          production: [
            '- **Replace list scans with set or dict lookups.** `x in big_list` inside a loop is the commonest accidental quadratic in Python services. Build a `set` or `dict` once, then look up.',
            '- **Do not use `list.pop(0)` as a queue.** Use `collections.deque` and `popleft()`.',
            '- **Parse, do not test truthiness, at boundaries.** `if value:` rejects a legitimate `0` and accepts the string `"false"`. Compare with `is None` or parse the text.',
            '- **Decode bytes at the edge.** Sockets, files in binary mode and hash functions return `bytes`; decode with an explicit encoding.',
            '- **Never depend on set order** in output, tests or serialization; sort first when determinism matters.',
          ].join('\n'),
        },
        simplifications: [
          'Costs are the expected or amortized costs of CPython; the worst case of hash lookups is not discussed.',
          'Python 3.7 and later guarantee dictionary insertion order; earlier versions are not considered.',
        ],
      },
      {
        id: 'dedupe-worked',
        type: 'worked-example',
        title: 'Worked example: unique ids in first-seen order',
        problem:
          'A feed contains payment ids with duplicates: `["c7", "a2", "c7", "b9", "a2"]`. Produce the list of distinct ids in the order each one first appeared, in linear time.',
        assumptions: [
          'The ids are strings, so they are hashable.',
          'CPython 3.7 or later, where dictionaries keep insertion order.',
        ],
        steps: [
          {
            text: 'List what the result needs: no duplicates, and the order of first appearance.',
            why: 'Choosing a collection starts from the requirements. Uniqueness suggests a set or the keys of a dict; order narrows it down.',
            state: 'unique + ordered',
          },
          {
            text: 'Rule out `set`: it gives uniqueness but has no defined order. Rule out a list with `in` checks: it keeps order but searches the list for every id, O(n) each.',
            why: 'Each candidate fails one requirement or the cost goal; naming why prevents picking one that merely looks right on a small input.',
          },
          {
            text: 'Use a `dict`: its keys are unique, it remembers insertion order, and inserting an existing key does not move it. `dict.fromkeys(ids)` builds a dictionary whose keys are the ids.',
            why: 'The dict gives both properties at once with expected O(1) insertion.',
            code: {
              language: 'python',
              code: 'ids = ["c7", "a2", "c7", "b9", "a2"]\nunique = list(dict.fromkeys(ids))',
            },
            state: 'dict keys: c7, a2, b9',
          },
          {
            text: 'Write the alternative with an explicit `seen` set and an output list, and say when it is preferable. Complete the loop yourself before reading the answer.',
            why: 'The explicit loop is easier to extend (filtering, logging) and shows the same idea: the set answers "seen before?" in O(1), the list keeps the order.',
            learnerCompletes: true,
            code: {
              language: 'python',
              code: 'seen = set()\nout = []\nfor i in ids:\n    if i not in seen:\n        seen.add(i)\n        out.append(i)',
            },
          },
        ],
        result:
          "Both versions give `['c7', 'a2', 'b9']` and run in O(n) for n ids, instead of O(n squared) for a list-based membership check.",
        incorrectApproach: {
          approach: '`list(set(ids))`, which looks correct on the sample.',
          whyItFails:
            'A set has no order guarantee. The result may happen to look right in one run and differ in another: string hashes are randomized per process, so the iteration order of a set of strings can change between runs.',
        },
        next: { kind: 'question', id: 'python-object-010' },
      },
      {
        id: 'functions-and-arguments',
        type: 'explanation',
        title: 'Functions: parameters, defaults and how arguments are bound',
        depths: {
          refresher: [
            '- A `def` statement creates a function object when it runs. A function without `return` returns `None`.',
            '- Arguments bind to parameters in order: positional first, then keywords. Defaults fill what is missing.',
            '- `*args` collects extra positional arguments into a tuple; `**kwargs` collects unknown keywords into a dict. Parameters after `*` or `*args` are **keyword-only**; a `/` makes earlier ones positional-only.',
            '- A bad call raises `TypeError` before the body runs.',
            '- **Defaults are evaluated once**, when `def` runs. A mutable default is shared by all calls; use `None` as a sentinel.',
            "- Parameters are bound to the caller's objects: rebinding a parameter is invisible to the caller, mutating the object is visible.",
          ].join('\n'),
          foundational: [
            'A function is an object created when the `def` statement is executed. Calling it binds each argument to a parameter, runs the body in a new local namespace, and returns the value of `return`, or `None` when the body ends without one.',
            '',
            'Python binds a call to a signature in a fixed order: positional arguments fill positional parameters left to right; extra positional arguments go into the tuple named after `*`; keyword arguments are matched by name; defaults fill parameters that were not supplied; and keywords matching no parameter go into the dict named after `**`. A required parameter without a value raises `TypeError`.',
            '',
            'Parameters that follow `*args` (or a bare `*`) are **keyword-only**: they can be given only by name. That is the right shape for options and flags, because `retry(call, attempts=3)` cannot be misread. A `/` in the signature (`def f(a, /, b)`) makes the parameters before it positional-only.',
            '',
            "```python\ndef charge(amount, currency=\"EUR\", *tags, retries=3, **meta):\n    return amount, currency, tags, retries, meta\n\ncharge(10, \"USD\", \"web\", 5)       # (10, 'USD', ('web', 5), 3, {})\ncharge(10, retries=1, source=\"api\")  # (10, 'EUR', (), 1, {'source': 'api'})\n```",
            '',
            '**Defaults are evaluated once.** The expression `[]` in `def f(x, items=[])` runs when `def` runs, and the resulting list is stored on the function. Every call that omits `items` receives that same list, so appends accumulate. Immutable defaults (numbers, strings, `None`, tuples) are safe because nothing can change them. The idiom is `items=None` followed by `if items is None: items = []`.',
            '',
            '**Arguments are bound by assignment.** The parameter name is bound to the same object the caller passed. Assigning to the parameter inside the function only rebinds the local name; mutating the object (`items.append(...)`) is visible to the caller. There is no pass by value and no pass by reference in the C++ sense.',
            '',
            '**Common misconceptions.** Defaults are not re-evaluated on each call. A parameter written after `*args` cannot be passed positionally. `**kwargs` does not discard unknown keywords: it stores them in a dict, and a function without it raises `TypeError` for them.',
          ].join('\n'),
          mechanism: [
            'The default values live in `function.__defaults__` (positional parameters) and `function.__kwdefaults__` (keyword-only parameters). You can see the shared list directly: after `def f(x, items=[]): items.append(x)` and two calls, `f.__defaults__` is `([1, 2],)`.',
            '',
            "Because the call is bound to the signature before the body runs, errors such as a missing argument are reported at the call site, and the function's code never starts.",
          ].join('\n'),
        },
      },
      {
        id: 'scope-and-closures',
        type: 'explanation',
        title: 'Scope: LEGB, global, nonlocal and closures',
        depths: {
          refresher: [
            '- Names are resolved **L**ocal, **E**nclosing function, **G**lobal (module), **B**uilt-in.',
            '- A name assigned **anywhere** in a function (including `+=`) is local for the whole body, so reading it first raises `UnboundLocalError`.',
            '- `global x` and `nonlocal x` let a function rebind a module-level or enclosing name; reading needs no declaration.',
            "- A **closure** captures variables, not values. Closures created in a loop all see the loop variable's final value unless a default argument binds the current one (`lambda i=i: i`).",
          ].join('\n'),
          foundational: [
            'A **scope** is the region where a name is visible. Python looks a name up in this order, the **LEGB rule**: the **L**ocal scope of the running function, the **E**nclosing scopes of functions that contain it, the **G**lobal scope of the module, and finally the **B**uilt-in names such as `len` and `print`.',
            '',
            'Python decides which names are local **when it compiles the function**: if the body assigns to a name anywhere (including with `+=`, a `for` target or an `import`), that name is local to the function for its whole body. This explains a classic error:',
            '',
            "```python\ntotal = 0\n\ndef add(n):\n    total += n      # total is local here, and has no value yet\n    return total\n\nadd(5)   # UnboundLocalError: cannot access local variable 'total' ...\n```",
            '',
            'A function that only **reads** `total` finds the global one without any declaration. To rebind, declare it: `global total` for a module-level name, or `nonlocal count` for a variable of an enclosing function. Prefer passing values in and returning results over `global`.',
            '',
            'A **closure** is a nested function that uses variables of its enclosing function. It keeps those variables alive and shares them, which is why `nonlocal` makes a small stateful counter possible. It captures the **variable**, not its value at creation time, so functions created in a loop all read the final value:',
            '',
            '```python\nfs = [lambda: i for i in range(3)]\n[f() for f in fs]                      # [2, 2, 2]\nfs = [lambda i=i: i for i in range(3)]  # default argument binds the current value\n[f() for f in fs]                      # [0, 1, 2]\n```',
            '',
            '**Common misconceptions.** A function cannot read a global and then update it with `+=` without a declaration. `UnboundLocalError` does not mean the name is undefined everywhere; it means a local of that name exists but has no value yet. A built-in can be shadowed by accident (`list = [...]` hides `list`).',
          ].join('\n'),
          production: [
            '- Treat `UnboundLocalError` after an edit as a sign someone added an assignment to a function that used to only read a module variable.',
            '- Module-level mutable state changed through `global` is shared across requests and threads. Keep configuration immutable and pass state explicitly.',
            '- Loop-created callbacks (`add_done_callback`, event handlers, `lambda` in a comprehension) are the usual place the late-binding bug appears; bind with a default argument or `functools.partial`.',
          ].join('\n'),
        },
        simplifications: ['Class bodies have their own scoping rules, which are not covered here.'],
      },
      {
        id: 'legb-table',
        type: 'diagram',
        title: 'Where a name is looked up',
        purpose:
          'Notice that the lookup always runs outward from the innermost scope, and that an assignment inside a function decides at compile time that the name is local, so the outward search never starts for that name.',
        exhibit: {
          id: 'legb',
          kind: 'table',
          title: 'LEGB lookup for the name total inside add(n)',
          columns: ['Body of add(n)', 'Is total local?', 'Result of add(5)'],
          rows: [
            [
              'return total',
              'No: never assigned, so lookup goes outward to the global scope',
              'Returns the module-level value',
            ],
            [
              'total += n',
              'Yes: assigned in the body, local for the whole function',
              'UnboundLocalError: the local has no value yet',
            ],
            [
              'global total, then total += n',
              'No: declared global, so assignment rebinds the module name',
              'Updates the module-level value',
            ],
          ],
          caption: 'The compiler decides locality from the whole function body, not from the order of the statements.',
        },
        alt: 'A table with three rows for the name total inside a function add. When the body only reads total, it is not local and the lookup goes outward to the global value. When the body contains total += n, the name is local for the whole function, so add(5) raises UnboundLocalError because the local has no value yet. When the body declares global total first, assignment rebinds the module-level name and add(5) updates it.',
      },
      {
        id: 'closure-worked',
        type: 'worked-example',
        title: 'Worked example: a counter that remembers its state',
        problem:
          'Write `make_counter()` that returns a function; each call of the returned function returns 1, 2, 3 and so on, with separate counters for separate `make_counter()` calls.',
        assumptions: ['Python 3.11.', 'No classes and no module-level variables.'],
        steps: [
          {
            text: 'Keep the state in a local variable of `make_counter`: `count = 0`.',
            why: 'Each call of `make_counter` creates a new local scope, so two counters get independent variables.',
          },
          {
            text: 'Define the inner function `inc` that adds one and returns the value.',
            why: 'The inner function is the closure: it keeps the enclosing `count` variable alive after `make_counter` has returned.',
            code: {
              language: 'python',
              code: 'def make_counter():\n    count = 0\n\n    def inc():\n        count += 1\n        return count\n\n    return inc',
            },
            state: 'calling the returned function fails: UnboundLocalError',
          },
          {
            text: 'Explain the failure, then add the declaration that fixes it. Write the fixed line yourself.',
            why: '`count += 1` assigns, so `count` is local to `inc` for its whole body and has no value yet. A `nonlocal count` statement tells Python to use the enclosing variable.',
            learnerCompletes: true,
            code: {
              language: 'python',
              code: '    def inc():\n        nonlocal count\n        count += 1\n        return count',
            },
            state: 'c = make_counter(); c(); c() returns 1, then 2',
          },
        ],
        result:
          'With `nonlocal count`, each returned function has its own persistent counter: the first call gives 1, the second 2, and another `make_counter()` starts again at 1.',
        incorrectApproach: {
          approach: 'Declare `count = 0` at module level and `global count` inside `inc`.',
          whyItFails:
            'It runs, but all counters now share one module variable, so two counters interfere, and tests and threads share hidden state. A closure keeps one variable per `make_counter()` call.',
        },
        next: { kind: 'question', id: 'python-functions-010' },
      },
      {
        id: 'iteration-and-generators',
        type: 'explanation',
        title: 'Iteration: loops, comprehensions and generators',
        depths: {
          refresher: [
            '- `for x in obj` calls `iter(obj)` and then `next()` until `StopIteration`. An **iterable** has `__iter__`; an **iterator** also has `__next__` and returns itself from `iter()`.',
            '- Comprehensions build a list, set or dict at once. A **generator expression** `(f(x) for x in xs)` is lazy and **single-use**.',
            '- `enumerate(xs, start=1)` gives `(index, item)`; `zip(a, b)` stops at the shortest input (`strict=True`, Python 3.10+, raises on a mismatch).',
            '- A list iterator walks by index, so removing items from a list while looping over it skips elements.',
            '- A function containing `yield` is a **generator function**: calling it returns an iterator that runs until the next `yield`, keeps its local variables, and resumes there.',
          ].join('\n'),
          foundational: [
            'A `for` loop works on any **iterable**. Python calls `iter()` on it to get an **iterator**, then calls `next()` repeatedly; when the iterator raises `StopIteration` the loop ends. A list is iterable but is not itself an iterator: each `iter(items)` creates a fresh `list_iterator`. An iterator returns itself from `iter()`, which is why it can be consumed only once.',
            '',
            '**Comprehensions** are expressions that build collections: `[x * x for x in range(5) if x % 2 == 0]` is `[0, 4, 16]`, and the same syntax builds sets (`{...}`) and dicts (`{k: v for ...}`). They run immediately. With parentheses you get a **generator expression**: it produces values one at a time when something consumes it, reads its source at that time, and is exhausted after one pass. Summing it twice gives the real total, then `0`, without an error.',
            '',
            '`enumerate(items, start=1)` pairs each item with a counter, and `zip(a, b)` pairs items from two iterables and stops at the shortest. Both are lazy iterators, not lists. For equal-length inputs that must match, `zip(a, b, strict=True)` (Python 3.10 and later) raises `ValueError` on a mismatch.',
            '',
            '**Changing a list while iterating over it.** The list iterator keeps an index. If the loop body removes an element, later elements shift left and the iterator moves on to the next index, skipping one:',
            '',
            '```python\nitems = [2, 4, 6, 7]\nfor x in items:\n    if x % 2 == 0:\n        items.remove(x)\nprint(items)   # [4, 7]: the 4 was skipped\n```',
            '',
            'Iterate over a copy (`for x in list(items)`) or build a new list with a comprehension instead.',
            '',
            '**Generators.** A function that contains `yield` is a generator function. Calling it does not run the body; it returns a generator, which is an iterator. Each `next()` runs the body until the next `yield`, returns that value, and **pauses with its local variables intact**. When the body ends, `StopIteration` is raised. Because nothing is computed ahead of time, a generator can stream a large or infinite sequence in constant memory:',
            '',
            '```python\ndef squares(limit):\n    for n in range(limit):\n        yield n * n\n\ng = squares(3)\nnext(g), next(g)    # (0, 1)\nlist(g), list(g)    # ([4], []): the rest, then nothing: single-use\n```',
            '',
            '**Common misconceptions.** A generator expression is not a snapshot of its source. A generator can be consumed only once; a second pass gives nothing. `zip` does not pad shorter inputs. Mutating a list during iteration does not raise an error: it silently skips elements.',
          ].join('\n'),
          mechanism: [
            'A generator object holds a suspended stack frame. `next(g)` resumes the frame, runs to the next `yield`, and returns the yielded value; the frame is kept (with its locals and its position) until the next call. `g.send(value)` resumes the frame and makes the paused `yield` expression evaluate to `value`; `g.close()` raises `GeneratorExit` inside it so `finally` blocks run. `yield from sub` delegates to another iterator and returns its result.',
            '',
            'In a generator expression the outermost iterable is evaluated immediately when the expression is created (it is passed in as the argument of the hidden generator function), while the iteration over it and the other clauses happen lazily.',
          ].join('\n'),
          production: [
            '- Aggregate large inputs without building lists: `sum(len(line) for line in f)`, `any(...)`, `max(..., default=0)`.',
            '- Do not hand one generator to two consumers (or log it and then use it): the second sees nothing. Build a list when you need two passes.',
            '- Use `zip(..., strict=True)` for parallel columns that must align.',
            '- Streaming readers and batchers written as generators keep memory flat; remember that they hold their source (a file, a connection) open until exhausted or closed.',
          ].join('\n'),
        },
      },
      {
        id: 'guided-defaults',
        type: 'guided',
        title: 'Guided practice: a default argument that remembers',
        item: { kind: 'question', id: 'python-object-001' },
        support:
          'Ask when the default expression runs, and which object the two calls without a second argument receive. Hints are available if you are stuck.',
      },
      {
        id: 'recall-scalars',
        type: 'recall',
        title: 'Recall: truth values and strings',
        item: { kind: 'question', id: 'python-object-009' },
      },
      {
        id: 'apply-collections',
        type: 'application',
        title: 'Application: dictionary methods, views and sets',
        item: { kind: 'question', id: 'python-object-010' },
      },
      {
        id: 'apply-parameters',
        type: 'application',
        title: 'Application: how a call binds to a signature',
        item: { kind: 'question', id: 'python-functions-009' },
      },
      {
        id: 'apply-scope',
        type: 'application',
        title: 'Application: assigning to a global name inside a function',
        item: { kind: 'question', id: 'python-functions-010' },
      },
      {
        id: 'apply-closure',
        type: 'application',
        title: 'Application: closures created in a loop',
        item: { kind: 'question', id: 'python-functions-001' },
      },
      {
        id: 'apply-iteration',
        type: 'application',
        title: 'Application: comprehensions, generator expressions and zip',
        item: { kind: 'question', id: 'python-functions-011' },
      },
      {
        id: 'transfer-event-bus',
        type: 'transfer',
        title: 'Transfer: a listener that unsubscribes while being notified',
        item: { kind: 'question', id: 'patterns-behavioral-006' },
        shift:
          'The loop over a list is now hidden inside an observer pattern, and the list is changed by the code the loop calls, not by the loop body itself.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Zero, `None` and empty containers are false; non-empty values are true whatever they contain. `str` and `bytes` are immutable and distinct types.',
          'Pick a collection from order, mutability, uniqueness and lookup cost: sets and dicts for membership and lookup, lists for ordered sequences, tuples for fixed records.',
          'A call binds positional, keyword, default, `*args` and `**kwargs` values in a fixed order; defaults are evaluated once, so never use a mutable default.',
          'Names resolve Local, Enclosing, Global, Built-in; any assignment in a function body makes the name local. Closures capture variables, not values.',
          'Generator expressions and generators are lazy and single-use; a list is walked by index, so changing it while looping skips elements.',
        ],
      },
    ],
    completion: {
      attempt: [
        'recall-scalars',
        'apply-collections',
        'apply-parameters',
        'apply-scope',
        'apply-iteration',
        'transfer-event-bus',
      ],
    },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      fingerprint: 'd3e728dd23cb66b4',
      by: 'second-model',
      checks: ['claims', 'explanation', 'executed', 'output'],
      limitations:
        'Drafted and reviewed by models, no human review. Code examples and keyed outputs run again on Python 3.11.2; claims read against the tutorial, stdtypes, execution model and expressions docs. Production advice was not checked against sources. No checkpoint covers generators or raise from.',
    },
  },
])
