import { defineConcepts } from '@/content/define'

export default defineConcepts('python', [
  {
    id: 'concept-python-is-versus-eq',
    subtopic: 'object-model',
    front: 'What is the difference between `is` and `==` in Python, and when should `is` be used?',
    back: '`==` asks whether two objects have equal **values** (it calls `__eq__`). `is` asks whether two names refer to the **same object**. Use `is` only for singletons such as `None`, `True`, `False` and sentinel objects. Two equal lists, strings or numbers may or may not be the same object, so identity checks on them are a bug.',
    tags: ['identity', 'equality'],
  },
  {
    id: 'concept-python-default-factory',
    subtopic: 'object-model',
    front: 'How do you give a dataclass field a mutable default such as an empty list?',
    back: 'With `field(default_factory=list)`. The factory is called for every new instance, so each one gets its own list. Writing `tags: list = []` is rejected with `ValueError` when the class is defined, because one list would be shared by all instances.',
    tags: ['dataclasses', 'mutable-default'],
  },
  {
    id: 'concept-python-finally-return',
    subtopic: 'functions-protocols',
    front: 'What happens when a `finally` block contains a `return` statement?',
    back: 'The `finally` block runs last and its `return` wins: it replaces the value returned by the `try` block and silently discards any exception in flight. Keep `finally` for clean-up only. From Python 3.14 the compiler emits a `SyntaxWarning` for `return`, `break` or `continue` that exits a `finally` block (PEP 765).',
    tags: ['exceptions', 'try-finally'],
  },
  {
    id: 'concept-python-exit-suppression',
    subtopic: 'functions-protocols',
    front: 'How can a context manager swallow an exception raised inside its `with` block?',
    back: '`__exit__(exc_type, exc, tb)` receives the exception. If it returns a truthy value, the exception is suppressed and execution continues after the `with` statement. Returning `None` or `False` lets it propagate. `contextlib.suppress` uses this on purpose; an `__exit__` that returns `True` by accident hides failures.',
    tags: ['context-managers', 'exceptions'],
  },
  {
    id: 'concept-python-refcount-cycles',
    subtopic: 'runtime-concurrency',
    front: 'How does CPython reclaim memory, and why does it need a garbage collector in addition to reference counting?',
    back: 'Every object carries a reference count and is freed as soon as the count reaches zero. Objects that refer to each other in a cycle never reach zero, so a generational cyclic collector (the `gc` module) periodically finds and frees unreachable cycles. Immediate finalisation is a CPython implementation detail: release files and connections with `with`, not with `__del__`.',
    tags: ['memory-management', 'garbage-collection'],
  },
  {
    id: 'concept-python-gather-exceptions',
    subtopic: 'runtime-concurrency',
    front: 'One awaitable passed to `asyncio.gather()` raises. What happens to the others?',
    back: 'By default the first exception propagates to the caller of `gather`, but the other awaitables are **not cancelled** and keep running. With `return_exceptions=True`, exceptions are returned in the result list in place of values. `asyncio.TaskGroup` (Python 3.11+) cancels the remaining tasks when one fails and raises an `ExceptionGroup`.',
    tags: ['asyncio', 'error-handling'],
  },
])
