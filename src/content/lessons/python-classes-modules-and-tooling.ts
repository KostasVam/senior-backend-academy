import { defineLessons } from '../define'

/**
 * Python fundamentals, second lesson (Part 4.1): classes and dataclasses, modules and how
 * CPython runs code, type hints, and testing with pytest. Every practice step reuses an
 * existing mapped item.
 */
export default defineLessons([
  {
    id: 'python-classes-modules-and-tooling',
    title: 'Python classes, modules, type hints and pytest',
    objectives: [
      { concept: 'python-classes-and-dataclasses', objective: 'pcd-instances' },
      { concept: 'python-classes-and-dataclasses', objective: 'pcd-dataclass' },
      { concept: 'python-classes-and-dataclasses', objective: 'pcd-lookup' },
      { concept: 'python-modules-and-execution', objective: 'pme-imports' },
      { concept: 'python-modules-and-execution', objective: 'pme-compile' },
      { concept: 'python-modules-and-execution', objective: 'pme-memory' },
      { concept: 'python-type-hints', objective: 'pth-read' },
      { concept: 'python-type-hints', objective: 'pth-runtime' },
      { concept: 'python-pytest-basics', objective: 'ppt-structure' },
      { concept: 'python-pytest-basics', objective: 'ppt-patching' },
    ],
    level: 2,
    prerequisites: ['python-names-and-mutability', 'python-functions-and-scope', 'python-built-in-types'],
    minutes: 60,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['python-names-and-mutability', 'python-functions-and-scope', 'python-built-in-types'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: when is an object freed',
        items: [{ kind: 'question', id: 'python-runtime-004' }],
      },
      {
        id: 'classes-explained',
        type: 'explanation',
        title: 'Classes, instance state, inheritance and dataclasses',
        depths: {
          refresher: [
            '- A `class` body runs once; names assigned in it are **class attributes**, shared by all instances. State per object is assigned through `self` in `__init__`.',
            '- Reading `obj.name` searches the instance, then the class, then its base classes. Assigning `obj.name = v` always writes to the instance and **shadows** a class attribute.',
            '- A mutable class attribute (a list or dict) is shared by every instance: initialize per-object containers in `__init__`.',
            '- A subclass overrides methods by name and calls the parent with `super()`; `super().__init__(...)` runs the parent initializer.',
            '- `@dataclass` generates `__init__`, `__repr__` and `__eq__` from annotations. `frozen=True` blocks assignment and, with `eq=True`, adds `__hash__`; a plain `eq=True` dataclass is unhashable. Mutable defaults need `field(default_factory=list)`.',
          ].join('\n'),
          foundational: [
            'A `class` statement runs its body once and creates a class object. Names assigned in the body, such as `currency = "EUR"` or methods, are **class attributes**. Calling the class creates an instance and runs `__init__`, where state that belongs to one object is assigned through `self`: `self.balance = 0`.',
            '',
            'Reading `obj.currency` looks in the instance first, then in the class, then in the base classes in their method resolution order (`Class.__mro__`). Assigning `obj.currency = "GBP"` never changes the class: it creates or updates an **instance attribute** that shadows the class one for that object only.',
            '',
            '```python\nclass Account:\n    currency = "EUR"      # class attribute, shared\n    audit = []            # also shared: one list for every instance\n\n    def __init__(self, owner):\n        self.owner = owner      # instance attributes\n        self.balance = 0\n```',
            '',
            'Because `audit` is created once, when the class body runs, appending to it through any instance changes the list that all instances see. Use class attributes for constants; create lists and dicts per object in `__init__`.',
            '',
            "**Inheritance.** `class Savings(Account):` inherits the attributes and methods of `Account` and may override them. A subclass that defines its own `__init__` must call `super().__init__(owner)` to run the parent initializer, otherwise the parent's attributes are never set.",
            '',
            '**Dataclasses.** For classes that mainly hold data, `@dataclass` generates `__init__`, `__repr__` and `__eq__` from the annotated fields, so `Money("10", "EUR") == Money("10", "EUR")` is true where a plain class would compare by identity. The decorator also decides hashing: with `eq=True` (the default) and `frozen=False`, `__hash__` is set to `None`, so instances cannot be set members or dict keys; `frozen=True` makes instances immutable and generates `__hash__` from the fields. A list or dict default is rejected; write `field(default_factory=list)` so each instance gets its own.',
            '',
            '```python\nfrom dataclasses import dataclass, field\n\n@dataclass(frozen=True)\nclass Money:\n    amount: int          # minor units\n    currency: str\n\n@dataclass\nclass Basket:\n    items: list = field(default_factory=list)\n```',
            '',
            "**Common misconceptions.** `obj.attr = value` does not update the class attribute. A list in the class body is not a separate list per instance. A subclass `__init__` does not call the parent's automatically. Equal dataclass instances are not hashable unless the dataclass is frozen (or defines `__hash__`).",
          ].join('\n'),
          mechanism: [
            'What `obj.name` does, in the order `object.__getattribute__` applies:',
            '',
            '1. Find `name` on the type, walking the MRO. If it is a **data descriptor** (it defines `__set__` or `__delete__`, as `property` and `__slots__` members do), call its `__get__`. A data descriptor wins even if the instance dictionary has an entry with the same name.',
            '2. Otherwise look in the instance `__dict__`.',
            '3. Otherwise use what step 1 found: call `__get__` for a non-data descriptor (every ordinary function is one, which is how a function becomes a bound method), or return the class attribute as it is.',
            '4. Otherwise call `__getattr__` if the class defines it, else raise `AttributeError`.',
            '',
            'So a `property` named `x` still wins when someone puts `x` into `obj.__dict__` directly, and a method can be shadowed by an instance attribute of the same name.',
          ].join('\n'),
          production: [
            '- Use frozen dataclasses (or tuples) for value objects such as money and identifiers, so they are safe set members and dict keys.',
            '- Never initialize per-request state in the class body; it leaks between requests in a long-running process.',
            '- Call `super().__init__()` in every hierarchy, especially with mixins.',
            '- Prefer composition and small classes to deep hierarchies; Python lets you override anything, so the contract is whatever the tests and docs say.',
          ].join('\n'),
        },
        simplifications: [
          'Metaclasses, `__slots__` details and multiple-inheritance corner cases are left out.',
          'Dataclass options such as `slots=True`, `order=True` and `__post_init__` are not covered.',
        ],
      },
      {
        id: 'class-attribute-worked',
        type: 'worked-example',
        title: 'Worked example: a list that every account shares',
        problem:
          "A class `Account` has `audit = []` in its body, and `deposit` appends `(owner, amount)` to `self.audit`. Two accounts, `ana` and `bo`, each make a deposit. A test finds that `ana`'s audit trail contains `bo`'s deposit. Explain why and fix it.",
        assumptions: ['Python 3.11.', 'The audit trail must be per account.'],
        steps: [
          {
            text: 'Find where the list is created: in the class body, which runs once when the class is defined.',
            why: 'Only one list object exists, and it is stored as a class attribute.',
            state: 'Account.audit -> one list',
          },
          {
            text: 'Follow `self.audit.append(...)`: the lookup finds no `audit` on the instance, so it falls through to the class attribute and appends to that single list.',
            why: 'Attribute reads search instance, then class. Mutating the found object changes the shared one; no assignment happened, so nothing was copied onto the instance.',
            state: 'ana.audit is bo.audit is Account.audit',
          },
          {
            text: 'Create the list per instance. Write the one line to add in `__init__` before reading the answer.',
            why: 'An assignment through `self` creates an instance attribute, which shadows the class attribute for that object. Each call of `__init__` builds a new list.',
            learnerCompletes: true,
            code: {
              language: 'python',
              code: 'def __init__(self, owner):\n    self.owner = owner\n    self.balance = 0\n    self.audit = []',
            },
          },
        ],
        result:
          'With `self.audit = []` in `__init__`, `ana.audit is bo.audit` is `False`, and each trail holds only its own deposits.',
        incorrectApproach: {
          approach:
            'Write `self.audit = self.audit + [(owner, amount)]` in `deposit` and leave `audit = []` in the class body.',
          whyItFails:
            'It does stop the sharing, because the assignment creates an instance attribute, but only after the first deposit: before that, `acct.audit` still reads the shared list, and code that appends elsewhere still leaks. Create the per-instance list once, in `__init__`.',
        },
        next: { kind: 'question', id: 'python-object-011' },
      },
      {
        id: 'modules-and-execution',
        type: 'explanation',
        title: 'Modules, imports and how CPython runs a file',
        depths: {
          refresher: [
            '- A **module** is a `.py` file; a **package** is a directory of modules (usually with `__init__.py`, which runs on first import).',
            '- `import m` finds `m` in `sys.modules` or loads it: the module **body runs once**, and the module object is cached. Later imports reuse it.',
            '- `from m import name` binds the current object to a new name in your namespace; later rebinding of `m.name` is not seen.',
            '- `__name__` is `"__main__"` in the script you start and the module name when imported; `if __name__ == "__main__":` guards script-only code.',
            '- CPython compiles each file to **bytecode** before running any of it: syntax errors appear before any output, while a misspelled name fails only when its line runs. Imported modules cache bytecode in `__pycache__/*.pyc`.',
            '- Objects are freed when their reference count reaches zero; the cycle collector reclaims reference cycles.',
          ].join('\n'),
          foundational: [
            'A **module** is a Python file, and a **package** is a directory of modules. `import config` searches `sys.modules`, the dictionary of modules already loaded. If it is not there, Python finds `config.py`, creates a module object, **executes the file from top to bottom** to fill the module namespace, and stores the module in `sys.modules`. Every later `import config`, anywhere in the program, finds that object and runs nothing. Module-level code is therefore one-time initialization, so keep side effects such as connecting to a database out of it.',
            '',
            '`from config import SETTINGS` runs the same import and then binds the current object behind `config.SETTINGS` to the name `SETTINGS` in your own namespace. If `config` later rebinds its `SETTINGS` to a different object, your name still points at the old one. Use `config.SETTINGS` when you need to follow changes.',
            '',
            'A file run as `python main.py` gets the name `"__main__"`; the same file imported by another module gets its own name. The idiom `if __name__ == "__main__":` runs code only when the file is the entry point.',
            '',
            'Two modules that import each other (a **circular import**) fail when one needs a name from the other before that module finished executing. Break the cycle by moving shared definitions into a third module, importing inside the function that needs a name, or rethinking the dependency direction.',
            '',
            '**How CPython runs the code.** The interpreter first **compiles** the whole source file to **bytecode**, instructions for its virtual machine, and then executes them in a loop. Syntax errors are found during compilation, so a file with a missing parenthesis on its last line prints nothing at all. Names are resolved only at run time, so a misspelled name raises `NameError` when that line executes, after earlier statements already ran. Bytecode of imported modules is cached in `__pycache__` as `.pyc` files to skip recompilation, and you can inspect it with the `dis` module. Bytecode is an implementation detail and changes between CPython versions.',
            '',
            '**Memory.** CPython keeps a reference count on every object and frees the object immediately when the count reaches zero, so `del name` on the last reference releases it at once. Objects that reference each other (a cycle) never reach zero by themselves; a separate cycle collector finds and frees them.',
            '',
            '**Common misconceptions.** Every `import` statement does not re-run the module. `from m import x` does not stay in sync with `m.x`. Python does not check names before it runs. A syntax error does not allow earlier lines to run.',
          ].join('\n'),
          production: [
            '- Keep module bodies to definitions and cheap constants; start connections and read configuration from an entry point function. Import-time work slows startup and makes tests hard.',
            '- Tests that patch a module attribute must patch the name where it is looked up (see the pytest section).',
            '- Precompile (`python -m compileall`) or set `PYTHONDONTWRITEBYTECODE` for read-only containers; `__pycache__` can always be deleted safely.',
            '- Rely on `with` for resources, not on `__del__` and reference counting, which are CPython implementation details.',
          ].join('\n'),
        },
        simplifications: [
          'Import hooks, namespace packages, relative-import rules and `importlib.reload` are not covered.',
          'The cycle collector is described only as the mechanism for reference cycles.',
        ],
      },
      {
        id: 'two-phases',
        type: 'diagram',
        title: 'What happens before and after the first line runs',
        purpose:
          'Notice that errors fall into two groups by when they are found: syntax errors during compilation, before anything runs, and name or type errors during execution, after earlier statements already ran.',
        exhibit: {
          id: 'cpython-phases',
          kind: 'table',
          title: 'The two phases of running python script.py',
          columns: ['Phase', 'What CPython does', 'Errors found here', 'Output so far'],
          rows: [
            [
              '1. Compile',
              'Parses the whole file and generates bytecode for each function and the module body',
              'SyntaxError, IndentationError',
              'None: no statement has run',
            ],
            [
              '2. Execute',
              'Runs the module bytecode statement by statement; `def` creates function objects; `import` loads and runs other modules once',
              'NameError, TypeError, ImportError and all other exceptions',
              'Everything printed before the failing line',
            ],
          ],
          caption: 'Imported modules go through the same two phases once; their bytecode is cached in __pycache__.',
        },
        alt: 'A table with two rows. Phase one, compile: CPython parses the whole file and generates bytecode; it can report SyntaxError and IndentationError, and no output has been produced yet. Phase two, execute: CPython runs the bytecode statement by statement, def creates function objects and import loads other modules once; it can raise NameError, TypeError, ImportError and other exceptions, and everything printed before the failing line has already appeared.',
      },
      {
        id: 'hints-explained',
        type: 'explanation',
        title: 'Type hints: what they are and who reads them',
        depths: {
          refresher: [
            '- Annotations (`def f(x: int) -> str`, `n: int = 0`) are stored by the interpreter and **not enforced**.',
            '- Common forms: `list[int]`, `dict[str, str]`, `tuple[int, ...]`, `X | None` (Python 3.10+; `Optional[X]` earlier), `Sequence[int]`, `Callable[[int], str]`.',
            '- **Static checkers** (mypy, Pyright) read hints before the program runs and report mismatches, including use of a value that may be `None`.',
            '- **Libraries** such as Pydantic, FastAPI and dataclasses read annotations at run time on purpose, to validate or to define fields.',
          ].join('\n'),
          foundational: [
            'A type hint says what type a parameter, return value or variable is meant to have. Python stores it (in `__annotations__`) and then ignores it: `def double(x: int) -> int` happily accepts `"ab"` and returns `"abab"`. Nothing is checked when the program runs.',
            '',
            'The hints are useful because two kinds of tools read them. **Static type checkers** such as mypy and Pyright analyse the source without running it and report mismatches; teams run them in CI. **Libraries** that introspect annotations deliberately, such as Pydantic and FastAPI, validate input against them at run time, and `@dataclass` uses them to find its fields.',
            '',
            'Read the common forms like this: `list[int]` is a list of integers; `dict[str, str]` maps strings to strings; `X | None` means a value of type `X` or `None` (written `Optional[X]` before Python 3.10); `Sequence[int]` accepts any read-only sequence (list, tuple), so it is the better parameter type when the function does not need list methods.',
            '',
            'The most valuable check is for `None`. Given `user: dict[str, str] | None`, a checker flags `user["name"]` because `None` is not indexable; the fix is to narrow the value first with `if user is None: return ...`. Checkers also report a `str` passed where `list[int]` is declared, an `int` variable rebound to a string, and a tuple passed where a `list[int]` is declared.',
            '',
            '**Common misconceptions.** A hint does not make Python raise `TypeError` for a wrong argument. `list[int]` does not accept a tuple. A hint written correctly does not prove the program is correct; it only records an intention that tools can check.',
          ].join('\n'),
          production: [
            '- Run mypy or Pyright in CI, adopted module by module, with stricter settings for new code.',
            '- Annotate public function signatures and use `X | None` returns to force callers to handle absence.',
            '- Use the most general read-only type for parameters (`Sequence`, `Iterable`, `Mapping`).',
            '- FastAPI and Pydantic turn the same hints into request validation and documentation, so a wrong hint there changes behaviour, unlike elsewhere.',
          ].join('\n'),
        },
        simplifications: ['Generics, `TypeVar`, `Protocol`, `TypedDict` and variance are not covered.'],
      },
      {
        id: 'pytest-explained',
        type: 'explanation',
        title: 'pytest: asserts, fixtures, parametrization and patching',
        depths: {
          refresher: [
            '- pytest finds functions named `test_*` in files named `test_*.py` and uses plain `assert`; on failure it shows the compared values.',
            '- A **fixture** is a function marked `@pytest.fixture`; a test asks for it by **parameter name**. Code before `yield` is setup, the yielded value is injected, the code after `yield` is teardown and runs even if the test fails. The default scope is `function`: once per test.',
            '- `@pytest.mark.parametrize("a, b", [(1, 2), (3, 4)])` creates one test per tuple.',
            '- `pytest.raises(ExcType)` asserts that a block raises.',
            '- **Patch where the name is looked up.** If the code under test did `from time import time as now`, patch `module_under_test.now`, not `time.time`. `monkeypatch.setattr` and `unittest.mock.patch` follow the same rule.',
          ].join('\n'),
          foundational: [
            'pytest discovers tests by name (`test_*.py` files, `test_*` functions) and runs them as plain functions. You write ordinary `assert` statements; pytest rewrites them so a failure shows the values on both sides.',
            '',
            'A **fixture** supplies something a test needs, such as a database connection or a temporary directory. The test lists the fixture\'s name as a parameter and pytest calls the fixture and passes the result in. With `yield`, the code before it is **setup**, the yielded value is what the test receives, and the code after it is **teardown**, which runs when the test ends, whether it passed or failed. A fixture is created per test (**function scope**) unless you widen the scope with `@pytest.fixture(scope="module")` or `"session"`.',
            '',
            '```python\nimport pytest\n\n@pytest.fixture\ndef conn():\n    c = open_connection()\n    yield c\n    c.close()                    # teardown, always runs\n\n@pytest.mark.parametrize("amount, expected", [(100, 95), (0, 0), (-5, 0)])\ndef test_fee(conn, amount, expected):\n    assert apply_fee(amount) == expected\n```',
            '',
            '`parametrize` turns the one function into three test items, each reported on its own, and each requesting its own function-scoped `conn`. Use `with pytest.raises(ValueError):` to assert an exception.',
            '',
            "**Patching.** To replace a dependency during a test, use `unittest.mock.patch` or pytest's `monkeypatch`. The rule: patch the name **where the code under test looks it up**. If `billing.py` has `from time import time as now`, then `billing.now` is its own name bound to the original function at import time. Patching `time.time` changes the attribute of the `time` module and `billing.now` does not notice; patch `billing.now` instead. Both patching tools restore the original when the test ends.",
            '',
            '**Common misconceptions.** A fixture does not run once per file by default. Fixture teardown is not skipped when a test fails. Patching the module where something is defined does not affect copies of the name imported elsewhere with `from ... import`.',
          ].join('\n'),
          production: [
            '- Keep fixtures function-scoped for isolation, and widen the scope only for expensive read-only resources; reset state per test (for example with a transaction rolled back after each test).',
            '- Avoid module-level mutable state shared between tests: order-dependent failures are hard to diagnose.',
            '- Patch at the boundary of your code (an HTTP client, the clock, an environment variable), not deep inside libraries, and prefer passing dependencies as arguments, which needs no patching.',
            '- Run tests in random order (for example with `pytest-randomly`) in CI to expose hidden coupling.',
          ].join('\n'),
        },
        simplifications: ['Fixture factories, `conftest.py` discovery, markers and plugins are not covered.'],
      },
      {
        id: 'patch-where-used-worked',
        type: 'worked-example',
        title: 'Worked example: freezing the clock in a test',
        problem:
          'The module `billing.py` contains `from time import time as now` and `def stamp(): return now()`. Write a pytest test that makes `stamp()` return `1000.0`.',
        assumptions: ['pytest with `unittest.mock` or the `monkeypatch` fixture.', 'The module must not be changed.'],
        steps: [
          {
            text: 'Find the name that `stamp` looks up when it runs: the global name `now` in the module `billing`.',
            why: 'Patching works by replacing a name in a namespace. It only helps if the code under test reads the name from that namespace.',
            state: 'billing.now -> the original time.time function',
          },
          {
            text: 'Try patching `time.time`. The assertion `billing.stamp() == 1000.0` fails.',
            why: '`from time import time as now` bound `billing.now` to the function object once, at import. Replacing the attribute `time.time` leaves that binding alone.',
          },
          {
            text: 'Patch the name where it is used. Write the `with` statement, or the `monkeypatch.setattr` call, yourself.',
            why: 'Replacing `billing.now` changes exactly what `stamp` reads. The patch is undone when the block (or the test) ends.',
            learnerCompletes: true,
            code: {
              language: 'python',
              code: 'from unittest import mock\nimport billing\n\n\ndef test_stamp():\n    with mock.patch("billing.now", return_value=1000.0):\n        assert billing.stamp() == 1000.0\n\n\ndef test_stamp_monkeypatch(monkeypatch):\n    monkeypatch.setattr(billing, "now", lambda: 1000.0)\n    assert billing.stamp() == 1000.0',
            },
          },
        ],
        result:
          'Patching `billing.now` makes `stamp()` return 1000.0 in both tests, and the real clock is restored after each test.',
        incorrectApproach: {
          approach: 'Patch `time.time` because that is where the function is defined.',
          whyItFails:
            'The patch changes the `time` module only. `billing.now` was bound to the original function when `billing` was imported, so `stamp()` keeps returning the real time.',
        },
        next: { kind: 'question', id: 'testing-strategy-005' },
      },
      {
        id: 'guided-annotations',
        type: 'guided',
        title: 'Guided practice: what hints do at run time',
        item: { kind: 'question', id: 'python-object-006' },
        support:
          'For each statement ask which tool would act on the annotation: the interpreter, a static checker, or a library that reads annotations on purpose. Hints are available if you are stuck.',
      },
      {
        id: 'recall-classes',
        type: 'recall',
        title: 'Recall: class attributes, instance attributes and super()',
        item: { kind: 'question', id: 'python-object-011' },
      },
      {
        id: 'apply-dataclass',
        type: 'application',
        title: 'Application: dataclass equality and hashing',
        item: { kind: 'question', id: 'arch-tactical-004' },
      },
      {
        id: 'apply-lookup',
        type: 'application',
        title: 'Application: the order of attribute lookup',
        item: { kind: 'question', id: 'python-object-008' },
      },
      {
        id: 'apply-imports',
        type: 'application',
        title: 'Application: what an import runs and binds',
        item: { kind: 'question', id: 'python-runtime-009' },
      },
      {
        id: 'apply-compile',
        type: 'application',
        title: 'Application: compile time versus run time errors',
        item: { kind: 'question', id: 'python-runtime-010' },
      },
      {
        id: 'apply-hints',
        type: 'application',
        title: 'Application: reading annotations like a type checker',
        item: { kind: 'question', id: 'python-object-012' },
      },
      {
        id: 'apply-pytest',
        type: 'application',
        title: 'Application: fixture lifecycle with parametrize',
        item: { kind: 'question', id: 'python-functions-014' },
      },
      {
        id: 'transfer-patching',
        type: 'transfer',
        title: 'Transfer: patching a name that was imported with from',
        item: { kind: 'question', id: 'testing-strategy-005' },
        shift:
          'The question moves from what an import binds in one program to a test that replaces a dependency, where the same binding rule decides whether the patch has any effect.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Class attributes are shared; per-instance state belongs in `__init__`. Assignment through an instance shadows the class attribute, and a subclass must call `super().__init__()`.',
          '`@dataclass` generates `__init__`, `__repr__` and `__eq__`; only a frozen dataclass (or one defining `__hash__`) is hashable. Mutable defaults need `default_factory`.',
          'An import runs a module body once and caches it in `sys.modules`; `from m import x` copies a reference. CPython compiles the whole file to bytecode before running it, so syntax errors precede any output.',
          'Type hints are not enforced by the interpreter; static checkers and libraries such as Pydantic and FastAPI act on them.',
          'pytest fixtures are function-scoped by default and tear down after each test; patch the name where the code under test looks it up.',
        ],
      },
    ],
    completion: {
      attempt: [
        'recall-classes',
        'apply-dataclass',
        'apply-imports',
        'apply-compile',
        'apply-hints',
        'apply-pytest',
        'transfer-patching',
      ],
    },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      fingerprint: '594df8ee9eeda972',
      by: 'second-model',
      checks: ['claims', 'explanation', 'executed', 'output'],
      limitations:
        'Drafted and reviewed by models, no human review. Class, dataclass, import and compile examples run on 3.11.2; patching examples run with pytest 9.2.0; mypy 2.4.1 run on the hints question. Production advice was not checked against sources. pytest 8 and Pyright were not run.',
    },
  },
])
