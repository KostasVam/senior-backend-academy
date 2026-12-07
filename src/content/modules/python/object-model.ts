import { code, defineQuestions } from '@/content/define'

export default defineQuestions('python', 'object-model', [
  {
    id: 'python-object-001',
    tags: ['mutable-default', 'function-definition', 'aliasing'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Calling a function that has a list as a default value',
    prompt: 'What does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          def add_tag(tag, tags=[]):
              tags.append(tag)
              return tags


          first = add_tag("urgent")
          second = add_tag("billing")
          third = add_tag("audit", [])

          print(first)
          print(second)
          print(third)
          print(first is second)
        `,
        expectedOutput: "['urgent', 'billing']\n['urgent', 'billing']\n['audit']\nTrue\n",
      },
    ],
    options: [
      {
        id: 'a',
        text: "`['urgent']`, `['billing']`, `['audit']`, `False`",
        rationale:
          'This assumes the default expression `[]` is evaluated on every call. It is evaluated once, when the `def` statement runs, and the resulting list is stored on the function object.',
      },
      {
        id: 'b',
        text: "`['urgent', 'billing']`, `['urgent', 'billing']`, `['audit']`, `True`",
        rationale:
          'Correct. Both calls without a second argument append to the single default list and return it, so `first` and `second` are the same object. The third call supplies its own list, so the default is not involved.',
      },
      {
        id: 'c',
        text: "`['urgent']`, `['urgent', 'billing']`, `['audit']`, `False`",
        rationale:
          'This treats `first` as a snapshot taken at the first call. `first` is a reference to the default list itself, so it shows every later append.',
      },
      {
        id: 'd',
        text: "`['urgent', 'billing']`, `['urgent', 'billing']`, `['urgent', 'billing', 'audit']`, `True`",
        rationale:
          'An explicitly passed argument replaces the default for that call. The fresh `[]` passed by the caller is a different object from the default list.',
      },
      {
        id: 'e',
        text: "`['urgent', 'billing']`, `['urgent', 'billing']`, `['audit']`, `False`",
        rationale:
          'The contents are right, but the two names do not hold equal copies: the function returns the very same list object both times, so `is` is `True`.',
      },
    ],
    answer: 'b',
    explanation:
      'Default parameter values are evaluated **once, when the `def` statement is executed**, not each time the function is called. The resulting objects are stored on the function (`add_tag.__defaults__`). Every call that omits `tags` therefore receives the *same* list.\n\n- The first call appends `"urgent"` to the default list and returns it.\n- The second call appends `"billing"` to the same list and returns it again, so `first` and `second` are two names for one object.\n- The third call passes its own list, so the default is untouched.\n\nThe idiomatic fix is a sentinel: `def add_tag(tag, tags=None):` followed by `if tags is None: tags = []`. With immutable defaults (numbers, strings, tuples, `None`) the sharing is harmless because nothing can mutate the shared object.',
    productionImplications:
      'In a long-running service this is state that leaks between requests: a default list or dict fills up over the life of the process, so one tenant sees another tenant\'s items, memory grows slowly, and the defect disappears on restart and cannot be reproduced in a single-call unit test. The same rule applies to defaults such as `datetime.now()` or `uuid4()`, which are frozen at import time. Linters catch it (Ruff and flake8-bugbear rule B006); enable the rule instead of relying on review.',
    misconceptions: [
      {
        claim: 'Default arguments are evaluated each time the function is called.',
        correction:
          'They are evaluated once, when the function is defined. Only the function body runs per call.',
      },
      {
        claim: 'Returning the list gives the caller a copy.',
        correction:
          'Python passes and returns references. The caller holds the default object itself and can mutate it for every future caller.',
      },
    ],
    modelAnswer:
      'It prints urgent and billing twice, then audit, then True. Default values are evaluated once when the def statement runs and are stored on the function object, so both calls that omit the argument append to the same list and return that same list, which is why the identity check is true. The third call passes its own list, so it is independent. I fix this with a None default and create the list inside the body. In a service this matters because the default lives as long as the process, so it becomes hidden state shared across requests.',
    followUps: [
      {
        prompt: 'A reviewer suggests `tags = tags or []` as the fix. What is the subtle difference from `if tags is None`?',
        difficulty: 'intermediate',
        keyPoints: [
          '`or` replaces every falsy argument, including an empty list the caller passed on purpose',
          'The caller then no longer sees appends made to the list they supplied',
          '`is None` only replaces the sentinel and keeps the caller\'s object',
        ],
      },
      {
        prompt: 'Is there any legitimate use of a mutable default?',
        difficulty: 'advanced',
        keyPoints: [
          'A deliberately shared cache or registry, although `functools.cache` or a module-level object states the intent better',
          'Binding a loop variable at definition time (`lambda x, i=i: ...`) uses the same evaluate-once rule with immutable values',
          'If used, it must be documented and usually guarded for thread safety',
        ],
      },
    ],
    prerequisites: ['Names are references to objects', 'Mutable versus immutable types'],
    versions: [{ tech: 'Python', range: '3.x', note: 'The rule is part of the language and has not changed.' }],
    references: [
      {
        title: 'Python FAQ: Why are default values shared between objects?',
        url: 'https://docs.python.org/3/faq/programming.html#why-are-default-values-shared-between-objects',
        kind: 'official',
      },
      {
        title: 'The Python Language Reference: Function definitions',
        url: 'https://docs.python.org/3/reference/compound_stmts.html#function-definitions',
        kind: 'spec',
      },
    ],
    hints: ['When is the expression `[]` in the signature evaluated?', 'How many list objects does the program create in total?'],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'python-object-002',
    tags: ['dataclasses', 'eq-hash-contract', 'hashability', 'frozen'],
    difficulty: 'advanced',
    format: 'predict-output',
    interaction: 'single',
    title: 'Dataclass instances as members of a set',
    prompt: 'What does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          from dataclasses import dataclass


          @dataclass
          class Account:
              iban: str


          @dataclass(frozen=True)
          class AccountId:
              iban: str


          print(Account("X1") == Account("X1"))
          print(len({AccountId("X1"), AccountId("X1")}))
          try:
              print(len({Account("X1"), Account("X1")}))
          except TypeError as exc:
              print(type(exc).__name__)
        `,
        expectedOutput: 'True\n1\nTypeError\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`True`, `1`, `2`',
        rationale:
          'This assumes `Account` keeps the identity-based `__hash__` inherited from `object`. A class that defines `__eq__` without `__hash__` has its `__hash__` set to `None`, and `@dataclass` generates `__eq__`.',
      },
      {
        id: 'b',
        text: '`True`, `1`, `1`',
        rationale:
          'A field-based `__hash__` is generated only when the instances are also frozen (`eq=True, frozen=True`) or when `unsafe_hash=True` is requested. A plain `@dataclass` is mutable, so no hash is generated.',
      },
      {
        id: 'c',
        text: '`True`, `1`, `TypeError`',
        rationale:
          'Correct. Both classes get a field-based `__eq__`. The frozen class also gets a field-based `__hash__`, so the set deduplicates. The mutable class has `__hash__ = None`, so building the set raises `TypeError`.',
      },
      {
        id: 'd',
        text: '`False`, `1`, `TypeError`',
        rationale:
          '`eq=True` is the default for `@dataclass`, frozen or not, so two instances with equal fields compare equal.',
      },
      {
        id: 'e',
        text: '`True`, `2`, `2`',
        rationale:
          'This assumes hashing stays identity-based in both classes. Neither class keeps the inherited hash: one receives a field-based hash, the other becomes unhashable.',
      },
    ],
    answer: 'c',
    explanation:
      'Two rules combine.\n\n**The data model.** Objects that compare equal must have equal hashes, and the hash must not change while the object sits in a `set` or is a `dict` key. To protect that rule, a class that overrides `__eq__` without defining `__hash__` has `__hash__` implicitly set to `None`, which makes its instances unhashable.\n\n**The `@dataclass` decision table.**\n\n- `eq=True, frozen=False` (the default): `__eq__` compares the fields as a tuple, and `__hash__` is set to `None`. Instances are mutable, so a field-based hash could change after insertion.\n- `eq=True, frozen=True`: a `__hash__` based on the fields is generated. The instance cannot be reassigned, so the hash is stable.\n- `eq=False`: the identity-based `__eq__` and `__hash__` from `object` are kept.\n- `unsafe_hash=True` forces a field-based hash on a mutable class; the name is the warning.\n\nSo `Account("X1") == Account("X1")` is `True`, the two `AccountId` objects collapse to one set member, and the `Account` set literal raises `TypeError` because `Account` is unhashable. The program prints only the exception type, because the wording of the message differs between Python versions.',
    productionImplications:
      'Identifiers and value objects that serve as dictionary keys, cache keys or set members should be frozen dataclasses (or tuples, or `NamedTuple`). Entities with mutable state should not be hashed by value: either leave them unhashable or declare `eq=False` and key collections by their id. The failure mode of forcing a hash on a mutable object is worse than a `TypeError`: after a field changes, the object is still in the set but can no longer be found, which shows up as duplicate processing or a cache that grows without bound. Note that `frozen=True` is shallow: a frozen dataclass holding a list is still unhashable at runtime.',
    misconceptions: [
      {
        claim: 'Every Python object is hashable unless it is a built-in container.',
        correction:
          'Any class that defines `__eq__` without `__hash__` becomes unhashable, and that includes every default `@dataclass`.',
      },
      {
        claim: '`frozen=True` only blocks attribute assignment and has no effect on hashing.',
        correction: 'Together with the default `eq=True` it is what makes `@dataclass` generate a field-based `__hash__`.',
      },
    ],
    modelAnswer:
      'It prints True, then one, then a TypeError saying Account is unhashable. A dataclass generates a field-based equals by default. The data model says that if a class defines equality without a hash, its hash is set to None, because equal objects must hash equally and the hash must stay stable inside a set or dict. Dataclasses follow that: mutable with eq means unhashable, frozen with eq means a field-based hash is generated. So the frozen identifier deduplicates in the set and the mutable one cannot be put in a set at all. In practice I make value objects and keys frozen, and I key mutable entities by their id.',
    followUps: [
      {
        prompt: 'Someone "fixes" the error with `@dataclass(unsafe_hash=True)` on the mutable class. Describe the bug this can produce.',
        difficulty: 'advanced',
        keyPoints: [
          'The object is stored in the bucket for its hash at insertion time',
          'Mutating a field changes the hash, so `obj in the_set` looks in a different bucket and returns False',
          'The object is still iterated and still occupies memory; it can even be added a second time',
          'Fix by freezing the type or by hashing only an immutable identity field',
        ],
      },
      {
        prompt: 'Why can `1`, `1.0` and `Decimal("1.00")` not coexist as three separate keys in one dict?',
        difficulty: 'expert',
        keyPoints: [
          'They compare equal across numeric types',
          'The numeric types implement a common hash so that equal numbers hash equally',
          'The dict therefore treats them as one key; the first inserted key object is kept and the value is overwritten',
          'The same reasoning means `Decimal("1.10")` and `Decimal("1.1")` are one key although their `str` differs',
        ],
      },
    ],
    prerequisites: ['How hash tables locate a key', 'Dunder methods `__eq__` and `__hash__`', 'The `@dataclass` decorator'],
    versions: [
      { tech: 'Python', range: '3.7+', note: 'Dataclasses were added in 3.7; the hashing rules have not changed since.' },
      { tech: 'CPython', range: '3.11 to 3.14', note: 'The wording of the unhashable-type TypeError message varies by version; the exception type does not.' },
    ],
    references: [
      {
        title: 'dataclasses: the @dataclass decorator (eq, frozen, unsafe_hash)',
        url: 'https://docs.python.org/3/library/dataclasses.html#dataclasses.dataclass',
        kind: 'official',
      },
      {
        title: 'Data model: object.__hash__',
        url: 'https://docs.python.org/3/reference/datamodel.html#object.__hash__',
        kind: 'spec',
      },
    ],
    hints: ['Which dunder methods does a plain `@dataclass` generate?', 'What does Python do to `__hash__` when a class defines `__eq__` only?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'python-object-003',
    tags: ['shallow-copy', 'deep-copy', 'aliasing', 'shared-state'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Per-tier limits built from a shared template',
    prompt:
      'After the first premium customer is served, **every** customer of the service gets a daily transfer limit of 10000 instead of 2000, until the process restarts.\n\nSelect the **one line** that creates the unintended sharing.',
    snippet: {
      language: 'python',
      code: code`
        DEFAULT_LIMITS = {"currency": "EUR", "daily": {"card": 500, "transfer": 2000}}


        def limits_for(tier):
            limits = DEFAULT_LIMITS.copy()
            limits["tier"] = tier
            if tier == "premium":
                limits["daily"]["transfer"] = 10000
            return limits


        premium = limits_for("premium")
        standard = limits_for("standard")
        print(standard["daily"]["transfer"])   # expected 2000, prints 10000
      `,
    },
    answer: [5],
    lineNotes: {
      '1': 'A module-level template is a reasonable design. The problem is how each call derives its own value from it.',
      '6': 'This assignment is safe: the copy has its own top-level mapping, so `"tier"` never appears in `DEFAULT_LIMITS`.',
      '8': 'This is where the damage becomes visible, but the write is exactly what the author intends to do to a private copy. The nested dict it reaches was already shared by the line that made the copy.',
    },
    explanation:
      '`dict.copy()` (like `dict(d)`, `list(x)`, `x[:]` and `copy.copy`) makes a **shallow** copy: a new outer container whose slots hold references to the *same* inner objects. After line 5, `limits` and `DEFAULT_LIMITS` are different dicts, but `limits["daily"]` and `DEFAULT_LIMITS["daily"]` are one object.\n\nThat is why line 6 is harmless (it rebinds a key in the new outer dict) while line 8 corrupts the template (it mutates the shared inner dict).\n\nFixes, from the smallest change to the most robust:\n\n- `limits = copy.deepcopy(DEFAULT_LIMITS)` copies the whole object graph.\n- Build the value in a factory function that returns fresh literals on every call.\n- Make the template immutable (frozen dataclasses, tuples, `types.MappingProxyType` for a read-only view) so that an accidental write fails loudly.',
    productionImplications:
      'Shared nested configuration is a classic source of cross-request and cross-tenant contamination: the first request that takes a special path silently changes behaviour for everyone, and a restart "fixes" it. Tests rarely catch it because each test starts a fresh process or runs the paths in an order that hides it. Prefer immutable configuration objects over defensive copying. `deepcopy` is correct but not free: it walks the whole graph on every call, and it can fail or misbehave on objects holding locks, sockets or database connections.',
    misconceptions: [
      {
        claim: '`dict.copy()` gives an independent copy of the whole structure.',
        correction: 'It copies one level. Nested lists, dicts and objects are shared between the original and the copy.',
      },
      {
        claim: 'A name written in capitals is a constant that Python protects.',
        correction: 'Upper-case names are a convention only. The object can be mutated by anyone holding a reference to it.',
      },
    ],
    modelAnswer:
      'The bug is the copy on line five. dict.copy is a shallow copy: I get a new outer dictionary, but its daily entry still points at the same inner dictionary as the template. Setting the tier is fine because that only touches the outer copy, but setting the premium transfer limit mutates the inner dictionary that the module-level template also references, so every later caller sees ten thousand. The quick fix is copy.deepcopy. What I would rather do is make the template immutable, for example frozen dataclasses, and derive the premium variant with dataclasses.replace, so an accidental write raises instead of leaking across requests.',
    followUps: [
      {
        prompt: 'How does `copy.deepcopy` cope with an object graph that contains cycles or the same object twice?',
        difficulty: 'advanced',
        keyPoints: [
          'It keeps a memo dictionary of objects already copied, keyed by `id`',
          'A second reference to the same object maps to the same copy, so sharing inside the graph is preserved',
          'Cycles terminate because the memo is consulted before recursing',
          'Classes can customise the behaviour with `__deepcopy__` or the pickle protocol hooks',
        ],
      },
      {
        prompt: 'Why does `grid = [[0] * 3] * 3` followed by `grid[0][0] = 1` change three rows?',
        difficulty: 'advanced',
        keyPoints: [
          'List repetition copies references, not objects, so the outer list holds the same inner list three times',
          '`[0] * 3` is safe because integers are immutable',
          'Build independent rows with a comprehension: `[[0] * 3 for _ in range(3)]`',
        ],
      },
    ],
    prerequisites: ['Names are references to objects', 'Mutable versus immutable types'],
    versions: [{ tech: 'Python', range: '3.x' }],
    references: [
      { title: 'copy: shallow and deep copy operations', url: 'https://docs.python.org/3/library/copy.html', kind: 'official' },
      {
        title: 'Python FAQ: How do I create a multidimensional list?',
        url: 'https://docs.python.org/3/faq/programming.html#how-do-i-create-a-multidimensional-list',
        kind: 'official',
      },
    ],
    hints: ['Which objects exist once, and which exist once per call?', 'Compare what line 6 and line 8 write to.'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-06' },
  },
  {
    id: 'python-object-004',
    tags: ['value-object', 'decimal', 'dataclasses', 'immutability', 'money'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Designing a Money value type for a shared Python library',
    prompt:
      'Several Python services in your company pass monetary amounts around as a bare `float` or `Decimal` plus a separate currency string. Two production defects followed: a EUR amount was added to a USD amount, and the same fee differed by one cent between two services.\n\nYou are asked to design a `Money` type for the shared library. Describe your design: representation, construction, equality and hashing, arithmetic, rounding and serialisation. Say what you would deliberately leave out.',
    rubric: [
      { id: 'immutable-value', text: 'Models Money as an immutable value object (for example a frozen dataclass with slots) holding an amount and a currency together', weight: 3, level: 'must' },
      { id: 'decimal-construction', text: 'Uses Decimal and rejects float at construction, explaining that Decimal(0.1) preserves the binary approximation while Decimal("0.1") is exact', weight: 3, level: 'must' },
      { id: 'currency-safety', text: 'Makes arithmetic and ordering between different currencies an error instead of a silent result', weight: 3, level: 'must' },
      { id: 'eq-hash', text: 'Explains equality and hashing: value-based, consistent with each other, and why immutability is what makes hashing safe', weight: 2, level: 'senior' },
      { id: 'explicit-rounding', text: 'Keeps rounding explicit: a named rounding mode and the currency exponent, applied at defined boundaries and not hidden inside every operation', weight: 3, level: 'senior' },
      { id: 'operator-surface', text: 'Limits the operator surface on purpose: Money plus Money, Money times a number, no Money times Money, and returns NotImplemented for foreign types', weight: 2, level: 'senior' },
      { id: 'serialisation', text: 'Serialises the amount as a string or minor units with the currency code, never as a JSON float, and defines the database mapping', weight: 2, level: 'senior' },
      { id: 'allocation', text: 'Provides an allocation operation that splits an amount without losing or creating minor units, instead of exposing division', weight: 2, level: 'staff' },
      { id: 'adoption', text: 'Addresses adoption: versioning of the shared library, migration of existing call sites, and keeping conversion and rate lookup out of the type', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Keeps float "because the amounts are small" or rounds floats with round() to hide the error',
      'Lets operations between two currencies succeed, or converts implicitly with a rate looked up inside the type',
      'Relies on the global Decimal context for the rounding mode without saying so',
      'Makes the type mutable, or hashes on a mutable field',
    ],
    explanation:
      'The rubric describes signals of a strong answer, not a single correct design. A sound design usually has these parts.\n\n**Representation.** `@dataclass(frozen=True, slots=True)` with `amount: Decimal` and `currency: str` (or a small `Currency` type carrying the ISO 4217 code and its exponent). Frozen gives value semantics and a generated `__hash__`; slots prevents attribute typos and saves memory when millions of instances exist.\n\n**Construction.** Accept `Decimal`, `int` and `str`; reject `float` with a `TypeError`. `Decimal(0.1)` is `0.1000000000000000055511151231257827021181583404541015625`, because the float was already inexact; `Decimal("0.1")` is exactly one tenth. Validate the currency and decide whether the constructor rejects or accepts more decimals than the currency has.\n\n**Equality and hashing.** Two instances are equal when currency and numeric amount are equal. `Decimal("1.10") == Decimal("1.1")` and their hashes agree, so a frozen dataclass behaves correctly as a dict key. Comparing different currencies with `<` should raise; whether `==` across currencies returns `False` or raises is a design choice to state.\n\n**Arithmetic.** `Money + Money` and `Money - Money` require equal currencies. `Money * Decimal` and `Money * int` are allowed; `Money * Money` is meaningless and is not defined. Unsupported operand types return `NotImplemented` so Python can raise a clear `TypeError`.\n\n**Rounding.** Arithmetic does not round. A method such as `quantized(rounding=ROUND_HALF_EVEN)` rounds to the currency exponent with an explicit mode, and callers invoke it at business-defined boundaries (posting, invoicing, display). Splitting uses `allocate(ratios)`, which distributes the remainder deterministically so the parts sum to the whole.\n\n**Serialisation.** A string amount plus currency code (or integer minor units plus currency) in JSON and messages; `NUMERIC` plus a currency column in the database.\n\n**Left out on purpose.** Currency conversion, rate lookup and formatting for display. Those need rates, dates and locales, which are services and not properties of a value.',
    productionImplications:
      'A shared money type is an API that many teams depend on, so its behaviour must be boring and stable: a change of default rounding in a minor release would move cents in every service that upgrades. Version it strictly, publish golden test vectors that every consumer can run, and make the unsafe paths (float input, implicit rounding, mixed currencies) raise instead of warn. Watch the boundaries where the type is lost: JSON encoders that turn Decimal into float, ORMs configured with float columns, and analytics exports. The cent-level difference between two services in the prompt is almost always one of those boundaries or a different rounding step, not the arithmetic itself.',
    misconceptions: [
      {
        claim: 'Wrapping a float in Decimal repairs the precision.',
        correction: 'The error is already in the float. `Decimal(0.1)` reproduces the binary approximation exactly; construct from a string or an integer instead.',
      },
      {
        claim: 'A money type should round every result to two decimals to stay clean.',
        correction: 'Rounding inside each operation compounds error across steps, and two decimals is wrong for currencies with zero or three. Round once, explicitly, at a defined boundary.',
      },
    ],
    modelAnswer:
      'I would make Money a frozen dataclass with slots, holding a Decimal amount and a currency code. Frozen gives me value semantics and a generated hash, so it works as a dictionary key and nobody can change an amount behind my back.\n\nThe constructor accepts Decimal, int and str and rejects float outright, because Decimal of a float faithfully preserves the binary error, and that is one way two services end up a cent apart.\n\nAddition and subtraction require the same currency and raise otherwise, which is the first defect in the question. I allow multiplying by a number but not Money times Money, and I return NotImplemented for anything else.\n\nArithmetic never rounds. Rounding is an explicit call that takes the rounding mode and uses the currency exponent, so yen get zero decimals and dinars three, and the business decides at which step it happens. For splitting an amount I provide an allocate method that hands out the leftover minor units deterministically, so the parts always sum to the total.\n\nOn the wire it is a string amount plus the currency code, never a JSON number. And I leave conversion out of the type: converting needs a rate and a date, so that belongs in a service that returns a new Money and records the rate it used.',
    followUps: [
      {
        prompt: 'Should `Money("1.10", "EUR")` and `Money("1.1", "EUR")` be equal, and what do you do about their different `repr`?',
        difficulty: 'intermediate',
        keyPoints: [
          'Decimal compares by numeric value and hashes consistently, so they are equal and collide as dict keys, which is the desired behaviour',
          'The exponent is preserved by Decimal, so `str` differs: "1.10" versus "1.1"',
          'Normalise at a boundary with quantize to the currency exponent for output and storage',
          'Do not use `Decimal.normalize()` for display: it can produce exponent notation such as 1E+2',
        ],
        modelAnswer:
          'They are equal, and I want that. Decimal compares numerically and hashes consistently with that comparison, so the frozen dataclass does the right thing in sets and dictionaries. What differs is the stored exponent, so one prints as one point one zero and the other as one point one. I do not try to hide that inside equality. I normalise where it matters, at serialisation and persistence, by quantizing to the currency exponent, so the wire format is canonical. I avoid Decimal normalize for that purpose because it strips zeros into exponent notation, and one hundred becomes one E plus two.',
      },
      {
        prompt: 'A colleague proposes `class Money(Decimal)` to get all arithmetic for free. How do you respond?',
        difficulty: 'advanced',
        keyPoints: [
          'Inherited operators return plain Decimal, so the currency is lost after the first operation',
          'Inheritance exposes operations that are meaningless for money: Money times Money, powers, square roots',
          'Money plus a bare number would silently work, which removes the safety the type exists for',
          'Composition with a small explicit operator set is less code to trust and easier to evolve',
        ],
        modelAnswer:
          'I would push back, kindly, with a concrete example. If Money subclasses Decimal, then money plus money returns a plain Decimal, because the inherited operators construct Decimal results, so the currency disappears after one operation unless we override every method. We would also inherit operations that mean nothing for money, such as multiplying two amounts or taking a square root, and adding a bare number would silently work. The whole point of the type is that the wrong thing does not type-check or does not run. So I prefer composition: hold a Decimal, expose the five or six operations that make sense, and return NotImplemented for the rest.',
      },
      {
        prompt: 'The accrual engine needs eight decimal places for intermediate daily interest. Does that go through `Money`?',
        difficulty: 'expert',
        keyPoints: [
          'Distinguish settled amounts (currency exponent) from intermediate quantities (higher, explicitly chosen precision)',
          'Either Money carries an unrounded Decimal and only `quantized()` output is postable, or intermediates use a separate type so they cannot be posted by accident',
          'The precision and rounding of each step is part of the versioned calculation rule, not a property of the Decimal context that happens to be active',
          'Check that the context precision is large enough: the default 28 significant digits is usually ample, but it counts significant digits, not decimal places',
        ],
        modelAnswer:
          'I separate two ideas. A settled amount, something I post or pay, always has the currency exponent. An intermediate quantity, such as accrued interest for one day, has a higher precision that the calculation rule defines, eight places in this case. I would not blur them, because the dangerous bug is posting an unrounded intermediate or rounding an intermediate too early. One option is a separate type for unrounded accruals with a single conversion to Money that requires the rounding mode. The simpler option is that Money may hold more decimals but the posting API only accepts a quantized value and asserts it. Either way the scale and rounding of each step is written into the versioned rule and applied with quantize, not left to whatever Decimal context is active, and I check that the context precision covers the largest balance at that scale.',
      },
    ],
    prerequisites: ['Binary floating-point representation', 'Dataclasses', 'Operator overloading with dunder methods'],
    versions: [
      { tech: 'Python', range: '3.10+', note: '`@dataclass(slots=True)` was added in 3.10; `frozen=True` is available from 3.7.' },
    ],
    references: [
      { title: 'decimal: decimal fixed-point and floating-point arithmetic', url: 'https://docs.python.org/3/library/decimal.html', kind: 'official' },
      { title: 'dataclasses: frozen instances and slots', url: 'https://docs.python.org/3/library/dataclasses.html', kind: 'official' },
      { title: 'Martin Fowler: Money (Patterns of Enterprise Application Architecture catalog)', url: 'https://martinfowler.com/eaaCatalog/money.html', kind: 'article' },
    ],
    estimatedSeconds: 480,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'python-object-005',
    tags: ['argument-passing', 'rebinding', 'mutation', 'references'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'A function that adjusts a balance and a history list',
    prompt: 'What does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          def apply_fee(balance, history):
              balance = balance - 5
              history.append("fee")
              history = ["reset"]
              history.append("audit")


          balance = 100
          history = []
          apply_fee(balance, history)
          print(balance, history)
        `,
        expectedOutput: "100 ['fee']\n",
      },
    ],
    options: [
      {
        id: 'a',
        text: "`95 ['fee']`",
        rationale:
          '`balance = balance - 5` creates a new `int` and binds the *local* name to it. The caller\'s `balance` still refers to `100`.',
      },
      {
        id: 'b',
        text: "`100 ['fee']`",
        rationale:
          'Correct. Rebinding a parameter never affects the caller, while mutating the object the parameter refers to does. Only the `append("fee")` reaches the caller\'s list; after `history = ["reset"]` the local name points at a different list.',
      },
      {
        id: 'c',
        text: "`100 ['reset', 'audit']`",
        rationale:
          'This treats assignment to a parameter as writing through to the caller\'s variable, as with a C++ reference parameter. Python assignment only rebinds the local name.',
      },
      {
        id: 'd',
        text: "`100 []`",
        rationale:
          'This assumes the list is copied on the way in, so that the function works on a private copy. Python passes a reference to the same list object, and `append` mutates it.',
      },
      {
        id: 'e',
        text: "`100 ['fee', 'audit']`",
        rationale:
          'The second `append` is made to the new list bound by `history = ["reset"]`, not to the caller\'s list.',
      },
    ],
    answer: 'b',
    explanation:
      'Python passes arguments by **assignment** (sometimes called call by sharing): each parameter is a new local name bound to the same object the caller passed. Two different operations then behave differently.\n\n- **Rebinding** a parameter (`balance = ...`, `history = [...]`) makes the local name refer to another object. The caller\'s name is untouched. For the `int` this is the only option anyway, because integers are immutable: `balance - 5` produces a new object.\n- **Mutating** the object (`history.append(...)`) changes the one list that both names refer to, so the caller sees it.\n\nAfter line 4 the function has lost its reference to the caller\'s list, so `"audit"` goes into a list that is discarded when the function returns.\n\nTo give a result back, return it: `return balance - 5`. Python has no output parameters.',
    productionImplications:
      'Mixing the two operations in one function is a frequent source of review defects: a helper that sometimes mutates its argument and sometimes reassigns it behaves differently depending on which branch ran. Shared code is easier to reason about when functions either return new values or document that they mutate an argument in place (as `list.sort` does, returning `None`). Mutating arguments is also how request-scoped data leaks into caches or module-level state, so treat arguments as read-only unless the function name says otherwise.',
    misconceptions: [
      {
        claim: 'Python passes mutable objects by reference and immutable objects by value.',
        correction:
          'Every argument is passed the same way: the parameter is bound to the caller\'s object. Immutable objects simply offer no way to mutate them, so only rebinding is possible.',
      },
      {
        claim: 'Assigning to a parameter inside a function changes the caller\'s variable.',
        correction: 'Assignment rebinds the local name only. To affect the caller, mutate a shared object or return a value.',
      },
    ],
    modelAnswer:
      'It prints one hundred and a list containing only fee. Parameters are local names bound to the caller\'s objects. Subtracting five creates a new integer and rebinds the local balance, so the caller still has one hundred. Appending fee mutates the list both names share, so the caller sees it. Then the function rebinds history to a new list, and the audit append goes into that new list, which is thrown away. In my own code I return new values instead of mixing mutation and rebinding.',
    followUps: [
      {
        prompt: 'What would change if the function used `history += ["audit"]` instead of rebinding to a new list first?',
        difficulty: 'intermediate',
        keyPoints: [
          'For a list, `+=` calls `__iadd__`, which extends the list in place and then rebinds the name to the same object',
          'The caller would therefore see the appended item',
          'For an immutable type such as `tuple` or `str`, `+=` creates a new object and the caller is unaffected',
        ],
      },
      {
        prompt: 'How would you make it impossible for a helper to mutate a configuration mapping it receives?',
        difficulty: 'advanced',
        keyPoints: [
          'Pass a `types.MappingProxyType`, a read-only view whose writes raise `TypeError`',
          'Use frozen dataclasses or tuples for structured configuration',
          'A type checker can enforce intent with `Mapping` or `Sequence` parameter types, which have no mutating methods',
          'A read-only view of a dict does not freeze nested mutable values',
        ],
      },
    ],
    prerequisites: ['Names and objects', 'Mutable versus immutable types'],
    versions: [{ tech: 'Python', range: '3.x' }],
    references: [
      {
        title: 'Python FAQ: How do I write a function with output parameters (call by reference)?',
        url: 'https://docs.python.org/3/faq/programming.html#how-do-i-write-a-function-with-output-parameters-call-by-reference',
        kind: 'official',
      },
      {
        title: 'The Python Language Reference: Naming and binding',
        url: 'https://docs.python.org/3/reference/executionmodel.html#naming-and-binding',
        kind: 'spec',
      },
    ],
    hints: ['Which lines rebind a name, and which lines change an object?'],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'python-object-006',
    tags: ['type-hints', 'protocols', 'typed-dict', 'runtime-validation'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What type hints do at runtime',
    prompt: 'Assume CPython 3.11 to 3.14 with no runtime type-checking library installed unless a statement names one. Select **all** statements that are correct.',
    options: [
      {
        id: 'not-enforced',
        text: 'Calling `def charge(amount: Decimal)` with a `float` runs without any error from the interpreter.',
        rationale:
          'Correct. CPython stores annotations but does not check them when the function is called. Only a static type checker or a library that inspects annotations can reject the call.',
      },
      {
        id: 'list-append',
        text: 'After `ids: list[int] = []`, the call `ids.append("x")` raises `TypeError`, because the variable annotation constrains the list.',
        rationale:
          'Incorrect. A variable annotation has no runtime effect on the object. The list accepts any object; a type checker would report the line, the interpreter does not.',
      },
      {
        id: 'protocol',
        text: 'A class satisfies a `typing.Protocol` for a type checker by having its members, without inheriting; runtime `isinstance` needs `@runtime_checkable` and only checks that the members exist.',
        rationale:
          'Correct. PEP 544 protocols are structural. `@runtime_checkable` enables `isinstance`, but the check looks only for the presence of the attributes, not their signatures or types.',
      },
      {
        id: 'optional',
        text: 'Annotating a parameter as `Optional[int]` lets callers leave the argument out, because `Optional` implies a default of `None`.',
        rationale:
          'Incorrect. `Optional[int]` means `int | None`: the value may be `None`. Whether the argument may be omitted depends only on whether the parameter has a default.',
      },
      {
        id: 'frameworks',
        text: 'FastAPI and Pydantic read annotations at runtime to validate data, so changing an annotation there changes behaviour.',
        rationale:
          'Correct. These libraries introspect annotations and build validators from them. That is a library feature, not something the interpreter does for ordinary functions.',
      },
      {
        id: 'typeddict',
        text: 'A `TypedDict` produces instances of a generated class that support attribute access such as `order.amount` and reject unknown keys.',
        rationale:
          'Incorrect. At runtime a `TypedDict` value is a plain `dict`. Keys are accessed with `order["amount"]`, and unknown keys are accepted; only the type checker knows the declared shape.',
      },
    ],
    answer: ['not-enforced', 'protocol', 'frameworks'],
    explanation:
      'Annotations are **metadata**. The interpreter evaluates and stores them (in `__annotations__`, or lazily from Python 3.14) but never uses them to accept or reject values. Three groups of tools give them meaning:\n\n- **Static type checkers** (mypy, Pyright) read them before the program runs. They would flag the `float` call, the `append("x")` and the attribute access on a `TypedDict`.\n- **Runtime libraries** that introspect them on purpose: Pydantic, FastAPI, dataclasses (for field definitions, not for validation), attrs, SQLAlchemy 2.0 `Mapped[...]` columns.\n- **`isinstance` with protocols**, only when the protocol is decorated with `@runtime_checkable`; it checks that the members exist and nothing more.\n\nTwo common misreadings: `Optional[X]` describes the *value* (`X | None`), not whether the argument is required; and `TypedDict` describes the shape of an ordinary `dict`, it is not a record class.\n\n**Version note.** Python 3.14 implements PEP 649 and PEP 749: annotations are no longer evaluated when the function or class is defined but when they are first requested, so forward references no longer need quotes. `from __future__ import annotations` keeps its older behaviour of storing annotations as strings.',
    productionImplications:
      'Type hints catch a large class of defects before deployment only if a type checker runs in CI with a strict enough configuration; without that they are documentation that can drift. At service boundaries, where data comes from JSON, queues or databases, the annotation is not a check: validate with Pydantic or an equivalent, because a `float` amount or a missing key will flow through annotated code unchallenged. When upgrading to 3.14, code that reads `__annotations__` directly or evaluates string annotations should move to `annotationlib` or `typing.get_type_hints`.',
    misconceptions: [
      {
        claim: 'Type hints make Python check argument types at runtime.',
        correction: 'CPython ignores them when calling functions. Only type checkers and libraries that introspect annotations act on them.',
      },
      {
        claim: '`Optional[int]` means the parameter is optional.',
        correction: 'It means the value may be `None`. A parameter is optional only when it has a default.',
      },
    ],
    modelAnswer:
      'Three are correct: the interpreter does not enforce annotations, protocols are structural with a limited runtime check, and frameworks such as FastAPI and Pydantic deliberately read annotations to validate data. Annotations are metadata. A variable annotation does nothing to the list, Optional means the value can be None rather than that the argument can be omitted, and a TypedDict is a plain dictionary at runtime. So I run a type checker in CI to get the benefit, and at boundaries I validate explicitly instead of trusting the annotation.',
    followUps: [
      {
        prompt: 'Why might `isinstance(obj, SupportsClose)` return `True` for an object that would still fail when used?',
        difficulty: 'intermediate',
        keyPoints: [
          'A runtime-checkable protocol checks only that the attribute names exist',
          'It does not check signatures, return types or that the attribute is callable with the expected arguments',
          'Use it as a coarse dispatch check, not as validation',
        ],
      },
      {
        prompt: 'What changes for annotations in Python 3.14, and what can break when you upgrade?',
        difficulty: 'advanced',
        keyPoints: [
          'PEP 649 and PEP 749: annotations are evaluated lazily, when first accessed, instead of at definition time',
          'Forward references work without string quotes',
          'Code that reads `__annotations__` and expects strings, or relies on side effects at definition time, may behave differently',
          'The `annotationlib` module offers formats such as values, forward references and strings for tools that introspect annotations',
        ],
      },
    ],
    prerequisites: ['Function annotations', 'Static versus dynamic typing'],
    versions: [
      { tech: 'Python', range: '3.8+', note: '`typing.Protocol` and `TypedDict` are in the standard library from 3.8.' },
      { tech: 'Python', range: '3.14+', note: 'Annotations are evaluated lazily (PEP 649, PEP 749) unless `from __future__ import annotations` is used.' },
    ],
    references: [
      { title: 'typing: support for type hints', url: 'https://docs.python.org/3/library/typing.html', kind: 'official' },
      { title: 'PEP 544: Protocols: Structural subtyping (static duck typing)', url: 'https://peps.python.org/pep-0544/', kind: 'spec' },
      { title: 'PEP 649: Deferred Evaluation Of Annotations Using Descriptors', url: 'https://peps.python.org/pep-0649/', kind: 'spec' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: 'fffc1579b8a8a9f1', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Python 3 typing documentation (Optional, Protocol, runtime_checkable, annotations not enforced).' },
  },
  {
    id: 'python-object-007',
    tags: ['augmented-assignment', 'tuples', 'mutability', 'iadd'],
    difficulty: 'advanced',
    format: 'predict-output',
    interaction: 'single',
    title: 'Augmented assignment on a list stored inside a tuple',
    prompt: 'What does this program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          limits = (["card"], 500)

          try:
              limits[0] += ["transfer"]
          except TypeError as exc:
              print(type(exc).__name__)

          print(limits)

          channels = limits[0]
          channels += ["atm"]
          print(limits)
        `,
        expectedOutput: "TypeError\n(['card', 'transfer'], 500)\n(['card', 'transfer', 'atm'], 500)\n",
      },
    ],
    options: [
      {
        id: 'a',
        text: "`TypeError`, `(['card'], 500)`, `(['card', 'atm'], 500)`",
        rationale:
          'This assumes a statement that raises has no effect. The list was extended in place before the failing step, so `"transfer"` stays.',
      },
      {
        id: 'b',
        text: "`(['card', 'transfer'], 500)`, `(['card', 'transfer', 'atm'], 500)`",
        rationale:
          'This assumes that, because the list is mutable, `+=` on it never touches the tuple. The statement still ends with an item assignment to `limits[0]`, which the tuple rejects.',
      },
      {
        id: 'c',
        text: "`TypeError`, `(['card', 'transfer'], 500)`, `(['card', 'transfer', 'atm'], 500)`",
        rationale:
          'Correct. `list.__iadd__` extends the list in place and returns it; then the store back into the tuple raises `TypeError`. For `channels`, `+=` extends the same list and rebinds a plain name, which succeeds.',
      },
      {
        id: 'd',
        text: "`TypeError`, `(['card', 'transfer'], 500)`, `(['card', 'transfer'], 500)`",
        rationale:
          'This treats `channels += [...]` like `channels = channels + [...]`, which would build a new list. For a list, `+=` mutates the object in place, and that object is the one inside the tuple.',
      },
      {
        id: 'e',
        text: "`TypeError`, `(['card'], 500)`, `(['card'], 500)`",
        rationale:
          'Neither step leaves the list unchanged: the first extends it before failing, and the second extends it without failing.',
      },
    ],
    answer: 'c',
    explanation:
      '`x[i] += y` is not one operation. It compiles to roughly:\n\n```python\ntmp = x[i]              # read the list out of the tuple\ntmp = tmp.__iadd__(y)   # list.__iadd__ extends in place and returns the same list\nx[i] = tmp              # store back: tuple does not support item assignment\n```\n\nThe second step has already mutated the list when the third step raises `TypeError`. So the program prints the exception type, and the tuple shows the extended list.\n\nFor `channels += ["atm"]` the same two first steps run, and the store is to a plain local name, which always works. Because `__iadd__` returned the very same list, the tuple sees the change too.\n\nFor immutable types (`int`, `str`, `tuple`) there is no `__iadd__`, so `+=` falls back to `__add__`, builds a new object and rebinds the name. That is why `+=` means "mutate" for lists and "replace" for strings.',
    productionImplications:
      'Tuples are often used as "immutable" records, but a tuple is only as immutable as its contents: a tuple holding a list is unhashable, and anyone holding a reference to the list can change it. The partial-update behaviour matters in error handling: code that catches an exception and assumes nothing happened can retry and apply the change twice. For records that must not change, use frozen dataclasses whose fields are themselves immutable (tuples, `frozenset`), and avoid in-place operators on shared data.',
    misconceptions: [
      {
        claim: 'A statement that raises an exception has no effect.',
        correction:
          'A statement can consist of several steps. Steps that completed before the failing one, such as an in-place extend, are not undone.',
      },
      {
        claim: '`a += b` is always the same as `a = a + b`.',
        correction: 'If the type defines `__iadd__`, as `list` does, `+=` mutates the object in place; other names bound to it see the change.',
      },
    ],
    modelAnswer:
      'It prints TypeError, then the tuple with card and transfer, then with card, transfer and atm. Augmented assignment on an item is three steps: read the item, call iadd, and store the result back. For a list, iadd extends the list in place, so the transfer is already appended when the store into the tuple fails. The channels name gets the same list, and plus-equals extends it and rebinds a local name, which works, so the tuple shows atm too. The lesson I take is that a tuple is only shallowly immutable, and that an exception does not mean nothing happened.',
    followUps: [
      {
        prompt: 'How could you confirm the three-step behaviour without reading CPython source?',
        difficulty: 'advanced',
        keyPoints: [
          'Disassemble with `dis.dis` and look for the subscript load, the in-place binary operation and the subscript store',
          'Use a list subclass whose `__iadd__` prints, and a container whose `__setitem__` prints',
          'Observe that the mutation is printed before the failing store',
        ],
      },
      {
        prompt: 'A frozen dataclass has a field `tags: list[str]`. Is it hashable, and is it safe as a cache key?',
        difficulty: 'advanced',
        keyPoints: [
          'The generated `__hash__` hashes a tuple of the fields, so hashing fails at runtime with `TypeError` because a list is unhashable',
          '`frozen=True` blocks reassigning the field but not mutating the list',
          'Use `tuple[str, ...]` or `frozenset[str]` for the field so the value is immutable throughout',
        ],
      },
    ],
    prerequisites: ['Mutable versus immutable types', 'Augmented assignment'],
    versions: [{ tech: 'Python', range: '3.x' }],
    references: [
      {
        title: 'Python FAQ: Why does a_tuple[i] += [\'item\'] raise an exception when the addition works?',
        url: 'https://docs.python.org/3/faq/programming.html#why-does-a-tuple-i-item-raise-an-exception-when-the-addition-works',
        kind: 'official',
      },
      {
        title: 'The Python Language Reference: Augmented assignment statements',
        url: 'https://docs.python.org/3/reference/simple_stmts.html#augmented-assignment-statements',
        kind: 'spec',
      },
    ],
    hints: ['Write `limits[0] += ["transfer"]` out as separate read, operate and store steps.', 'Which of those steps does a tuple reject?'],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'python-object-008',
    tags: ['attribute-lookup', 'descriptors', 'getattr', 'mro'],
    difficulty: 'advanced',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'How CPython resolves an attribute read on an instance',
    prompt:
      'An ordinary class (default metaclass, `__getattribute__` not overridden) defines `__getattr__`. Order the steps CPython follows to evaluate `obj.balance`, from first to last. Each later step happens only when the earlier ones did not produce a value.',
    items: [
      { id: 'entry', text: 'Python calls `type(obj).__getattribute__(obj, "balance")`, which here is `object.__getattribute__`.' },
      { id: 'data-descriptor', text: 'The MRO of `type(obj)` is searched for `balance`; if the class attribute found is a data descriptor (defines `__set__` or `__delete__`, such as a `property`), its `__get__` result is returned.' },
      { id: 'instance-dict', text: 'If `obj.__dict__` contains the key `balance`, that value is returned.' },
      { id: 'non-data', text: 'If the class attribute found earlier is a non-data descriptor, such as a plain function, its `__get__` result (a bound method) is returned; any other class attribute is returned as is.' },
      { id: 'raise', text: '`object.__getattribute__` raises `AttributeError`.' },
      { id: 'fallback', text: 'Python calls `type(obj).__getattr__(obj, "balance")`.' },
    ],
    order: ['entry', 'data-descriptor', 'instance-dict', 'non-data', 'raise', 'fallback'],
    explanation:
      'All attribute reads start at `type(obj).__getattribute__`. The default implementation, `object.__getattribute__`, applies a fixed precedence:\n\n1. Look the name up on the type (walking the MRO). If the result is a **data descriptor**, it wins, even over a value in the instance dictionary. `property`, `__slots__` members and SQLAlchemy\'s instrumented attributes are data descriptors.\n2. Otherwise the **instance `__dict__`** is consulted.\n3. Otherwise a **non-data descriptor** from the type is used (functions become bound methods this way), or a plain class attribute is returned.\n4. If nothing matched, `AttributeError` is raised.\n\n`__getattr__` is not part of that search. It is a fallback that Python calls only when `__getattribute__` raises `AttributeError`, which is why it is cheap to define: normal attributes never reach it.\n\nThe precedence explains everyday behaviour. A `property` cannot be shadowed by assigning to the instance (the setter, or an `AttributeError`, intervenes). `functools.cached_property` is a non-data descriptor: on the first read it stores the value in the instance `__dict__`, and later reads find it there in step 2 without calling the descriptor again.',
    productionImplications:
      'Understanding the order matters when debugging frameworks built on descriptors, such as ORMs, where an attribute read may trigger a lazy database load. A `__getattr__` that raises something other than `AttributeError`, or that accesses a missing attribute on `self`, can hide real errors or recurse until `RecursionError`. And because `__getattr__` also runs when a property raises `AttributeError` internally, a bug inside a property can surface as a confusing "attribute not found" message from the fallback instead of the real traceback.',
    misconceptions: [
      {
        claim: 'Instance attributes always take precedence over class attributes.',
        correction: 'Data descriptors on the class, such as properties, take precedence over the instance dictionary. Only non-data descriptors and plain class attributes are shadowed by it.',
      },
      {
        claim: '`__getattr__` is called for every attribute access.',
        correction: 'That is `__getattribute__`. `__getattr__` is called only after normal lookup fails with `AttributeError`.',
      },
    ],
    modelAnswer:
      'Every read goes through type of obj dunder getattribute, which by default is object getattribute. It first looks the name up on the class through the MRO, and if it finds a data descriptor such as a property, that wins. Otherwise it checks the instance dictionary. Otherwise it uses a non-data descriptor from the class, which is how functions become bound methods, or returns a plain class attribute. If all of that fails it raises AttributeError, and only then does Python call dunder getattr as a fallback. This is why a property cannot be shadowed by an instance value, while cached_property can store its result in the instance dictionary and be bypassed on later reads.',
    followUps: [
      {
        prompt: 'A property getter accidentally reads `self.ammount`, a misspelt attribute, and the class defines `__getattr__` that returns `None` for unknown names. What does the caller observe?',
        difficulty: 'advanced',
        keyPoints: [
          'Normal lookup of `self.ammount` inside the getter fails, so Python calls `__getattr__(self, "ammount")`',
          'The catch-all fallback returns `None`, so the getter computes with `None` or returns it, and no traceback points at the typo',
          'Without a catch-all, the `AttributeError` from inside the getter would make Python call `__getattr__` for the property name itself, which also hides where the error came from',
          'Catch-all `__getattr__` implementations should be narrow and raise `AttributeError` for unexpected names',
        ],
      },
      {
        prompt: 'Why does `functools.cached_property` not work on a class that defines `__slots__` without `__dict__`?',
        difficulty: 'expert',
        keyPoints: [
          'cached_property stores the computed value in the instance `__dict__` under the same name',
          'An instance of a slotted class without `__dict__` has nowhere to store it, so the first access raises `TypeError`',
          'Alternatives: add `__dict__` to the slots, use a plain property with an explicit slot for the cache, or compute eagerly in `__init__`',
        ],
      },
    ],
    prerequisites: ['Classes and instances', 'Method resolution order', 'The descriptor protocol'],
    versions: [{ tech: 'Python', range: '3.x' }],
    references: [
      { title: 'Descriptor HowTo Guide: invocation from an instance', url: 'https://docs.python.org/3/howto/descriptor.html', kind: 'official' },
      {
        title: 'Data model: customizing attribute access (__getattr__, __getattribute__)',
        url: 'https://docs.python.org/3/reference/datamodel.html#customizing-attribute-access',
        kind: 'spec',
      },
    ],
    hints: ['A `property` defined on the class cannot be hidden by an entry in the instance dictionary. What does that tell you about the first two lookups?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'python-object-009',
    tags: ['truthiness', 'str', 'bytes', 'none', 'built-in-types'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'Truth values, string methods and indexing bytes',
    prompt:
      'What does this program print on Python 3.11?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          def describe(value):
              return "set" if value else "unset"


          print(describe(0), describe("0"), describe([0]), describe({}), describe(None))

          name = "ledger"
          name.upper()
          print(name)
          print(b"ab"[0], "ab"[0])
        `,
        expectedOutput: 'unset set set unset unset\nledger\n97 a\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: 'Line 1 `unset unset set unset unset`, line 2 `ledger`, line 3 `97 a`',
        rationale:
          'This treats the string `"0"` as false because of the digit. Truth testing looks at emptiness, not at what the text means: any non-empty string is true.',
      },
      {
        id: 'b',
        text: 'Line 1 `unset set set unset unset`, line 2 `ledger`, line 3 `97 a`',
        rationale:
          'Correct. Zero, empty containers and `None` are false; a non-empty string and a non-empty list are true whatever they contain. `str.upper()` returns a new string, so `name` is unchanged. Indexing `bytes` gives an `int`, indexing `str` gives a one-character `str`.',
      },
      {
        id: 'c',
        text: 'Line 1 `unset set set unset unset`, line 2 `LEDGER`, line 3 `97 a`',
        rationale:
          'This assumes `upper()` changes the string in place. Strings are immutable, so every string method returns a new object and the call on its own line discards it.',
      },
      {
        id: 'd',
        text: 'Line 1 `unset set unset unset unset`, line 2 `ledger`, line 3 `97 a`',
        rationale:
          'This treats `[0]` as false because it contains a falsy element. A list is true when it has at least one element, whatever the elements are.',
      },
      {
        id: 'e',
        text: 'Line 1 `unset set set unset unset`, line 2 `ledger`, line 3 `a a`',
        rationale:
          'Indexing a `bytes` object yields an integer (the byte value 97), not a one-byte `bytes` or a character. Slicing (`b"ab"[0:1]`) would give `b\'a\'`.',
      },
    ],
    answer: 'b',
    explanation:
      'Python decides truth by a few fixed rules. Numbers equal to zero, `None`, and empty sequences, mappings and sets are false; every other object is true unless its class defines `__bool__` or `__len__` differently. So `0`, `{}` and `None` are `unset`, while `"0"` (a non-empty string) and `[0]` (a non-empty list) are `set`.\n\n`str` and `bytes` are immutable. `name.upper()` builds and returns a new string; since the result is not bound to a name it is lost, and `name` still refers to `"ledger"`.\n\n`bytes` is a sequence of integers in the range 0 to 255, so `b"ab"[0]` is `97`. A `str` is a sequence of characters, so `"ab"[0]` is the one-character string `\'a\'`. The two types are not interchangeable: `"ab" == b"ab"` is `False`, and network and file APIs return `bytes` that must be decoded explicitly.',
    productionImplications:
      'Truthiness bugs hide in validation code: `if not amount` rejects a legitimate zero, and `if value` accepts the string `"false"` read from an environment variable or a form. Prefer explicit tests (`is None`, `== 0`, `len(x) == 0`) when the distinction matters. Calling a string method and ignoring the result is a common silent bug, caught by linters; forgetting to decode `bytes` from a socket or hash function surfaces as a `TypeError` far from its cause.',
    misconceptions: [
      {
        claim: 'A non-empty string like "0" or "False" is false because of what it says.',
        correction:
          'Truth testing checks emptiness, not content. Parse the text (`int(s)`, `s.lower() == \'true\'`) if you need its meaning.',
      },
      {
        claim: 'String methods such as upper() or replace() change the string they are called on.',
        correction:
          'Strings are immutable. Methods return new strings, so the result must be assigned or used.',
      },
    ],
    modelAnswer:
      'Zero, None and empty containers are false, and everything else is true, so the string zero and a list holding a zero are both true. Strings are immutable, so upper returns a new string and name stays ledger. Indexing bytes gives an integer, so the first byte of ab is ninety-seven, while indexing the string gives the letter a. I prefer explicit checks like is None when zero or empty is a valid value.',
    followUps: [
      {
        prompt: 'Why is `if not items:` usually preferred to `if len(items) == 0:` for a list, and when is it wrong?',
        difficulty: 'intermediate',
        keyPoints: [
          'Empty containers are false, so it is idiomatic and works for any sized container',
          'It is wrong when `None` and an empty list mean different things, or when the value is a number where 0 is valid',
          'Use `is None` for the absent case and compare explicitly for the others',
        ],
      },
    ],
    prerequisites: ['Names and objects'],
    versions: [{ tech: 'Python', range: '3.x' }],
    references: [
      { title: 'The Python Standard Library: Truth Value Testing', url: 'https://docs.python.org/3/library/stdtypes.html#truth-value-testing', kind: 'official' },
      { title: 'The Python Standard Library: Text and binary sequence types', url: 'https://docs.python.org/3/library/stdtypes.html#text-sequence-type-str', kind: 'official' },
    ],
    hints: ['Which of the five values would an empty `if` treat as empty or zero?'],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', fingerprint: 'a22a02941ca6feac', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed', 'output'], limitations: 'Code run on Python 3.11.2 and the keyed output matches; key, distractors and claims checked against the cited docs.python.org pages. Production-implications text is editorial and was not checked against sources. Not run on 3.12 or later.' },
  },
  {
    id: 'python-object-010',
    tags: ['dict', 'set', 'dict-views', 'set-operations', 'built-in-types'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Dictionary lookups, live views and set algebra',
    prompt:
      'What does this program print on Python 3.11?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          stock = {"eur": 3, "usd": 0}
          print(stock.get("gbp"), stock.get("gbp", 0), stock.setdefault("jpy", 7), len(stock))
          keys = stock.keys()
          stock["chf"] = 1
          print(list(keys))
          a = {1, 2, 3}
          b = {3, 4}
          print(sorted(a | b), sorted(a & b), sorted(a - b))
        `,
        expectedOutput: 'None 0 7 3\n[\'eur\', \'usd\', \'jpy\', \'chf\']\n[1, 2, 3, 4] [3] [1, 2]\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: 'Line 1 `None 0 7 3`; line 2 `[\'eur\', \'usd\', \'jpy\']`; line 3 `[1, 2, 3, 4] [3] [1, 2]`',
        rationale:
          'This treats `keys()` as a snapshot. A dictionary view is live: it reflects entries added after it was created, so `\'chf\'` appears.',
      },
      {
        id: 'b',
        text: 'Line 1 `None 0 7 3`; line 2 `[\'eur\', \'usd\', \'jpy\', \'chf\']`; line 3 `[1, 2, 3, 4] [3] [1, 2]`',
        rationale:
          'Correct. `get` returns the default (`None` if omitted) without inserting; `setdefault` inserts and returns the value; the view is live and keeps insertion order; `|` is union, `&` intersection and `-` difference.',
      },
      {
        id: 'c',
        text: 'Line 1 `None 0 7 2`; line 2 `[\'eur\', \'usd\', \'jpy\', \'chf\']`; line 3 `[1, 2, 3, 4] [3] [1, 2]`',
        rationale:
          'This assumes `setdefault` only returns the default. It also stores it, and the arguments are evaluated left to right, so `len(stock)` already sees three entries.',
      },
      {
        id: 'd',
        text: 'Line 1 `0 0 7 3`; line 2 `[\'chf\', \'eur\', \'jpy\', \'usd\']`; line 3 `[1, 2, 3, 4] [3] [1, 2]`',
        rationale:
          '`get` without a default returns `None`, not `0`, and dictionaries keep insertion order (guaranteed since Python 3.7), they do not sort their keys.',
      },
    ],
    answer: 'b',
    explanation:
      '**`get` and `setdefault`.** `d.get(k)` returns `d[k]` or `None`, and `d.get(k, default)` returns the default; neither changes the dictionary. `d.setdefault(k, v)` returns `d[k]` if present, otherwise inserts `v` and returns it. Python evaluates the arguments of `print` left to right, so by the time `len(stock)` runs the dictionary has three entries.\n\n**Views are live.** `keys()`, `values()` and `items()` return view objects over the dictionary, not copies. A key added later shows up when the view is read. Iteration follows insertion order, a language guarantee since Python 3.7.\n\n**Set algebra.** `a | b` is the union, `a & b` the intersection, `a - b` the elements of `a` not in `b`. Sets have no order, which is why the program sorts before printing.',
    productionImplications:
      '`get` with a default and `setdefault` (or `collections.defaultdict`) replace most check-then-insert code. Remember that views are live when you keep one: adding or deleting entries while iterating over its view may raise `RuntimeError`. Sets turn many quadratic list scans into linear work (membership is expected constant time), and set algebra expresses reconciliation (`expected - actual`) directly; never rely on set iteration order in output or tests.',
    misconceptions: [
      {
        claim: 'dict.keys() returns a list copy of the keys at that moment.',
        correction:
          'It returns a live view. Wrap it in `list(...)` when a snapshot is needed.',
      },
      {
        claim: 'setdefault only reads, like get with a default.',
        correction:
          'It inserts the default when the key is missing, so it mutates the dictionary.',
      },
    ],
    modelAnswer:
      'get returns the default or None and never inserts, while setdefault inserts the value when the key is missing and returns it, so the dictionary has three entries by the time length is evaluated. keys returns a live view in insertion order, so the key added afterwards appears. For sets, bar is union, ampersand is intersection and minus is difference, giving one to four, three, and one and two.',
    followUps: [
      {
        prompt: 'When would you choose `collections.defaultdict` over `setdefault`?',
        difficulty: 'intermediate',
        keyPoints: [
          'Grouping or counting where every missing key starts from the same factory, such as `defaultdict(list)`',
          '`defaultdict` creates the value on a missing-key lookup, so plain reads can insert entries; use `get` when you must not insert',
          '`setdefault` builds its default argument on every call, even when the key exists',
        ],
      },
    ],
    prerequisites: ['Names and objects'],
    versions: [{ tech: 'Python', range: '3.x' }],
    references: [
      { title: 'The Python Standard Library: Mapping types, dict', url: 'https://docs.python.org/3/library/stdtypes.html#typesmapping', kind: 'official' },
      { title: 'The Python Standard Library: Dictionary view objects', url: 'https://docs.python.org/3/library/stdtypes.html#dict-views', kind: 'official' },
      { title: 'The Python Standard Library: Set types', url: 'https://docs.python.org/3/library/stdtypes.html#set-types-set-frozenset', kind: 'official' },
    ],
    hints: ['Is `keys()` a copy or something that follows the dictionary?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', fingerprint: '7652d3ea69067246', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed', 'output'], limitations: 'Code run on Python 3.11.2 and the keyed output matches; key, distractors and claims checked against the cited docs.python.org pages. Production-implications text is editorial and was not checked against sources. Not run on 3.12 or later.' },
  },
  {
    id: 'python-object-011',
    tags: ['classes', 'class-attributes', 'inheritance', 'super', 'init'],
    difficulty: 'foundational',
    format: 'predict-output',
    interaction: 'single',
    title: 'Class attributes, instance attributes and super()',
    prompt:
      'What does this program print on Python 3.11?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          class Account:
              currency = "EUR"
              audit = []

              def __init__(self, owner):
                  self.owner = owner
                  self.balance = 0

              def deposit(self, amount):
                  self.balance += amount
                  self.audit.append((self.owner, amount))


          class Savings(Account):
              currency = "USD"

              def __init__(self, owner, rate):
                  super().__init__(owner)
                  self.rate = rate


          a = Account("ana")
          s = Savings("bo", 0.02)
          a.deposit(10)
          s.deposit(5)
          a.currency = "GBP"
          print(Account.currency, a.currency, s.currency)
          print(a.audit is s.audit, len(Account.audit))
          print(a.balance, s.balance, s.rate)
        `,
        expectedOutput: 'EUR GBP USD\nTrue 2\n10 5 0.02\n',
      },
    ],
    options: [
      {
        id: 'a',
        text: '`GBP GBP USD`, `False 1`, `10 5 0.02`',
        rationale:
          'Assigning `a.currency = "GBP"` creates an attribute on the instance `a`; it does not change the class attribute. And `audit` is defined once on the class, so both instances share one list.',
      },
      {
        id: 'b',
        text: '`EUR GBP USD`, `True 2`, `10 5 0.02`',
        rationale:
          'Correct. The assignment shadows `currency` on `a` only. `Savings` overrides `currency` at class level. `audit` is a single list on `Account`, found through each instance, so both deposits land in it. `super().__init__` sets `owner` and `balance` per instance.',
      },
      {
        id: 'c',
        text: '`EUR GBP EUR`, `True 2`, `10 5 0.02`',
        rationale:
          'A subclass attribute defined in the class body takes precedence over the parent\'s for instances of the subclass, so `s.currency` is `USD`.',
      },
      {
        id: 'd',
        text: '`EUR GBP USD`, `False 1`, `10 5 0.02`',
        rationale:
          'This gives each instance its own `audit` list. A list created in the class body exists once; only attributes assigned through `self` in `__init__` are per instance.',
      },
      {
        id: 'e',
        text: '`EUR GBP USD`, `True 2`, `10 0 0.02`',
        rationale:
          'This assumes `Savings.__init__` replaces the parent initializer without calling it. It does call `super().__init__(owner)`, so `s.balance` starts at 0 and `deposit` raises it to 5.',
      },
    ],
    answer: 'b',
    explanation:
      'A name read on an instance is looked up on the instance first, then on its class, then on the parent classes. **Class attributes** (assigned in the class body) are shared by every instance; **instance attributes** (assigned through `self`) belong to one object.\n\n- `a.currency = "GBP"` assigns an instance attribute on `a`. `Account.currency` is still `EUR`, and `s.currency` finds `USD` on `Savings`.\n- `audit = []` runs once, when the class body executes. `self.audit.append(...)` mutates that one list, so `a.audit is s.audit` and the list holds both deposits. (Writing `self.audit = ...` would instead create an instance attribute.)\n- `Savings.__init__` must call `super().__init__(owner)` to run the parent initializer; otherwise `owner` and `balance` would never be set.',
    productionImplications:
      'A mutable class attribute used as per-object state is the class-level twin of the mutable default argument: state leaks between instances, requests or tenants and only shows up under real traffic. Initialize per-instance containers in `__init__`, keep class attributes for constants, and always call `super().__init__()` in cooperative hierarchies. Frameworks such as Django models and SQLAlchemy declarative classes assign class attributes that are descriptors, which is a different mechanism from plain shared data.',
    misconceptions: [
      {
        claim: 'Assigning obj.attr = value always updates the class attribute if the class has one.',
        correction:
          'Assignment through an instance creates or updates an instance attribute and shadows the class attribute for that object.',
      },
      {
        claim: 'A list defined in the class body is a separate list for each instance.',
        correction:
          'It is created once and shared. Per-instance state belongs in `__init__`.',
      },
    ],
    modelAnswer:
      'Reads go to the instance, then the class, then the parents. Setting currency on the instance shadows the class value only for that object, so the class still says EUR and the savings account, which overrides it, says USD. The audit list lives on the base class, so both instances append to the same list and it has two entries. The subclass calls super init, so balance is initialized per instance.',
    followUps: [
      {
        prompt: 'How do you keep a class-level default but give each instance its own list?',
        difficulty: 'intermediate',
        keyPoints: [
          'Create the list in `__init__` (`self.audit = []`), or use `dataclasses.field(default_factory=list)`',
          'Keep immutable constants such as strings and numbers as class attributes',
          'A copy-on-write approach is possible but less clear than per-instance initialization',
        ],
      },
    ],
    prerequisites: ['Names and objects', 'Functions'],
    versions: [{ tech: 'Python', range: '3.x' }],
    references: [
      { title: 'The Python Tutorial: Class and instance variables', url: 'https://docs.python.org/3/tutorial/classes.html#class-and-instance-variables', kind: 'official' },
      { title: 'The Python Tutorial: Inheritance', url: 'https://docs.python.org/3/tutorial/classes.html#inheritance', kind: 'official' },
      { title: 'The Python Standard Library: super()', url: 'https://docs.python.org/3/library/functions.html#super', kind: 'official' },
    ],
    hints: ['Which assignment creates a new attribute, and which one mutates an existing object?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', fingerprint: '7125b6e6bf5bf0ab', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed', 'output'], limitations: 'Code run on Python 3.11.2 and the keyed output matches; key, distractors and claims checked against the cited docs.python.org pages. Production-implications text is editorial and was not checked against sources. Not run on 3.12 or later.' },
  },
  {
    id: 'python-object-012',
    tags: ['type-hints', 'mypy', 'optional', 'static-typing'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'Which lines would a static type checker report',
    prompt:
      'Run a static type checker such as mypy or Pyright (default settings, Python 3.11) over this module. Select **every** line it reports as an error. The code is never executed by the checker.',
    snippet: {
      language: 'python',
      code: code`
        def first_name(user: dict[str, str] | None) -> str:
            return user["name"].title()


        def count_items(amounts: list[int]) -> int:
            return len(amounts)


        count_items([1, 2, 3])
        count_items(["1", "2"])
        total: int = 0
        total = "none"
        print(count_items((1, 2, 3)))
      `,
    },
    answer: [2, 10, 12, 13],
    lineNotes: {
      '1': 'A union with `None` in a parameter annotation is a declaration, not an error. The problem is how the value is used.',
      '5': 'Declaring a parameter as `list[int]` is fine; the calls decide whether it is respected.',
      '9': '`[1, 2, 3]` is a `list[int]`, exactly what the signature asks for.',
      '11': 'Annotating a variable and initializing it with an `int` is consistent.',
      '6': '`len` accepts any sized object, so the body is valid.',
    },
    explanation:
      'Type hints are checked by tools, not by the interpreter. A checker reads the annotations and reports places where values may not match.\n\n- **Line 2** uses `user["name"]` although `user` may be `None`. The checker reports that a value of type `dict[str, str] | None` is not indexable; the fix is `if user is None: ...` before the access (narrowing).\n- **Line 10** passes a list of strings where `list[int]` is expected.\n- **Line 12** rebinds `total`, declared `int`, to a string.\n- **Line 13** passes a tuple where `list[int]` is declared. A tuple is not a list, even though `len` would accept it at runtime.\n\nNote that this program would run without any of these complaints, because CPython ignores the annotations. `X | None` in annotations needs Python 3.10 or later (PEP 604); on older versions use `Optional[X]`.',
    productionImplications:
      'Running mypy or Pyright in CI turns hints into a safety net: `None` handling, wrong argument types and renamed fields are caught before deployment. Adopt it gradually (per module, with `--strict` on new code) and treat `Optional` results as a contract: functions that can return `None` force callers to handle it. Hints on public APIs also feed editors, FastAPI and Pydantic, which read them at runtime for validation.',
    misconceptions: [
      {
        claim: 'A type hint makes Python raise a TypeError when the wrong type is passed.',
        correction:
          'The interpreter does not enforce annotations. Only a checker or a library that reads them on purpose (Pydantic, FastAPI) acts on them.',
      },
      {
        claim: '`list[int]` accepts any sequence of integers, including tuples.',
        correction:
          'A checker treats `list[int]` as a list. Use `Sequence[int]` or `Iterable[int]` in a parameter when any sequence will do.',
      },
    ],
    modelAnswer:
      'A checker flags line two because the user can be None and indexing None would fail, so I narrow it first. It also flags the list of strings, the tuple passed where a list is declared, and rebinding an int variable to a string. None of that stops the program at runtime, because annotations are not enforced, so I run mypy or pyright in CI and use Sequence or Iterable for read-only parameters.',
    followUps: [
      {
        prompt: 'How would you fix the signature of `count_items` so the tuple call is accepted?',
        difficulty: 'intermediate',
        keyPoints: [
          'Annotate the parameter with `Sequence[int]` (or `Collection[int]`) from `collections.abc`',
          'Accepting the most general read-only type makes the function usable with lists, tuples and others',
          'Keep `list[int]` only when the function mutates or needs list-specific methods',
        ],
      },
    ],
    prerequisites: ['Functions', 'Built-in types'],
    versions: [{ tech: 'Python', range: '3.10+' }],
    references: [
      { title: 'The Python Standard Library: typing, the runtime does not enforce annotations', url: 'https://docs.python.org/3/library/typing.html', kind: 'official' },
      { title: 'PEP 604: Allow writing union types as X | Y', url: 'https://peps.python.org/pep-0604/', kind: 'spec' },
      { title: 'mypy documentation: Type hints cheat sheet', url: 'https://mypy.readthedocs.io/en/stable/cheat_sheet_py3.html', kind: 'official' },
    ],
    hints: ['Which lines would be wrong if the annotations were taken literally?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07', fingerprint: '111585239b014ec0', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims', 'executed'], limitations: 'Run with mypy 2.4.1: exactly lines 2, 10, 12 and 13 are reported. Pyright was not run; its default behaviour on these lines is stated from its documentation, not executed. Production advice is editorial and not checked.' },
  },
])
