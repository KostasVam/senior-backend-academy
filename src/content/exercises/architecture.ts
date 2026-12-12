import { code, defineExercises } from '@/content/define'

const PY = 'https://docs.python.org/3'

export default defineExercises([
  {
    id: 'exercise-py-order-aggregate',
    kind: 'python',
    module: 'architecture-ddd',
    subtopic: 'tactical-ddd',
    tags: ['aggregate', 'invariants', 'value-object', 'encapsulation', 'ddd'],
    difficulty: 'intermediate',
    title: 'An order aggregate that protects its limit',
    prompt:
      'The starter is an anemic model: every caller can change the lines and the total directly, so nothing enforces the business rule. Turn it into an aggregate whose root, `Order`, is the only way to change the order.\n\n**`OrderLine(sku, quantity, unit_price_cents)`** is a value object:\n\n- it is immutable: assigning to any field raises `AttributeError`;\n- two lines with the same three values are equal;\n- it raises `ValueError` when `quantity` is less than 1 or `unit_price_cents` is negative;\n- `line.total_cents` is `quantity * unit_price_cents`.\n\n**`Order(order_id, limit_cents)`** is the aggregate root. Its invariant: **the total of its lines never exceeds `limit_cents`** (a total equal to the limit is allowed).\n\n- `add_line(sku, quantity, unit_price_cents)` appends a line. It raises `ValueError` if that SKU is already on the order or if the new total would exceed the limit.\n- `change_quantity(sku, quantity)` gives that line a new quantity, under the same rules. It raises `KeyError` for a SKU that is not on the order.\n- `remove_line(sku)` removes the line, or raises `KeyError` for an unknown SKU.\n- `lines` returns the lines, in the order they were added, as a **tuple**. Nothing a caller does with the returned value or its elements changes the order.\n- `total_cents` is the sum of the line totals. It is read-only: assigning to it raises `AttributeError`.\n- `order_id` and `limit_cents` are read-only: assigning to either raises `AttributeError`.\n- A command that raises leaves the order exactly as it was before the call.\n\nThe tests use small helpers defined for you: `make_order(*lines, limit=10_000)` builds an order with order id `\'o-1\'` from `(sku, quantity, unit_price_cents)` tuples, and helpers such as `after_rejected_add()` run a short scenario and return what they observed.',
    starter: code`
      class OrderLine:
          def __init__(self, sku, quantity, unit_price_cents):
              self.sku = sku
              self.quantity = quantity
              self.unit_price_cents = unit_price_cents


      class Order:
          def __init__(self, order_id, limit_cents):
              self.order_id = order_id
              self.limit_cents = limit_cents
              self.lines = []
              self.total_cents = 0

          def add_line(self, sku, quantity, unit_price_cents):
              self.lines.append(OrderLine(sku, quantity, unit_price_cents))
              self.total_cents += quantity * unit_price_cents
    `,
    solution: code`
      from dataclasses import dataclass, replace


      @dataclass(frozen=True)
      class OrderLine:
          sku: str
          quantity: int
          unit_price_cents: int

          def __post_init__(self):
              if self.quantity < 1:
                  raise ValueError('quantity must be at least 1')
              if self.unit_price_cents < 0:
                  raise ValueError('unit price cannot be negative')

          @property
          def total_cents(self):
              return self.quantity * self.unit_price_cents


      class Order:
          def __init__(self, order_id, limit_cents):
              self._order_id = order_id
              self._limit_cents = limit_cents
              self._lines = []

          @property
          def order_id(self):
              return self._order_id

          @property
          def limit_cents(self):
              return self._limit_cents

          @property
          def lines(self):
              return tuple(self._lines)

          @property
          def total_cents(self):
              return sum(line.total_cents for line in self._lines)

          def _index(self, sku):
              for i, line in enumerate(self._lines):
                  if line.sku == sku:
                      return i
              raise KeyError(sku)

          def _commit(self, candidate):
              # Check the invariant on the proposed state, then switch to it in one step.
              total = sum(line.total_cents for line in candidate)
              if total > self._limit_cents:
                  raise ValueError(f'total {total} would exceed the limit {self._limit_cents}')
              self._lines = candidate

          def add_line(self, sku, quantity, unit_price_cents):
              if any(line.sku == sku for line in self._lines):
                  raise ValueError(f'{sku} is already on the order')
              self._commit(self._lines + [OrderLine(sku, quantity, unit_price_cents)])

          def change_quantity(self, sku, quantity):
              i = self._index(sku)
              candidate = list(self._lines)
              candidate[i] = replace(candidate[i], quantity=quantity)
              self._commit(candidate)

          def remove_line(self, sku):
              i = self._index(sku)
              self._commit(self._lines[:i] + self._lines[i + 1:])
    `,
    testSetup: code`
      def make_order(*lines, limit=10_000):
          order = Order('o-1', limit)
          for sku, quantity, unit_price_cents in lines:
              order.add_line(sku, quantity, unit_price_cents)
          return order


      def _ignore_errors(action):
          try:
              action()
          except Exception:
              pass


      def after_rejected_add():
          order = make_order(('A', 2, 3000))
          refused = raises(lambda: order.add_line('B', 1, 4001), ValueError)
          return (refused, order.total_cents, [line.sku for line in order.lines])


      def after_rejected_change():
          order = make_order(('A', 2, 1000), ('B', 1, 1000))
          refused = raises(lambda: order.change_quantity('A', 10), ValueError)
          return (refused, order.total_cents, [line.quantity for line in order.lines])


      def after_successful_change():
          order = make_order(('A', 1, 1000))
          order.change_quantity('A', 3)
          return order.total_cents


      def after_rejected_duplicate():
          order = make_order(('A', 1, 100))
          refused = raises(lambda: order.add_line('A', 1, 100), ValueError)
          return (refused, order.total_cents, [line.sku for line in order.lines])


      def after_negative_quantities():
          order = make_order(('A', 1, 9000))
          refused_add = raises(lambda: order.add_line('B', -5, 1000), ValueError)
          refused_change = raises(lambda: order.change_quantity('A', -3), ValueError)
          return (refused_add, refused_change, order.total_cents, [line.sku for line in order.lines])


      def after_change_to_zero():
          order = make_order(('A', 2, 1000))
          refused = raises(lambda: order.change_quantity('A', 0), ValueError)
          return (refused, order.total_cents)


      def after_tampering_with_lines():
          order = make_order(('A', 1, 500))
          _ignore_errors(lambda: order.lines.append(OrderLine('B', 100, 500)))
          _ignore_errors(lambda: order.lines.clear())
          return (len(order.lines), order.total_cents)


      def after_tampering_with_total():
          order = make_order(('A', 1, 500))
          refused = raises(lambda: setattr(order, 'total_cents', 0), AttributeError)
          return (refused, order.total_cents)


      def after_tampering_with_a_line():
          order = make_order(('A', 1, 500))
          refused = raises(lambda: setattr(order.lines[0], 'quantity', 50), AttributeError)
          return (refused, order.total_cents)


      def after_change_and_remove():
          order = make_order(('A', 1, 1000), ('B', 2, 500), ('C', 1, 250))
          order.change_quantity('A', 3)
          order.remove_line('B')
          return ([(line.sku, line.quantity) for line in order.lines], order.total_cents)
    `,
    cases: [
      { call: "make_order(('A', 2, 1500), ('B', 1, 2000)).total_cents", expect: '5000', example: true },
      { call: "[line.sku for line in make_order(('A', 1, 100), ('B', 1, 100)).lines]", expect: "['A', 'B']", example: true },
      { call: 'after_rejected_add()', expect: "(True, 6000, ['A'])", example: true },
      { call: "type(make_order(('A', 1, 100)).lines) is tuple", expect: 'True' },
      { call: "make_order(('A', 2, 2500), ('B', 1, 5000)).total_cents", expect: '10000' },
      { call: "raises(lambda: make_order(('A', 2, 2500), ('B', 1, 5001)), ValueError)", expect: 'True' },
      { call: "raises(lambda: make_order(('A', 1, 100), ('A', 1, 100)), ValueError)", expect: 'True' },
      { call: 'after_rejected_change()', expect: '(True, 3000, [2, 1])' },
      { call: 'after_successful_change()', expect: '3000' },
      { call: 'after_rejected_duplicate()', expect: "(True, 100, ['A'])" },
      { call: 'after_negative_quantities()', expect: "(True, True, 9000, ['A'])" },
      { call: 'after_change_to_zero()', expect: '(True, 2000)' },
      { call: 'after_change_and_remove()', expect: "([('A', 3), ('C', 1)], 3250)" },
      { call: "raises(lambda: make_order(('A', 1, 100)).change_quantity('Z', 1), KeyError)", expect: 'True' },
      { call: "raises(lambda: make_order(('A', 1, 100)).remove_line('Z'), KeyError)", expect: 'True' },
      { call: 'after_tampering_with_lines()', expect: '(1, 500)' },
      { call: 'after_tampering_with_total()', expect: '(True, 500)' },
      { call: 'after_tampering_with_a_line()', expect: '(True, 500)' },
      { call: "raises(lambda: OrderLine('A', 0, 100), ValueError)", expect: 'True' },
      { call: "raises(lambda: OrderLine('A', -1, 100), ValueError)", expect: 'True' },
      { call: "raises(lambda: OrderLine('A', 1, -1), ValueError)", expect: 'True' },
      { call: "OrderLine('A', 2, 100) == OrderLine('A', 2, 100)", expect: 'True' },
      { call: "OrderLine('A', 2, 100) == OrderLine('A', 3, 100)", expect: 'False' },
      { call: "OrderLine('A', 2, 100) == OrderLine('A', 2, 150)", expect: 'False' },
      { call: "OrderLine('A', 2, 100) == OrderLine('B', 2, 100)", expect: 'False' },
      { call: "raises(lambda: setattr(make_order(), 'limit_cents', 0), AttributeError)", expect: 'True' },
      { call: "OrderLine('A', 3, 250).total_cents", expect: '750' },
      { call: 'make_order(limit=0).total_cents', expect: '0' },
    ],
    hints: [
      'Keep the lines in a private list and expose them through a property that returns `tuple(...)`. Make `total_cents` a property computed from the lines, so there is no stored total to get out of step.',
      '`@dataclass(frozen=True)` makes `OrderLine` immutable and gives it value equality; validate the fields in `__post_init__`. A frozen line inside a returned tuple cannot be used to change the order.',
      'For every command, build the proposed list of lines first, check the limit on it, and only then replace the current list. Then a refused command has nothing to undo. `dataclasses.replace` builds a changed copy of a line and runs `__post_init__` again.',
    ],
    explanation:
      'An **aggregate** is a consistency boundary: a cluster of objects that must satisfy its rules together at the end of every change, reached only through its **root**. Here the rule is "total never exceeds the limit", and it can only be guaranteed if every path that changes the lines goes through a method of `Order` that checks it.\n\nThe starter fails in three ways that are common in real code. Its `lines` list is the internal list, so a caller can append to it and bypass any check: a getter that hands out mutable internals is a write path in disguise. Its `total_cents` is a stored field that callers can overwrite and that has to be kept in step by hand. And its lines are mutable, so even a copied list of lines would let a caller change a quantity in place.\n\nThe solution closes each path. `lines` returns a tuple of frozen value objects, so the only writable state is the private list. `total_cents` is derived, so it cannot disagree with the lines. Each command builds the **proposed state**, checks the invariant on it, and swaps it in only if it holds, so a refused command leaves no partial change behind; this is the in-memory equivalent of a transaction that either commits or rolls back.\n\nTwo limits of the exercise are worth knowing. Python has no real privacy: `order._lines` is reachable by convention only, which is why the tests check honest misuse and not deliberate tampering. And an aggregate guards its invariant inside one process; when two requests load the same order concurrently, the persistence layer must add optimistic locking (a version check) so that the second write is refused, which is what one aggregate per transaction relies on. The Java questions on aggregates make the same points with `List.copyOf` and records.',
    references: [
      { title: 'Martin Fowler: DDD_Aggregate', url: 'https://martinfowler.com/bliki/DDD_Aggregate.html', kind: 'article' },
      { title: 'Vaughn Vernon: Effective Aggregate Design, parts I to III', url: 'https://www.dddcommunity.org/library/vernon_2011/', kind: 'article' },
      { title: 'Domain-Driven Design (Evans)', kind: 'book', locator: 'Chapter 6, The Life Cycle of a Domain Object: Aggregates' },
      { title: 'Python: dataclasses (frozen instances, replace, __post_init__)', url: `${PY}/library/dataclasses.html`, kind: 'official' },
    ],
    estimatedMinutes: 25,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'explanation', 'claims', 'references', 'executed', 'output'],
      limitations: 'An independent model ran content:exercises and over ten broken implementations of its own; after corrections every one is rejected. Re-reviewed twice. No human review.',
      fingerprint: '68ac7b62568e499b',
    },
    negatives: [
      {
        mistake: 'the lines getter returns the internal list, so callers can append lines past the limit',
        code: code`
          from dataclasses import dataclass, replace


          @dataclass(frozen=True)
          class OrderLine:
              sku: str
              quantity: int
              unit_price_cents: int

              def __post_init__(self):
                  if self.quantity < 1 or self.unit_price_cents < 0:
                      raise ValueError('invalid line')

              @property
              def total_cents(self):
                  return self.quantity * self.unit_price_cents


          class Order:
              def __init__(self, order_id, limit_cents):
                  self.order_id = order_id
                  self._limit = limit_cents
                  self._lines = []

              @property
              def lines(self):
                  return self._lines

              @property
              def total_cents(self):
                  return sum(line.total_cents for line in self._lines)

              def _index(self, sku):
                  for i, line in enumerate(self._lines):
                      if line.sku == sku:
                          return i
                  raise KeyError(sku)

              def _commit(self, candidate):
                  if sum(line.total_cents for line in candidate) > self._limit:
                      raise ValueError('limit')
                  self._lines = candidate

              def add_line(self, sku, quantity, unit_price_cents):
                  if any(line.sku == sku for line in self._lines):
                      raise ValueError('duplicate')
                  self._commit(self._lines + [OrderLine(sku, quantity, unit_price_cents)])

              def change_quantity(self, sku, quantity):
                  i = self._index(sku)
                  candidate = list(self._lines)
                  candidate[i] = replace(candidate[i], quantity=quantity)
                  self._commit(candidate)

              def remove_line(self, sku):
                  i = self._index(sku)
                  self._commit(self._lines[:i] + self._lines[i + 1:])
        `,
      },
      {
        mistake: 'the total is a stored public field that callers can overwrite',
        code: code`
          from dataclasses import dataclass, replace


          @dataclass(frozen=True)
          class OrderLine:
              sku: str
              quantity: int
              unit_price_cents: int

              def __post_init__(self):
                  if self.quantity < 1 or self.unit_price_cents < 0:
                      raise ValueError('invalid line')

              @property
              def total_cents(self):
                  return self.quantity * self.unit_price_cents


          class Order:
              def __init__(self, order_id, limit_cents):
                  self.order_id = order_id
                  self._limit = limit_cents
                  self._lines = []
                  self.total_cents = 0

              @property
              def lines(self):
                  return tuple(self._lines)

              def _index(self, sku):
                  for i, line in enumerate(self._lines):
                      if line.sku == sku:
                          return i
                  raise KeyError(sku)

              def _commit(self, candidate):
                  total = sum(line.total_cents for line in candidate)
                  if total > self._limit:
                      raise ValueError('limit')
                  self._lines = candidate
                  self.total_cents = total

              def add_line(self, sku, quantity, unit_price_cents):
                  if any(line.sku == sku for line in self._lines):
                      raise ValueError('duplicate')
                  self._commit(self._lines + [OrderLine(sku, quantity, unit_price_cents)])

              def change_quantity(self, sku, quantity):
                  i = self._index(sku)
                  candidate = list(self._lines)
                  candidate[i] = replace(candidate[i], quantity=quantity)
                  self._commit(candidate)

              def remove_line(self, sku):
                  i = self._index(sku)
                  self._commit(self._lines[:i] + self._lines[i + 1:])
        `,
      },
      {
        mistake: 'add_line appends first and then raises, leaving the refused line on the order',
        code: code`
          from dataclasses import dataclass, replace


          @dataclass(frozen=True)
          class OrderLine:
              sku: str
              quantity: int
              unit_price_cents: int

              def __post_init__(self):
                  if self.quantity < 1 or self.unit_price_cents < 0:
                      raise ValueError('invalid line')

              @property
              def total_cents(self):
                  return self.quantity * self.unit_price_cents


          class Order:
              def __init__(self, order_id, limit_cents):
                  self.order_id = order_id
                  self._limit = limit_cents
                  self._lines = []

              @property
              def lines(self):
                  return tuple(self._lines)

              @property
              def total_cents(self):
                  return sum(line.total_cents for line in self._lines)

              def _index(self, sku):
                  for i, line in enumerate(self._lines):
                      if line.sku == sku:
                          return i
                  raise KeyError(sku)

              def add_line(self, sku, quantity, unit_price_cents):
                  if any(line.sku == sku for line in self._lines):
                      raise ValueError('duplicate')
                  self._lines.append(OrderLine(sku, quantity, unit_price_cents))
                  if self.total_cents > self._limit:
                      raise ValueError('limit')

              def change_quantity(self, sku, quantity):
                  i = self._index(sku)
                  candidate = list(self._lines)
                  candidate[i] = replace(candidate[i], quantity=quantity)
                  if sum(line.total_cents for line in candidate) > self._limit:
                      raise ValueError('limit')
                  self._lines = candidate

              def remove_line(self, sku):
                  i = self._index(sku)
                  del self._lines[i]
        `,
      },
      {
        mistake: 'OrderLine rejects only a zero quantity, so negative quantities lower the total and slip past the limit',
        code: code`
          from dataclasses import dataclass, replace


          @dataclass(frozen=True)
          class OrderLine:
              sku: str
              quantity: int
              unit_price_cents: int

              def __post_init__(self):
                  if self.quantity == 0 or self.unit_price_cents < 0:
                      raise ValueError('invalid line')

              @property
              def total_cents(self):
                  return self.quantity * self.unit_price_cents


          class Order:
              def __init__(self, order_id, limit_cents):
                  self._order_id = order_id
                  self._limit = limit_cents
                  self._lines = []

              @property
              def order_id(self):
                  return self._order_id

              @property
              def limit_cents(self):
                  return self._limit

              @property
              def lines(self):
                  return tuple(self._lines)

              @property
              def total_cents(self):
                  return sum(line.total_cents for line in self._lines)

              def _index(self, sku):
                  for i, line in enumerate(self._lines):
                      if line.sku == sku:
                          return i
                  raise KeyError(sku)

              def _commit(self, candidate):
                  if sum(line.total_cents for line in candidate) > self._limit:
                      raise ValueError('limit')
                  self._lines = candidate

              def add_line(self, sku, quantity, unit_price_cents):
                  if any(line.sku == sku for line in self._lines):
                      raise ValueError('duplicate')
                  self._commit(self._lines + [OrderLine(sku, quantity, unit_price_cents)])

              def change_quantity(self, sku, quantity):
                  i = self._index(sku)
                  candidate = list(self._lines)
                  candidate[i] = replace(candidate[i], quantity=quantity)
                  self._commit(candidate)

              def remove_line(self, sku):
                  i = self._index(sku)
                  self._commit(self._lines[:i] + self._lines[i + 1:])
        `,
      },
      {
        mistake: 'OrderLine is a mutable dataclass, so a caller can change a quantity through the returned tuple',
        code: code`
          from dataclasses import dataclass, replace


          @dataclass
          class OrderLine:
              sku: str
              quantity: int
              unit_price_cents: int

              def __post_init__(self):
                  if self.quantity < 1 or self.unit_price_cents < 0:
                      raise ValueError('invalid line')

              @property
              def total_cents(self):
                  return self.quantity * self.unit_price_cents


          class Order:
              def __init__(self, order_id, limit_cents):
                  self.order_id = order_id
                  self._limit = limit_cents
                  self._lines = []

              @property
              def lines(self):
                  return tuple(self._lines)

              @property
              def total_cents(self):
                  return sum(line.total_cents for line in self._lines)

              def _index(self, sku):
                  for i, line in enumerate(self._lines):
                      if line.sku == sku:
                          return i
                  raise KeyError(sku)

              def _commit(self, candidate):
                  if sum(line.total_cents for line in candidate) > self._limit:
                      raise ValueError('limit')
                  self._lines = candidate

              def add_line(self, sku, quantity, unit_price_cents):
                  if any(line.sku == sku for line in self._lines):
                      raise ValueError('duplicate')
                  self._commit(self._lines + [OrderLine(sku, quantity, unit_price_cents)])

              def change_quantity(self, sku, quantity):
                  i = self._index(sku)
                  candidate = list(self._lines)
                  candidate[i] = replace(candidate[i], quantity=quantity)
                  self._commit(candidate)

              def remove_line(self, sku):
                  i = self._index(sku)
                  self._commit(self._lines[:i] + self._lines[i + 1:])
        `,
      },
    ],
  },
])
