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
              print("TypeError:", exc)
        `,
        expectedOutput: "True\n1\nTypeError: unhashable type: 'Account'\n",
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
        text: "`True`, `1`, `TypeError: unhashable type: 'Account'`",
        rationale:
          'Correct. Both classes get a field-based `__eq__`. The frozen class also gets a field-based `__hash__`, so the set deduplicates. The mutable class has `__hash__ = None`, so building the set raises `TypeError`.',
      },
      {
        id: 'd',
        text: '`False`, `1`, `2`',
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
      'Two rules combine.\n\n**The data model.** Objects that compare equal must have equal hashes, and the hash must not change while the object sits in a `set` or is a `dict` key. To protect that rule, a class that overrides `__eq__` without defining `__hash__` has `__hash__` implicitly set to `None`, which makes its instances unhashable.\n\n**The `@dataclass` decision table.**\n\n- `eq=True, frozen=False` (the default): `__eq__` compares the fields as a tuple, and `__hash__` is set to `None`. Instances are mutable, so a field-based hash could change after insertion.\n- `eq=True, frozen=True`: a `__hash__` based on the fields is generated. The instance cannot be reassigned, so the hash is stable.\n- `eq=False`: the identity-based `__eq__` and `__hash__` from `object` are kept.\n- `unsafe_hash=True` forces a field-based hash on a mutable class; the name is the warning.\n\nSo `Account("X1") == Account("X1")` is `True`, the two `AccountId` objects collapse to one set member, and the `Account` set literal fails with `TypeError: unhashable type`.',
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
    versions: [{ tech: 'Python', range: '3.7+', note: 'Dataclasses were added in 3.7; the hashing rules have not changed since.' }],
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
])
