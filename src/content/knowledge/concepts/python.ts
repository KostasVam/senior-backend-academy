/** Concept registry: python. See src/domain/content/knowledge.ts. */
import { defineKnowledge } from '@/content/define'

const DOCS = 'https://docs.python.org/3/'

export default defineKnowledge([
  {
    id: 'python-names-and-mutability',
    title: 'Python names, objects and mutability',
    aliases: ['Python references', 'pass by assignment', 'aliasing', 'shallow copy', 'is versus ==', 'immutable types'],
    domain: 'python',
    summary:
      'In Python a variable is a name bound to an object. Assignment and argument passing copy the reference, never the object, so mutating a shared object is visible through every name, while rebinding a name affects only that name. Immutability is shallow: a tuple can hold a list.',
    modules: [
      { module: 'python', subtopic: 'object-model' },
      { module: 'python', subtopic: 'functions-protocols' },
    ],
    objectives: [
      {
        id: 'pnm-binding',
        level: 1,
        text: 'Explain that assignment and argument passing bind a name to an existing object, and predict what a caller sees after a function rebinds a parameter or mutates it.',
        relevance: 'essential',
      },
      {
        id: 'pnm-mutation',
        level: 2,
        text: 'Predict the effect of mutation through aliases, shared default values and shallow copies, and choose a fix such as a None sentinel or a deep copy.',
        relevance: 'essential',
      },
      {
        id: 'pnm-shallow-immutability',
        level: 3,
        text: 'Explain that immutability is shallow, why a tuple holding a list can still change, and what that implies for hashing.',
        relevance: 'expected',
      },
    ],
    related: ['object-equality-hashing', 'python-built-in-types', 'python-functions-and-scope'],
    resources: [
      { kind: 'primer', id: 'python/object-model' },
      { kind: 'flashcard', id: 'concept-python-is-versus-eq' },
    ],
    assessments: [
      { kind: 'question', id: 'python-object-005', objective: 'pnm-binding', dimensions: ['recognition', 'mechanism'] },
      {
        kind: 'question',
        id: 'python-object-001',
        objective: 'pnm-mutation',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'python-object-003',
        objective: 'pnm-mutation',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'python-object-007',
        objective: 'pnm-shallow-immutability',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'The Python Language Reference: Objects, values and types',
        url: DOCS + 'reference/datamodel.html#objects-values-and-types',
        kind: 'spec',
      },
      {
        title: 'The Python Language Reference: Naming and binding',
        url: DOCS + 'reference/executionmodel.html#naming-and-binding',
        kind: 'spec',
      },
      {
        title: 'Python FAQ: How do I write a function with output parameters (call by reference)?',
        url: DOCS + 'faq/programming.html#how-do-i-write-a-function-with-output-parameters-call-by-reference',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      fingerprint: '6aa08349c7f912be',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked against the data model and execution model docs and by running Python 3.11.2. The primer is the only instruction: it does not mention augmented assignment on a tuple element, which only python-object-007 explains. FAQ call-by-reference page not read in full.',
    },
  },
  {
    id: 'python-built-in-types',
    title: 'Python built-in types: numbers, strings, None and the core collections',
    aliases: ['int float str bytes', 'truthiness', 'list tuple dict set', 'dict views', 'slicing'],
    domain: 'python',
    summary:
      'Python has a small set of built-in types: numbers, str and bytes, None, and the collections list, tuple, dict and set. Knowing which are mutable, ordered, unique-keyed and hashable, and how truthiness treats them, decides which type fits and what an operation costs.',
    modules: [
      { module: 'python', subtopic: 'object-model' },
      { module: 'algorithms', subtopic: 'complexity-analysis' },
    ],
    objectives: [
      {
        id: 'pbt-scalars',
        level: 1,
        text: 'Predict how numbers, str, bytes and None behave: truth values of empty and zero values, string immutability, and the difference between indexing str and bytes.',
        relevance: 'essential',
      },
      {
        id: 'pbt-collections',
        level: 2,
        text: 'Choose between list, tuple, dict and set from ordering, mutability, hashing and cost, and use dict get/setdefault, live views and set algebra correctly.',
        relevance: 'essential',
      },
    ],
    prerequisites: ['python-names-and-mutability'],
    related: ['set-operations', 'hash-table', 'array', 'floating-point'],
    assessments: [
      { kind: 'question', id: 'python-object-009', objective: 'pbt-scalars', dimensions: ['recognition', 'mechanism'] },
      {
        kind: 'question',
        id: 'python-object-010',
        objective: 'pbt-collections',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'algorithms-complexity-006',
        objective: 'pbt-collections',
        dimensions: ['application', 'troubleshooting'],
      },
    ],
    readings: [
      {
        title: 'The Python Standard Library: Truth Value Testing',
        url: DOCS + 'library/stdtypes.html#truth-value-testing',
        kind: 'official',
      },
      {
        title: 'The Python Standard Library: Dictionary view objects',
        url: DOCS + 'library/stdtypes.html#dict-views',
        kind: 'official',
      },
      {
        title: 'The Python Standard Library: Set types',
        url: DOCS + 'library/stdtypes.html#set-types-set-frozenset',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      fingerprint: 'a4120b857f2f59c8',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked against the stdtypes docs (truth values, dict views, sets) and by running 3.11.2. Taught by lesson python-data-and-functions only; the primer was unlinked because it does not teach these objectives. Costs are CPython expected costs and were not benchmarked.',
    },
  },
  {
    id: 'python-functions-and-scope',
    title: 'Python functions, arguments and scope',
    aliases: [
      '*args **kwargs',
      'keyword-only arguments',
      'default arguments',
      'LEGB',
      'UnboundLocalError',
      'closures',
      'global and nonlocal',
    ],
    domain: 'python',
    summary:
      'A Python function binds call arguments to parameters by position, name, defaults and collection with * and **. Names inside it are resolved Local, Enclosing, Global, Built-in; an assignment anywhere in the body makes a name local, and closures capture variables, not values.',
    modules: [
      { module: 'python', subtopic: 'functions-protocols' },
      { module: 'python', subtopic: 'object-model' },
    ],
    objectives: [
      {
        id: 'pfs-parameters',
        level: 1,
        text: 'Read and write signatures with defaults, *args, keyword-only parameters and **kwargs, and predict how a call binds to them or fails with TypeError.',
        relevance: 'essential',
      },
      {
        id: 'pfs-binding',
        level: 2,
        text: 'Explain that default values are evaluated once at def time and that parameters are bound to the caller’s objects, and avoid shared mutable defaults.',
        relevance: 'essential',
      },
      {
        id: 'pfs-scope',
        level: 2,
        text: 'Resolve a name with the LEGB rule, explain UnboundLocalError, use global and nonlocal, and predict what a closure created in a loop captures.',
        relevance: 'essential',
      },
    ],
    prerequisites: ['python-names-and-mutability'],
    related: ['python-iteration-and-generators', 'stack-and-heap'],
    resources: [
      { kind: 'primer', id: 'python/functions-protocols' },
      { kind: 'flashcard', id: 'concept-python-default-factory' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'python-functions-009',
        objective: 'pfs-parameters',
        dimensions: ['recognition', 'mechanism'],
      },
      { kind: 'question', id: 'python-object-005', objective: 'pfs-binding', dimensions: ['recognition', 'mechanism'] },
      {
        kind: 'question',
        id: 'python-object-001',
        objective: 'pfs-binding',
        dimensions: ['recognition', 'mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'python-functions-010',
        objective: 'pfs-scope',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'python-functions-001',
        objective: 'pfs-scope',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'The Python Tutorial: More on defining functions',
        url: DOCS + 'tutorial/controlflow.html#more-on-defining-functions',
        kind: 'official',
      },
      {
        title: 'The Python Tutorial: Python scopes and namespaces',
        url: DOCS + 'tutorial/classes.html#python-scopes-and-namespaces',
        kind: 'official',
      },
      {
        title: 'The Python Language Reference: Naming and binding',
        url: DOCS + 'reference/executionmodel.html#naming-and-binding',
        kind: 'spec',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      fingerprint: 'f852525b82b645fa',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Parameter kinds, defaults, LEGB and UnboundLocalError checked against the tutorial and execution model docs and by running 3.11.2. Taught by the lesson; the primer covers closures only. Lambda, decorators and docstrings are not claimed.',
    },
  },
  {
    id: 'python-iteration-and-generators',
    title: 'Python iteration, comprehensions and generators',
    aliases: ['iterator protocol', 'iterable', 'list comprehension', 'generator expression', 'yield', 'zip enumerate'],
    domain: 'python',
    summary:
      'A for loop calls iter() on an iterable and next() on the resulting iterator until StopIteration. Comprehensions and generator expressions build collections or lazy iterators, and a function containing yield is a generator: it pauses with its local state and is single-use.',
    modules: [
      { module: 'python', subtopic: 'functions-protocols' },
      { module: 'design-patterns', subtopic: 'behavioral' },
    ],
    objectives: [
      {
        id: 'pig-iterate',
        level: 1,
        text: 'Use for loops, comprehensions, enumerate and zip, and predict the result when a generator expression is consumed twice or its source changes.',
        relevance: 'essential',
      },
      {
        id: 'pig-protocol',
        level: 2,
        text: 'Predict what happens when a list is modified while it is being iterated, using the fact that a list iterator advances by index and does not detect the change.',
        relevance: 'expected',
      },
      {
        id: 'pig-generators',
        level: 3,
        text: 'Explain how a generator function pauses at yield and resumes and why it is lazy, and write one that streams data in constant memory.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['python-functions-and-scope', 'python-built-in-types'],
    related: ['python-exceptions-and-context-managers'],
    resources: [{ kind: 'primer', id: 'python/functions-protocols' }],
    assessments: [
      {
        kind: 'question',
        id: 'python-functions-011',
        objective: 'pig-iterate',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'patterns-behavioral-006',
        objective: 'pig-protocol',
        dimensions: ['recognition', 'mechanism', 'transfer'],
      },
      {
        kind: 'question',
        id: 'python-functions-003',
        objective: 'pig-generators',
        dimensions: ['recognition', 'mechanism'],
      },
      { kind: 'exercise', id: 'exercise-py-batched', objective: 'pig-generators', dimensions: ['application'] },
    ],
    readings: [
      {
        title: 'The Python Tutorial: List comprehensions',
        url: DOCS + 'tutorial/datastructures.html#list-comprehensions',
        kind: 'official',
      },
      {
        title: 'The Python Language Reference: Generator expressions',
        url: DOCS + 'reference/expressions.html#generator-expressions',
        kind: 'spec',
      },
      { title: 'The Python Standard Library: zip', url: DOCS + 'library/functions.html#zip', kind: 'official' },
    ],
    versions: [{ tech: 'Python', range: '3.10+', note: 'zip(strict=True) was added in 3.10.' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      fingerprint: '9411c77a21c67b8b',
      by: 'second-model',
      checks: ['claims', 'references', 'versions'],
      limitations:
        'Claims checked against the stdtypes, expressions and functions docs and by running 3.11.2; zip strict is 3.10+. Objectives reduced to what is assessed: generator single-use is assessed only through generator expressions. yield from, send and itertools are not claimed.',
    },
  },
  {
    id: 'python-exceptions-and-context-managers',
    title: 'Python exceptions and context managers',
    aliases: [
      'try except else finally',
      'raise from',
      'with statement',
      '__enter__ __exit__',
      'contextlib.contextmanager',
    ],
    domain: 'python',
    summary:
      'Exceptions propagate until a matching except clause handles them; else runs when nothing was raised and finally on every exit. A context manager wraps a block in setup and guaranteed cleanup through __enter__ and __exit__, or a generator with try/finally around its yield.',
    modules: [{ module: 'python', subtopic: 'functions-protocols' }],
    objectives: [
      {
        id: 'pec-flow',
        level: 1,
        text: 'Predict the order of try, except, else and finally clauses, including that only the first matching except runs and that finally can discard a pending exception.',
        relevance: 'essential',
      },
      {
        id: 'pec-chain',
        level: 2,
        text: 'Translate low-level exceptions into library exceptions with raise from at a library boundary, keeping the original cause visible.',
        relevance: 'expected',
      },
      {
        id: 'pec-with',
        level: 2,
        text: 'Explain how with calls __enter__ and __exit__ in order and whether __exit__ suppresses an exception, and write a generator-based context manager whose cleanup survives an error.',
        relevance: 'essential',
      },
    ],
    prerequisites: ['python-functions-and-scope', 'python-iteration-and-generators'],
    related: ['transaction-acid', 'python-pytest-basics'],
    resources: [
      { kind: 'primer', id: 'python/functions-protocols' },
      { kind: 'flashcard', id: 'concept-python-finally-return' },
      { kind: 'flashcard', id: 'concept-python-exit-suppression' },
    ],
    assessments: [
      { kind: 'question', id: 'python-functions-012', objective: 'pec-flow', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'python-functions-004', objective: 'pec-flow', dimensions: ['recognition', 'mechanism'] },
      {
        kind: 'question',
        id: 'python-functions-006',
        objective: 'pec-chain',
        dimensions: ['application', 'communication'],
      },
      { kind: 'question', id: 'python-functions-005', objective: 'pec-with', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'python-functions-013', objective: 'pec-with', dimensions: ['recognition', 'mechanism'] },
      { kind: 'exercise', id: 'exercise-py-transaction-context', objective: 'pec-with', dimensions: ['application'] },
    ],
    readings: [
      { title: 'The Python Tutorial: Errors and exceptions', url: DOCS + 'tutorial/errors.html', kind: 'official' },
      {
        title: 'The Python Language Reference: The with statement',
        url: DOCS + 'reference/compound_stmts.html#the-with-statement',
        kind: 'spec',
      },
      {
        title: 'The Python Standard Library: contextlib.contextmanager',
        url: DOCS + 'library/contextlib.html#contextlib.contextmanager',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      fingerprint: '801e2c04bb3e70aa',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'try/except/else/finally, finally discarding exceptions, with protocol and @contextmanager checked against the compound statements and contextlib docs and by running 3.11.2. raise from is assessed only by one open question. except* and custom exception classes are not claimed.',
    },
  },
  {
    id: 'python-classes-and-dataclasses',
    title: 'Python classes and dataclasses',
    aliases: [
      '__init__',
      'class attribute',
      'instance attribute',
      'super()',
      'method resolution order',
      '@dataclass',
      'frozen dataclass',
      'attribute lookup',
    ],
    domain: 'python',
    summary:
      'A Python class is an object whose namespace is searched, after the instance, for attributes and methods, through its base classes in method resolution order. Instance state lives in __init__; @dataclass generates __init__, __repr__ and __eq__, and frozen dataclasses also get __hash__.',
    modules: [
      { module: 'python', subtopic: 'object-model' },
      { module: 'architecture-ddd', subtopic: 'tactical-ddd' },
    ],
    objectives: [
      {
        id: 'pcd-instances',
        level: 1,
        text: 'Distinguish instance from class attributes, write __init__ and call super().__init__, and predict what shadowing a class attribute through an instance does.',
        relevance: 'essential',
      },
      {
        id: 'pcd-dataclass',
        level: 2,
        text: 'State what @dataclass generates, how eq and frozen change __eq__ and __hash__, and use default_factory for mutable defaults.',
        relevance: 'essential',
      },
      {
        id: 'pcd-lookup',
        level: 3,
        text: 'Order the steps of attribute lookup on an instance (data descriptors, instance dict, class and bases) and explain why a property wins over an instance entry.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['python-names-and-mutability', 'python-functions-and-scope'],
    related: ['object-equality-hashing'],
    resources: [
      { kind: 'primer', id: 'python/object-model' },
      { kind: 'flashcard', id: 'concept-python-default-factory' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'python-object-011',
        objective: 'pcd-instances',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'arch-tactical-004',
        objective: 'pcd-dataclass',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'python-object-002',
        objective: 'pcd-dataclass',
        dimensions: ['recognition', 'mechanism'],
      },
      { kind: 'question', id: 'python-object-008', objective: 'pcd-lookup', dimensions: ['recognition', 'mechanism'] },
    ],
    readings: [
      { title: 'The Python Tutorial: Classes', url: DOCS + 'tutorial/classes.html', kind: 'official' },
      { title: 'The Python Standard Library: dataclasses', url: DOCS + 'library/dataclasses.html', kind: 'official' },
      {
        title: 'Descriptor HowTo Guide: invocation from an instance',
        url: DOCS + 'howto/descriptor.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      fingerprint: 'a56379dec11a3498',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Class and instance attributes, super, dataclass eq and frozen hashing and default_factory checked against the tutorial and dataclasses docs and by running 3.11.2; descriptor precedence against the data model docs. properties, dunder methods, slots, order and __post_init__ are not claimed.',
    },
  },
  {
    id: 'python-modules-and-execution',
    title: 'Python modules, imports and how CPython runs code',
    aliases: [
      'import system',
      'sys.modules',
      '__main__ guard',
      'packages and __init__.py',
      'bytecode',
      '.pyc',
      'reference counting',
      'circular import',
    ],
    domain: 'python',
    summary:
      'CPython compiles each source file to bytecode and then runs it. Importing a module executes its body once and caches the module in sys.modules; from-import copies a reference. Objects are freed when their reference count reaches zero, and a cycle collector reclaims reference cycles.',
    modules: [
      { module: 'python', subtopic: 'runtime-concurrency' },
      { module: 'testing', subtopic: 'strategy-design' },
    ],
    objectives: [
      {
        id: 'pme-imports',
        level: 2,
        text: 'Predict what an import executes and caches, what from-import binds, and what __name__ is in a script versus an imported module.',
        relevance: 'essential',
      },
      {
        id: 'pme-compile',
        level: 1,
        text: 'Explain that CPython compiles a whole file to bytecode before running it, so syntax errors precede any output while name errors occur at run time.',
        relevance: 'expected',
      },
      {
        id: 'pme-memory',
        level: 1,
        text: 'Explain that CPython frees an object when its reference count reaches zero and needs the cycle collector for reference cycles.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['python-names-and-mutability', 'python-functions-and-scope'],
    related: ['garbage-collection', 'stack-and-heap', 'python-concurrency-models'],
    resources: [
      { kind: 'primer', id: 'python/runtime-concurrency' },
      { kind: 'flashcard', id: 'concept-python-refcount-cycles' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'python-runtime-009',
        objective: 'pme-imports',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'testing-strategy-005',
        objective: 'pme-imports',
        dimensions: ['recognition', 'mechanism', 'transfer'],
      },
      {
        kind: 'question',
        id: 'python-runtime-010',
        objective: 'pme-compile',
        dimensions: ['recognition', 'mechanism'],
      },
      { kind: 'question', id: 'python-runtime-004', objective: 'pme-memory', dimensions: ['recognition', 'mechanism'] },
    ],
    readings: [
      { title: 'The Python Tutorial: Modules', url: DOCS + 'tutorial/modules.html', kind: 'official' },
      { title: 'The Python Language Reference: The import system', url: DOCS + 'reference/import.html', kind: 'spec' },
      {
        title: 'The Python Standard Library: dis, disassembler for Python bytecode',
        url: DOCS + 'library/dis.html',
        kind: 'official',
      },
      {
        title: 'The Python Standard Library: __main__, top-level code environment',
        url: DOCS + 'library/__main__.html',
        kind: 'official',
      },
    ],
    versions: [
      { tech: 'CPython', range: '3.11', note: 'Bytecode is an implementation detail that changes between releases.' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      fingerprint: 'd38dc3b1ccdbb157',
      by: 'second-model',
      checks: ['claims', 'references', 'versions'],
      limitations:
        'Import caching, from-import binding, __main__, compile-before-run and reference counting checked against the import system, __main__ and tutorial docs and by running 3.11.2. Packages and circular imports are explained but not assessed. Bytecode details vary by version.',
    },
  },
  {
    id: 'python-type-hints',
    title: 'Python type hints and what enforces them',
    aliases: ['annotations', 'typing', 'Optional', 'X | None', 'mypy', 'pyright', 'static type checker'],
    domain: 'python',
    summary:
      'Python type hints are annotations stored by the interpreter and ignored when running. Static checkers such as mypy and Pyright read them to find mismatches, including unhandled None, and libraries such as Pydantic and FastAPI read them at run time on purpose.',
    modules: [
      { module: 'python', subtopic: 'object-model' },
      { module: 'python', subtopic: 'web-data' },
    ],
    objectives: [
      {
        id: 'pth-read',
        level: 1,
        text: 'Read and write annotations such as list[int], dict[str, str] and X | None, and identify the lines a static checker would report.',
        relevance: 'expected',
      },
      {
        id: 'pth-runtime',
        level: 2,
        text: 'Explain that annotations are not enforced by the interpreter, and name which tools do act on them and when.',
        relevance: 'essential',
      },
    ],
    prerequisites: ['python-built-in-types', 'python-functions-and-scope'],
    related: ['python-classes-and-dataclasses'],
    resources: [{ kind: 'primer', id: 'python/object-model' }],
    assessments: [
      {
        kind: 'question',
        id: 'python-object-012',
        objective: 'pth-read',
        dimensions: ['recognition', 'mechanism', 'troubleshooting'],
      },
      { kind: 'question', id: 'python-object-006', objective: 'pth-runtime', dimensions: ['recognition', 'mechanism'] },
    ],
    readings: [
      { title: 'The Python Standard Library: typing', url: DOCS + 'library/typing.html', kind: 'official' },
      { title: 'PEP 604: Allow writing union types as X | Y', url: 'https://peps.python.org/pep-0604/', kind: 'spec' },
    ],
    versions: [
      { tech: 'Python', range: '3.10+', note: 'X | None in annotations needs 3.10; earlier versions use Optional[X].' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      fingerprint: '73c82da9e6431041',
      by: 'second-model',
      checks: ['claims', 'references', 'versions'],
      limitations:
        'Annotations unenforced at runtime checked against the typing docs and PEP 604 (3.10+); the five reported lines were produced by mypy 2.4.1. Pyright was not run. Generics, TypeVar and Protocol are not claimed.',
    },
  },
  {
    id: 'python-concurrency-models',
    title: 'Python concurrency models: threads, processes and asyncio',
    aliases: [
      'GIL',
      'global interpreter lock',
      'asyncio event loop',
      'blocking call in async',
      'ThreadPoolExecutor',
      'multiprocessing',
    ],
    domain: 'python',
    summary:
      'CPython offers threads, processes and asyncio. Under the GIL in the default build, threads run Python bytecode one at a time, so they suit I/O waiting; processes parallelise CPU work; asyncio multiplexes coroutines on one thread and stalls entirely if a coroutine blocks.',
    modules: [
      { module: 'python', subtopic: 'runtime-concurrency' },
      { module: 'python', subtopic: 'web-data' },
    ],
    objectives: [
      {
        id: 'pcm-async-block',
        level: 2,
        text: 'Explain why one blocking call inside a coroutine stalls every task on the event loop, and offload it with to_thread or a plain def endpoint.',
        relevance: 'essential',
      },
      {
        id: 'pcm-gil',
        level: 3,
        text: 'State what the GIL does and does not protect, and choose threads, processes or asyncio from whether the work waits or computes.',
        relevance: 'essential',
      },
      {
        id: 'pcm-tasks',
        level: 2,
        text: 'Run coroutines concurrently with tasks and gather, and keep references to background tasks so they are not garbage collected.',
        relevance: 'expected',
      },
      {
        id: 'pcm-cancel-timeout',
        level: 3,
        text: 'Bound concurrent coroutines with a semaphore, put timeouts on awaits, and cancel sibling tasks on failure so that their cleanup runs and no task leaks.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['thread', 'process'],
    related: ['shared-mutable-state', 'server-thread-pool', 'python-modules-and-execution'],
    resources: [
      { kind: 'primer', id: 'python/runtime-concurrency' },
      { kind: 'flashcard', id: 'concept-python-gather-exceptions' },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'python-runtime-002',
        objective: 'pcm-async-block',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'python-web-001',
        objective: 'pcm-async-block',
        dimensions: ['recognition', 'application'],
      },
      { kind: 'question', id: 'python-runtime-001', objective: 'pcm-gil', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'python-runtime-007', objective: 'pcm-tasks', dimensions: ['recognition', 'mechanism'] },
      {
        kind: 'question',
        id: 'python-runtime-006',
        objective: 'pcm-tasks',
        dimensions: ['application', 'recognition'],
      },
      { kind: 'exercise', id: 'exercise-py-asyncio-fetch-all', objective: 'pcm-cancel-timeout', dimensions: ['application'] },
    ],
    readings: [
      {
        title: 'The Python Standard Library: asyncio, coroutines and tasks',
        url: DOCS + 'library/asyncio-task.html',
        kind: 'official',
      },
      {
        title: 'The Python Standard Library: concurrent.futures',
        url: DOCS + 'library/concurrent.futures.html',
        kind: 'official',
      },
    ],
    versions: [
      {
        tech: 'CPython',
        range: '3.13+',
        note: 'An optional free-threaded build without the GIL exists; the default build keeps it.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against the Java SE 21 API and JLS 17.4, the Python asyncio docs, and Lamport 1978 and Mattern; the Java demos were re-run on JDK 21. Findings applied and re-reviewed. No human expert review.',
      fingerprint: 'e1d039c9ea93a020',
    },
  },
  {
    id: 'python-pytest-basics',
    title: 'Testing Python with pytest: asserts, fixtures, parametrization and patching',
    aliases: ['pytest', 'fixture', 'parametrize', 'monkeypatch', 'unittest.mock.patch', 'where to patch'],
    domain: 'python',
    summary:
      'pytest collects test functions, rewrites plain assert statements to show values, injects fixtures by parameter name with setup and teardown around yield, and expands one test over many inputs with parametrize. A patch must replace the name where the code under test looks it up.',
    modules: [
      { module: 'testing', subtopic: 'strategy-design' },
      { module: 'python', subtopic: 'functions-protocols' },
    ],
    objectives: [
      {
        id: 'ppt-structure',
        level: 1,
        text: 'Write pytest tests with plain asserts, a yield fixture for setup and teardown, and parametrize, and predict how often a fixture of default scope runs.',
        relevance: 'expected',
      },
      {
        id: 'ppt-patching',
        level: 2,
        text: 'Patch a dependency with unittest.mock or monkeypatch in the namespace where the code under test looks the name up, not where it is defined.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['python-functions-and-scope', 'python-exceptions-and-context-managers'],
    related: ['python-modules-and-execution'],
    assessments: [
      {
        kind: 'question',
        id: 'python-functions-014',
        objective: 'ppt-structure',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'testing-strategy-005',
        objective: 'ppt-patching',
        dimensions: ['recognition', 'application'],
      },
    ],
    readings: [
      {
        title: 'pytest documentation: How to use fixtures',
        url: 'https://docs.pytest.org/en/stable/how-to/fixtures.html',
        kind: 'official',
      },
      {
        title: 'pytest documentation: How to parametrize fixtures and test functions',
        url: 'https://docs.pytest.org/en/stable/how-to/parametrize.html',
        kind: 'official',
      },
      {
        title: 'The Python Standard Library: unittest.mock, where to patch',
        url: DOCS + 'library/unittest.mock.html#where-to-patch',
        kind: 'official',
      },
    ],
    versions: [{ tech: 'pytest', range: '8 and 9', note: 'Fixture lifecycle checked with pytest 9.2.0.' }],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      fingerprint: '0f0938e5b4417af1',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Fixture lifecycle, parametrize and patching where the name is looked up checked against pytest and unittest.mock docs and by running pytest 9.2.0 and Python 3.11.2. pytest 8 was not run. No primer teaches pytest; the lesson does. conftest, markers and plugins are not claimed.',
    },
  },
])
