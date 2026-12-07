/**
 * Foundations checklist: python.
 *
 * The audit records what the content offered before Part 4 (2026-12-07). It was produced by a
 * model reading the content index and the items, and spot-checked by the maintainer; coverage
 * levels are editorial judgements. `concepts` lists the registry entries that now model a topic.
 */
import { defineFoundations } from '@/content/define'

export default defineFoundations('python', [
  {
    id: 'names-and-object-references',
    title: 'Names and object references',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'python-object-005' },
        { kind: 'question', id: 'python-object-001' },
        { kind: 'question', id: 'python-object-003' },
        { kind: 'question', id: 'python-object-007' },
        { kind: 'question', id: 'python-runtime-004' },
        { kind: 'primer', id: 'python/object-model' },
        { kind: 'flashcard', id: 'concept-python-is-versus-eq' },
      ],
      note: 'Name binding, aliasing, argument rebinding and is versus == are assessed from foundational level; id()/interning and del are not covered.',
    },
    concepts: ['python-names-and-mutability'],
  },
  {
    id: 'built-in-types',
    title: 'Built-in types',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'python-object-007' },
        { kind: 'question', id: 'algorithms-complexity-006' },
        { kind: 'question', id: 'algorithms-complexity-001' },
        { kind: 'primer', id: 'python/object-model' },
        { kind: 'exercise', id: 'exercise-py-top-k' },
      ],
      note: 'Only tuples, list and set cost incidentally appear; no item on int/float/str/bytes/None, truthiness or string handling.',
    },
    concepts: ['python-built-in-types'],
  },
  {
    id: 'mutable-and-immutable-objects',
    title: 'Mutable and immutable objects',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'python-object-001' },
        { kind: 'question', id: 'python-object-003' },
        { kind: 'question', id: 'python-object-005' },
        { kind: 'question', id: 'python-object-007' },
        { kind: 'question', id: 'python-object-002' },
        { kind: 'primer', id: 'python/object-model' },
        { kind: 'flashcard', id: 'concept-python-default-factory' },
        { kind: 'exercise', id: 'exercise-py-money-value-object' },
      ],
      note: 'Mutable defaults, shallow versus deep copy, tuple containing a list and hashability are covered; hashing of mutable keys in Python dicts is only touched via dataclasses.',
    },
    concepts: ['python-names-and-mutability'],
  },
  {
    id: 'lists-tuples-dictionaries-and-sets',
    title: 'Lists, tuples, dictionaries and sets',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'algorithms-complexity-006' },
        { kind: 'question', id: 'algorithms-complexity-001' },
        { kind: 'question', id: 'python-object-007' },
        { kind: 'question', id: 'python-object-003' },
        { kind: 'question', id: 'python-object-002' },
        { kind: 'primer', id: 'python/object-model' },
        { kind: 'exercise', id: 'exercise-py-top-k' },
      ],
      note: 'List versus set membership cost and tuple mutability are assessed; dict operations (get/setdefault, ordering, views), set algebra and slicing have no direct item.',
    },
    concepts: ['python-built-in-types'],
  },
  {
    id: 'functions',
    title: 'Functions',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'python-functions-001' },
        { kind: 'question', id: 'python-functions-002' },
        { kind: 'question', id: 'python-object-001' },
        { kind: 'question', id: 'python-object-005' },
        { kind: 'question', id: 'python-functions-040' },
        { kind: 'primer', id: 'python/functions-protocols' },
        { kind: 'exercise', id: 'exercise-py-retry-backoff' },
      ],
      note: 'First-class functions, closures, decorators and default-argument semantics are covered; lambda, return values and docstrings basics are not asked directly.',
    },
    concepts: ['python-functions-and-scope'],
  },
  {
    id: 'scope',
    title: 'Scope',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'python-functions-001' },
        { kind: 'primer', id: 'python/functions-protocols' },
      ],
      note: 'Late binding in closures is assessed and the primer explains nonlocal; LEGB lookup, global and local-assignment UnboundLocalError have no item.',
    },
    concepts: ['python-functions-and-scope'],
  },
  {
    id: 'arguments',
    title: 'Arguments',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'python-object-005' },
        { kind: 'question', id: 'python-object-001' },
        { kind: 'question', id: 'python-functions-002' },
        { kind: 'question', id: 'python-functions-040' },
        { kind: 'primer', id: 'python/object-model' },
        { kind: 'primer', id: 'python/functions-protocols' },
        { kind: 'flashcard', id: 'concept-python-default-factory' },
      ],
      note: 'Pass-by-object-reference and mutable defaults are assessed; keyword-only, positional-only and *args/**kwargs unpacking are only a prerequisite of a decorator question.',
    },
    concepts: ['python-functions-and-scope'],
  },
  {
    id: 'iteration',
    title: 'Iteration',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'patterns-behavioral-006' },
        { kind: 'question', id: 'python-functions-003' },
        { kind: 'primer', id: 'python/functions-protocols' },
        { kind: 'exercise', id: 'exercise-py-batched' },
      ],
      note: 'Iterator protocol and mutation during iteration appear; for-loop basics, comprehensions, enumerate/zip and itertools are not assessed.',
    },
    concepts: ['python-iteration-and-generators'],
  },
  {
    id: 'generators',
    title: 'Generators',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'python-functions-003' },
        { kind: 'primer', id: 'python/functions-protocols' },
        { kind: 'exercise', id: 'exercise-py-batched' },
      ],
      note: 'One advanced next/send question and one intermediate lazy-batching exercise; generator expressions, yield from and exhaustion at foundational level are missing.',
    },
    concepts: ['python-iteration-and-generators'],
  },
  {
    id: 'exceptions',
    title: 'Exceptions',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'python-functions-004' },
        { kind: 'question', id: 'python-functions-006' },
        { kind: 'question', id: 'python-functions-008' },
        { kind: 'question', id: 'python-functions-005' },
        { kind: 'primer', id: 'python/functions-protocols' },
        { kind: 'flashcard', id: 'concept-python-finally-return' },
        { kind: 'flashcard', id: 'concept-python-exit-suppression' },
      ],
      note: 'try/finally, chaining, exception groups and library error design are covered; basic except ordering, else clause and custom exception classes lack their own item.',
    },
    concepts: ['python-exceptions-and-context-managers'],
  },
  {
    id: 'classes',
    title: 'Classes',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'python-object-008' },
        { kind: 'question', id: 'arch-principles-002' },
        { kind: 'question', id: 'arch-tactical-004' },
        { kind: 'primer', id: 'python/object-model' },
      ],
      note: 'Attribute lookup, ABC-based substitutability and equality in Python are assessed; __init__, instance versus class attributes, inheritance/super, properties and dunder methods are not.',
    },
    concepts: ['python-classes-and-dataclasses'],
  },
  {
    id: 'dataclasses',
    title: 'Dataclasses',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'arch-tactical-004' },
        { kind: 'question', id: 'python-object-002' },
        { kind: 'question', id: 'python-object-004' },
        { kind: 'primer', id: 'python/object-model' },
        { kind: 'flashcard', id: 'concept-python-default-factory' },
        { kind: 'exercise', id: 'exercise-py-money-value-object' },
      ],
      note: 'Generated eq/hash, frozen, default_factory and value-object use are covered; field ordering, post_init and slots are not.',
    },
    concepts: ['python-classes-and-dataclasses'],
  },
  {
    id: 'context-managers',
    title: 'Context managers',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'python-functions-005' },
        { kind: 'primer', id: 'python/functions-protocols' },
        { kind: 'flashcard', id: 'concept-python-exit-suppression' },
        { kind: 'exercise', id: 'exercise-py-transaction-context' },
      ],
      note: '__enter__/__exit__ ordering and exception suppression plus a commit/rollback exercise; contextlib.contextmanager is not directly assessed.',
    },
    concepts: ['python-exceptions-and-context-managers'],
  },
  {
    id: 'modules-and-packages',
    title: 'Modules and packages',
    audit: {
      coverage: 'none',
      found: [],
      note: 'Imports, packages, __init__.py, circular imports and module-level execution are not assessed or explained (only testing-strategy-005 touches import-by-name when patching).',
    },
    concepts: ['python-modules-and-execution'],
  },
  {
    id: 'type-hints',
    title: 'Type hints',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'python-object-006' },
        { kind: 'primer', id: 'python/object-model' },
      ],
      note: 'One question on what hints do at runtime (protocols, TypedDict); generics, Optional/unions and static checkers are not covered.',
    },
    concepts: ['python-type-hints'],
  },
  {
    id: 'basic-cpython-execution',
    title: 'Basic CPython execution',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'python-runtime-004' },
        { kind: 'question', id: 'python-runtime-001' },
        { kind: 'question', id: 'python-object-008' },
        { kind: 'primer', id: 'python/runtime-concurrency' },
        { kind: 'flashcard', id: 'concept-python-refcount-cycles' },
      ],
      note: 'Reference counting, cycle collection and the GIL are covered; compilation to bytecode, the interpreter loop and the import/execution model are missing.',
    },
    concepts: ['python-modules-and-execution'],
  },
  {
    id: 'basic-concurrency',
    title: 'Basic concurrency',
    audit: {
      coverage: 'foundational',
      found: [
        { kind: 'question', id: 'python-runtime-002' },
        { kind: 'question', id: 'python-runtime-006' },
        { kind: 'question', id: 'python-runtime-007' },
        { kind: 'question', id: 'python-web-001' },
        { kind: 'question', id: 'python-runtime-001' },
        { kind: 'primer', id: 'python/runtime-concurrency' },
        { kind: 'flashcard', id: 'concept-python-gather-exceptions' },
      ],
      note: 'Threads versus asyncio versus processes, blocking calls and the GIL are covered with a primer; plain threading (Lock, Queue, ThreadPoolExecutor) basics have little direct assessment.',
    },
    concepts: ['python-concurrency-models'],
  },
  {
    id: 'testing',
    title: 'Testing',
    audit: {
      coverage: 'partial',
      found: [
        { kind: 'question', id: 'testing-strategy-005' },
        { kind: 'primer', id: 'testing/strategy-design' },
        { kind: 'flashcard', id: 'concept-testing-property-based' },
      ],
      note: 'Only unittest.mock patching of an imported name is Python-specific; pytest fixtures, parametrization and assert style are absent.',
    },
    concepts: ['python-pytest-basics'],
  },
])
