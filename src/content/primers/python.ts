import { definePrimers } from '@/content/define'

export default definePrimers('python', [
  {
    subtopic: 'object-model',
    summary:
      'In Python every value is an object, and a variable is a name bound to an object, not a box holding a value. Almost every classic Python bug an experienced engineer meets, from a shared default list to a "copy" that still aliases, follows from names, identity and mutability.\n\nThe second half of the subtopic is the **data model**: the dunder methods through which your classes plug into the language, plus the modern tools (`dataclasses`, type hints, `Decimal`) used in backend code.',
    keyPoints: [
      '`==` compares values through `__eq__`; `is` compares identity. Small integers and some strings are cached or interned by CPython, so `is` can appear to work for them; it is an implementation detail, never a value comparison. Use `is` for `None`.',
      '**Mutable defaults** are evaluated once, when `def` runs. `def f(x, items=[])` shares one list across all calls; the idiom is `items=None` and create the list inside the body.',
      'Assignment copies a reference. `copy.copy` and `list(x)` make a **shallow copy** (new container, same elements); `copy.deepcopy` recurses and handles cycles, at a cost. Mutating a nested object through a shallow copy changes the original.',
      'Immutable built-ins are `int`, `str`, `tuple`, `frozenset`, `bytes`. A tuple is immutable but can contain a mutable object, and it is hashable only if its elements are. Hashable objects need `__hash__` consistent with `__eq__`; defining `__eq__` alone sets `__hash__` to `None`.',
      '**Dunder methods** implement protocols: `__repr__` for debugging, `__iter__` and `__next__` for iteration, `__enter__` and `__exit__`, `__len__`, `__getitem__`, `__call__`, and `__lt__` with `functools.total_ordering` for ordering.',
      '`@dataclass` generates `__init__`, `__repr__` and `__eq__` from annotations. `frozen=True` blocks attribute assignment and, together with the default `eq=True`, generates `__hash__`; without `frozen`, `eq=True` sets `__hash__` to `None`. A mutable default such as a list is rejected and needs `field(default_factory=list)`. Type hints are not enforced at runtime; tools such as mypy or pyright check them.',
      '`float` is binary floating point, so `0.1 + 0.2 != 0.3`. `decimal.Decimal` is exact for decimal values when built from strings or integers (`Decimal(\'0.1\')`, not `Decimal(0.1)`), and its context sets precision and rounding.',
    ],
    pitfalls: [
      'Initializing a class attribute with a list or dict and expecting per-instance state. The attribute belongs to the class and is shared by every instance.',
      'Constructing `Decimal` from a float, which captures the float\'s binary error, and then wondering why money totals differ by a fraction.',
      'Using `is` to compare strings or numbers, which passes in tests on small values and fails in production.',
      'Mutating a list while iterating over it, which skips elements without any error.',
    ],
    interviewAngle:
      'Interviewers give a snippet with a default argument, an alias or a class attribute and ask for the output, then why. A strong answer reasons from names bound to objects and not from "pass by value or reference". Senior candidates also design with the data model: when to use a frozen dataclass or a plain class, what `__eq__` and `__hash__` imply for dict keys, and how to handle money correctly.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims read against Python 3.14 documentation and confirmed by running Python 3.11.2. Interview angle and pitfalls were read for balance, not verified.', fingerprint: '0451a9e62eb3b2ee' },
  },
  {
    subtopic: 'functions-protocols',
    summary:
      'Functions are first-class objects, and much of idiomatic Python is built from a few protocols on top of them: **closures** and **decorators**, **iterators** and **generators**, and **context managers**. Each is a small mechanism with exact rules, and they appear in every framework you will use.\n\nExpect to explain how they work underneath, not just to use them.',
    keyPoints: [
      'A **closure** captures variables from the enclosing scope, not their values. Late binding means closures created in a loop all see the final loop variable unless the value is bound as a default argument (`lambda i=i: i`). `nonlocal` is needed to rebind a captured name.',
      'A **decorator** is a callable that takes a function and returns a replacement: `@d` is `f = d(f)`. Use `functools.wraps` to preserve the name and docstring. A decorator with arguments is a function that returns a decorator, so it has three nesting levels.',
      'An **iterator** implements `__iter__` and `__next__` and raises `StopIteration` when done; an **iterable** has an `__iter__` that returns an iterator (a list returns a fresh one each time; an iterator returns itself). A **generator** function containing `yield` returns an iterator that pauses and resumes, keeping local state, and so streams data in constant memory.',
      'Generators are lazy and single-use: once consumed they are empty. `yield from` delegates to a sub-iterator, and `send`, `throw` and `close` allow two-way use, the basis of older coroutines.',
      'A **context manager** guarantees cleanup: `with` calls `__enter__` and then `__exit__`, even when the body raises. `@contextlib.contextmanager` turns a generator with one `yield` into one, and the cleanup must be in a `try/finally` around the `yield`.',
      '`__exit__` returning a truthy value suppresses the exception. `except` clauses match in order, `else` runs when nothing was raised, and `finally` always runs. `raise ... from exc` sets the cause, and a bare `raise` re-raises the current exception.',
    ],
    pitfalls: [
      'Catching `Exception` broadly or using a bare `except:`, which also swallows `KeyboardInterrupt` and `SystemExit`, and hides bugs.',
      'Writing a decorator without `functools.wraps`, which breaks introspection, framework routing by function name and debugging output.',
      'Iterating a generator twice, or storing one and reading it later, and getting an empty result with no error.',
      'Returning from a generator-based context manager without `try/finally`, so cleanup is skipped when the body raises.',
    ],
    interviewAngle:
      'Interviewers ask you to write a retry or timing decorator, then to explain what happens with arguments, with `async` functions, and with metadata. Strong answers state the late-binding rule, build decorators correctly the first time, and reason about generators as a memory and laziness tool. Senior candidates discuss where these abstractions earn their keep versus where they hide control flow.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims read against Python 3.14 documentation and confirmed by running Python 3.11.2. Interview angle and pitfalls were read for balance, not verified.', fingerprint: '1c0a102d2e045246' },
  },
  {
    subtopic: 'runtime-concurrency',
    summary:
      'CPython manages memory with **reference counting**, plus a cyclic garbage collector for reference cycles. It runs bytecode under a **global interpreter lock (GIL)** in the default build, so threads do not run Python bytecode in parallel. Which concurrency model fits depends on whether the work waits or computes.\n\nThree models matter: threads, processes and `asyncio`. Choosing among them, and knowing what each guarantees, is the substance of this subtopic.',
    keyPoints: [
      '**Reference counting** frees an object as soon as its count reaches zero, so cleanup is usually immediate. The cyclic collector finds unreachable cycles, which reference counts cannot, and is generational. `__del__` and cycles complicate timing, so rely on `with` for resources.',
      'The **GIL** lets one thread execute bytecode at a time in the default build. It makes individual built-in operations such as `list.append` safe in practice, but `x += 1` and check-then-act sequences are still races, so shared state still needs a `Lock`.',
      'Threads suit **I/O-bound** work, because the GIL is always released while waiting on I/O (and some C extensions also release it during long computations such as compression or hashing). For **CPU-bound** work use `multiprocessing` or `concurrent.futures.ProcessPoolExecutor`, which pay for separate processes and pickling of arguments and results.',
      'A free-threaded build, in which the GIL is disabled, exists as an optional build since Python 3.13 and is supported but not the default in 3.14. Check the interpreter, and the compatibility of your C extensions, before assuming parallel threads.',
      '**`asyncio`** runs coroutines cooperatively on one event loop thread: another task can run only when the current one reaches an `await` (or an `async for` or `async with`). A coroutine that blocks, with `time.sleep`, a synchronous client, or heavy CPU work, stalls every task; offload with `asyncio.to_thread` or an executor.',
      'Tasks are created with `asyncio.create_task` or `TaskGroup` (Python 3.11), which cancels siblings on failure and raises an `ExceptionGroup`. A task whose reference is not kept can be garbage collected, and unawaited coroutines never run.',
      '`multiprocessing` start methods (`fork`, `spawn`, `forkserver`) differ in what state children inherit, and the defaults differ by platform and version (`spawn` on Windows and, since 3.8, macOS; `fork` on other POSIX systems up to 3.13; `forkserver` from 3.14). Code must be safe under `spawn`, including a `__main__` guard.',
    ],
    pitfalls: [
      'Using threads to speed up CPU-bound Python and measuring no gain, or a loss from lock contention and switching.',
      'Calling a blocking library from an `async def` handler. One slow call freezes the whole worker, typically visible as latency spikes across unrelated endpoints.',
      'Relying on the GIL for thread safety of compound operations such as counters, caches or lazy initialization.',
      'Creating fire-and-forget tasks without storing them or handling their exceptions, so errors vanish and tasks may be collected.',
    ],
    interviewAngle:
      'Interviewers describe a workload (an API calling three services, an image pipeline, a batch of parsing jobs) and ask for the concurrency model. A strong answer separates I/O-bound from CPU-bound, explains what the GIL does and does not protect, and names the failure modes of each model, such as a blocked event loop or pickling overhead. Staff-level answers also cover worker counts under a server such as gunicorn or uvicorn, and version-dependent behaviour.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims read against Python documentation and PEP 779 and run on Python 3.11.2; the GIL counter race was documented but not reproduced, and the 3.13 and 3.14 builds were not run. Interview angle was read for balance.', fingerprint: '77fc32e69f6cf69d' },
  },
  {
    subtopic: 'web-data',
    summary:
      'Flask and FastAPI are the two Python web frameworks most backend interviews mention. Flask is a minimal WSGI framework that handles one request per worker (async views run on a separate thread, so they do not add request concurrency); FastAPI is an ASGI framework built on Starlette and Pydantic, with type-driven validation, dependency injection and async support.\n\nOn the data side, SQLAlchemy maps Python to SQL with a session that behaves much like a JPA persistence context, and Alembic manages schema migrations. The questions concern lifecycle, transaction boundaries and what blocks the event loop.',
    keyPoints: [
      'Flask is **WSGI**: one request per worker thread or process, with request context objects (`request`, `g`) bound per request. FastAPI is **ASGI**: `async def` handlers run on the event loop, while plain `def` handlers are run in a thread pool.',
      'FastAPI derives request parsing, validation, and OpenAPI documentation from type hints and Pydantic models. Dependencies declared with `Depends` are resolved per request, and `yield` dependencies give setup and teardown, the usual place for a database session.',
      'SQLAlchemy has a **Core** (SQL expression language) and an **ORM**. A `Session` tracks objects (the unit of work), flushes pending changes before queries, and a transaction ends with `commit` or `rollback`. Sessions are not thread safe and should be scoped per request.',
      'ORM relationships load lazily by default, producing the same **N+1** pattern as other ORMs; fix with `selectinload` or `joinedload`. Implicit lazy loading fails in an async session, so load eagerly (`selectinload`) or access attributes through `awaitable_attrs`.',
      'Use the async SQLAlchemy engine and driver (such as `asyncpg`) with `async def` handlers; a synchronous driver inside `async def` blocks the loop. Connection pooling (`pool_size`, `max_overflow`) is per process, so total connections multiply by workers.',
      '**Alembic** generates versioned migration scripts, and `--autogenerate` compares models to the database. Its output is a draft: it misses some changes (renames appear as drop and add), and every migration must be reviewed and made backward compatible for rolling deploys.',
    ],
    pitfalls: [
      'Declaring an endpoint `async def` while calling a blocking database driver or HTTP client inside it, which is worse than a plain `def` endpoint.',
      'Sharing a global `Session` between requests or threads, which leaks state, holds transactions open and causes errors under concurrency.',
      'Running Alembic autogenerate and applying the result unreviewed, which can drop a column that a rename should have preserved.',
      'Multiplying workers and pool sizes without checking the database connection limit, which exhausts connections at deploy or scale-out.',
    ],
    interviewAngle:
      'Interviewers ask how a request flows through the framework and where the database session lives, then what happens under load. A strong answer connects sync versus async handlers to the event loop, scopes the session per request with explicit commit and rollback, and anticipates N+1 and pool arithmetic. Senior candidates describe how migrations are run safely during a rolling deploy.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'versions'], limitations: 'Claims read against Flask, FastAPI, Starlette, SQLAlchemy 2.0 and Alembic documentation; nothing was run. The comparison with a JPA persistence context is an analogy and was not checked.', fingerprint: '5c34a4e05eea08ef' },
  },
])
