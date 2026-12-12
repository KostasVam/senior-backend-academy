import { code, defineExercises } from '@/content/define'

/**
 * Part 7D (P7D.2): exercises whose answer is a test suite. The format is described in
 * docs/PART7D_PLAN.md, "Learner-written tests: format and integrity":
 *
 * - The learner writes `test_*` functions. The exercise's `testSetup` holds a correct
 *   implementation, planted faulty ones and a runner (GRADER below) that runs the learner's
 *   tests against each of them.
 * - The cases call the runner: the suite must pass on the correct implementation and fail on
 *   every planted fault, so a suite that always fails is rejected.
 * - The grader and the faults run in the learner's namespace and are readable. This matches
 *   the Code Lab threat model: honest mistakes fail; tampering is possible.
 */
const PY = 'https://docs.python.org/3'

/**
 * The runner shared by every exercise in this file. Each testSetup appends its implementations.
 *
 * Every run (one implementation, the whole suite) executes the learner's source again in a fresh
 * namespace, so module state left by one run (a counter, a cache, a list a test appended to)
 * cannot change the result of another. State kept outside the module (imported modules, builtins,
 * the supplied classes) is not reset; a suite that depends on it is caught when
 * still_passes_on_correct() runs the correct implementation again after the faults. The source
 * is the `source` argument of the harness function that executes this setup, read from its frame:
 * if the harness changes, loading the setup fails loudly instead of grading in a shared namespace.
 */
const GRADER = code`
  # The grader for an exercise whose answer is a test suite. It is readable on purpose:
  # honest mistakes fail; tampering is possible.
  import sys as _grade_sys

  _grade_frame = _grade_sys._getframe(1)
  _GRADE_SOURCE = _grade_frame.f_locals.get('source')
  _GRADE_RAISES = _grade_frame.f_globals.get('raises')
  del _grade_frame
  if type(_GRADE_SOURCE) is not str or _GRADE_RAISES is None:
      raise RuntimeError('Exercise error: the grader cannot find the submitted code.')
  _GRADE_CODE = compile(_GRADE_SOURCE, 'solution.py', 'exec')
  _GRADE_SHARED = {}


  def _grade_run(bindings):
      """Loads a fresh copy of the learner's code with one implementation bound and runs every test.
      Returns (number of tests, names of the tests that fail)."""
      space = {'__name__': 'solution', 'raises': _GRADE_RAISES}
      space.update(_GRADE_SHARED)
      space.update(bindings)
      exec(_GRADE_CODE, space)
      space.update(_GRADE_SHARED)
      space.update(bindings)
      tests = [(name, value) for name, value in list(space.items())
               if name.startswith('test_') and callable(value)]
      failed = []
      for name, test in tests:
          try:
              test()
          except Exception:
              failed.append(name)
      return len(tests), failed


  def passes_on_correct():
      """True when there is at least one test and every test passes on the correct implementation."""
      count, failed = _grade_run(_GRADE_CORRECT)
      return count > 0 and not failed


  def failing_on_correct():
      """The tests that fail on the correct implementation: each one is a false alarm."""
      return _grade_run(_GRADE_CORRECT)[1]


  def kills(fault):
      """True when at least one test fails on the named faulty implementation."""
      return bool(_grade_run(_GRADE_FAULTS[fault])[1])


  def surviving_faults():
      """The planted faulty implementations that no test catches."""
      return [name for name, bindings in _GRADE_FAULTS.items() if not _grade_run(bindings)[1]]


  def still_passes_on_correct():
      """The correct implementation again, after every fault: a suite whose verdict changes is rejected."""
      return passes_on_correct()
`

const setup = (implementations: string) => `${GRADER}\n\n\n${implementations}\n`

/** The grading rules, stated the same way in every prompt. */
const howGraded = (supplied: string) =>
  [
    '**How it is graded.**',
    '',
    '- Every function whose name starts with `test_` is a test. It is called with no arguments and fails when it raises, a failed `assert` included.',
    '- Your module is loaded again, in a fresh namespace, for every implementation, and the suite runs several times, so module-level state does not carry over between runs. State kept elsewhere (in imported modules or builtins) does carry over, and a suite whose result on the correct implementation changes is rejected. Tests must be repeatable.',
    '- The suite must pass on a **correct implementation**: `failing_on_correct()` lists the tests that wrongly fail, and an empty suite does not pass.',
    '- It must fail on each of several **planted faulty implementations**: `surviving_faults()` lists the faults that no test catches, by name.',
    `- The grader supplies ${supplied}, and only while your tests run. Do not define ${supplied.includes(' and ') ? 'them' : 'it'} yourself and do not call ${supplied.includes(' and ') ? 'them' : 'it'} at the top level of your code.`,
    '- `raises(fn, ExceptionType)` is available: it is `True` when calling `fn` raises that exception.',
    '',
    'The grader and the planted implementations are part of the exercise, and a learner who looks for them can read them. The check is built so that honest mistakes fail, not so that tampering is impossible: a test that recognises the implementation it was given, by its name for example, instead of checking its behaviour would also pass, and it would test nothing. So would a suite that keeps a counter in `sys.modules`, `builtins`, an attribute of an imported module or a shared class and is tuned to the order in which the grader runs. Catching every planted fault also does not prove your suite complete: it proves only that these faults are caught.',
  ].join('\n')

const caseSet = (faults: string[]) => [
  { call: 'passes_on_correct()', expect: 'True', example: true },
  { call: 'failing_on_correct()', expect: '[]', example: true },
  { call: 'surviving_faults()', expect: '[]', example: true },
  ...faults.map((f) => ({ call: `kills('${f}')`, expect: 'True' })),
  { call: 'still_passes_on_correct()', expect: 'True' },
]

export default defineExercises([
  {
    id: 'exercise-py-test-discount-tiers',
    kind: 'python',
    module: 'testing',
    subtopic: 'strategy-design',
    tags: ['test-design', 'boundary-values', 'equivalence-partitioning', 'writing-tests'],
    difficulty: 'intermediate',
    title: 'Write the tests: boundaries of a discount rule',
    prompt: [
      'This time your answer is a **test suite**, not an implementation. Write `test_*` functions for `discount_percent(order_cents)`, which returns the discount for an order total in cents:',
      '',
      '- a negative total raises `ValueError`;',
      '- below 10,000 cents (100.00): 0;',
      '- from 10,000 up to, but not including, 50,000 cents: 5;',
      '- 50,000 cents (500.00) and above: 10.',
      '',
      howGraded('`discount_percent`'),
    ].join('\n'),
    starter: code`
      # Write test functions whose names start with test_. Each calls discount_percent(...)
      # and checks the result with assert. raises(fn, ValueError) checks for an exception.


      def test_small_order_gets_no_discount():
          assert discount_percent(5_000) == 0
    `,
    solution: code`
      def test_negative_total_is_rejected():
          assert raises(lambda: discount_percent(-1), ValueError)


      def test_zero_and_just_below_the_first_tier_get_nothing():
          assert discount_percent(0) == 0
          assert discount_percent(9_999) == 0


      def test_first_tier_starts_exactly_at_10000():
          assert discount_percent(10_000) == 5


      def test_just_below_the_second_tier_stays_at_five():
          assert discount_percent(49_999) == 5


      def test_second_tier_starts_exactly_at_50000():
          assert discount_percent(50_000) == 10
    `,
    testSetup: setup(code`
      def _discount_correct(order_cents):
          if order_cents < 0:
              raise ValueError('an order total cannot be negative')
          if order_cents >= 50_000:
              return 10
          if order_cents >= 10_000:
              return 5
          return 0


      def _discount_first_edge_exclusive(order_cents):
          if order_cents < 0:
              raise ValueError('an order total cannot be negative')
          if order_cents >= 50_000:
              return 10
          if order_cents > 10_000:
              return 5
          return 0


      def _discount_second_edge_exclusive(order_cents):
          if order_cents < 0:
              raise ValueError('an order total cannot be negative')
          if order_cents > 50_000:
              return 10
          if order_cents >= 10_000:
              return 5
          return 0


      def _discount_negative_accepted(order_cents):
          if order_cents >= 50_000:
              return 10
          if order_cents >= 10_000:
              return 5
          return 0


      def _discount_rounds_to_whole_units(order_cents):
          if order_cents < 0:
              raise ValueError('an order total cannot be negative')
          units = round(order_cents / 100)
          if units >= 500:
              return 10
          if units >= 100:
              return 5
          return 0


      _GRADE_CORRECT = {'discount_percent': _discount_correct}
      _GRADE_FAULTS = {
          'first_edge_exclusive': {'discount_percent': _discount_first_edge_exclusive},
          'second_edge_exclusive': {'discount_percent': _discount_second_edge_exclusive},
          'negative_accepted': {'discount_percent': _discount_negative_accepted},
          'rounds_to_whole_units': {'discount_percent': _discount_rounds_to_whole_units},
      }
    `),
    cases: caseSet(['first_edge_exclusive', 'second_edge_exclusive', 'negative_accepted', 'rounds_to_whole_units']),
    hints: [
      'List the classes first: negative, below the first tier, the first tier, the second tier. One test per class shows that each is handled at all.',
      'Each edge needs the values on **both** sides at the smallest step, one cent: 9,999 and 10,000, then 49,999 and 50,000.',
      'A value just below an edge catches code that rounds the total or moves the edge early; the edge value itself catches `>` written for `>=`.',
    ],
    explanation:
      'The reference suite has one test for the invalid class and one test per side of each edge, at a step of one cent. The four planted faults are typical: `>` for `>=` at either edge (only the edge value itself shows it), a missing validation (only a negative input shows it), and a total rounded to whole units before comparing (only a value just below an edge shows it, because 49,999 cents rounds to 500.00).\n\nA suite of middle-of-class values, such as 5,000, 20,000 and 80,000, passes on all of these faults: they behave like the correct code away from the edges. That is the point of boundary value analysis. It is also why "every planted fault is caught" is a weaker claim than "the suite is complete": a mutation tool generates many more changes than four, and some of them would survive this suite too.',
    references: [
      {
        title: 'ISTQB Certified Tester Foundation Level syllabus v4.0.1, sections 4.2.1 and 4.2.2',
        url: 'https://istqb.org/wp-content/uploads/2024/11/ISTQB_CTFL_Syllabus_v4.0.1.pdf',
        kind: 'official',
      },
      {
        title: 'PIT documentation: Mutators (Conditionals Boundary)',
        url: 'https://pitest.org/quickstart/mutators/',
        kind: 'official',
      },
      {
        title: 'Python: the assert statement',
        url: `${PY}/reference/simple_stmts.html#the-assert-statement`,
        kind: 'official',
      },
    ],
    estimatedMinutes: 12,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'explanation', 'claims', 'executed', 'output'],
      limitations: 'An independent model ran content:exercises (reference passes; starter and every negative fail as stated), tried adversarial suites including stateful ones, and checked the grader against grade.ts; findings applied and re-reviewed twice. A suite tuned to the run order or one that recognises the implementation can pass (disclosed tampering). No human review.',
      fingerprint: 'd8bf1b9d0175c6b5',
    },
    negatives: [
      {
        mistake: 'a stateful suite whose verdict depends on how often it has run, not on the implementation',
        code: code`
          _runs = [0]


          def test_depends_on_how_often_it_ran():
              _runs[0] += 1
              assert _runs[0] <= 2
        `,
      },
      {
        mistake: 'an empty suite: nothing is tested, so nothing is caught',
        code: code`
          # Tests will go here.
        `,
      },
      {
        mistake:
          'an indiscriminate suite: a placeholder test that fails on every implementation, the correct one included',
        code: code`
          def test_discounts():
              assert False, 'not written yet'
        `,
      },
      {
        mistake: 'one representative per class and no boundary values, so every off-by-one survives',
        code: code`
          def test_negative_total_is_rejected():
              assert raises(lambda: discount_percent(-50), ValueError)


          def test_one_value_per_tier():
              assert discount_percent(5_000) == 0
              assert discount_percent(20_000) == 5
              assert discount_percent(80_000) == 10
        `,
      },
      {
        mistake: 'tests the first edge on both sides but never the decisive 50,000 boundary',
        code: code`
          def test_negative_total_is_rejected():
              assert raises(lambda: discount_percent(-1), ValueError)


          def test_first_edge():
              assert discount_percent(0) == 0
              assert discount_percent(9_999) == 0
              assert discount_percent(10_000) == 5


          def test_tiers():
              assert discount_percent(20_000) == 5
              assert discount_percent(60_000) == 10
        `,
      },
    ],
  },
  {
    id: 'exercise-py-test-ledger-invariant',
    kind: 'python',
    module: 'testing',
    subtopic: 'strategy-design',
    tags: ['test-design', 'invariants', 'money', 'writing-tests'],
    difficulty: 'intermediate',
    title: 'Write the tests: a ledger transfer that conserves money',
    prompt: [
      'Write `test_*` functions for a small in-memory ledger. `Ledger(balances)` takes a dict from account name to cents and copies it.',
      '',
      '- `ledger.balance(account)` returns the balance in cents; `ledger.total()` returns the sum of all balances.',
      '- `ledger.transfer(source, target, amount)` moves `amount` cents. The amount must be a positive whole number of cents, otherwise `ValueError`. An unknown account raises `KeyError`. A source with less than `amount` raises `ValueError`; sending the whole balance is allowed.',
      '- A transfer that raises changes **no** balance.',
      '- A transfer from an account to itself is allowed and changes nothing.',
      '',
      'The business invariant is that money is neither created nor destroyed: `total()` never changes, whatever succeeds or fails. Test it, but test the individual balances too.',
      '',
      howGraded('`Ledger`'),
    ].join('\n'),
    starter: code`
      def test_transfer_moves_money():
          ledger = Ledger({'alice': 1_000, 'bob': 500})
          ledger.transfer('alice', 'bob', 300)
          assert ledger.balance('bob') == 800
    `,
    solution: code`
      def new_ledger():
          return Ledger({'alice': 1_000, 'bob': 500})


      def test_transfer_moves_money_and_keeps_the_total():
          ledger = new_ledger()
          ledger.transfer('alice', 'bob', 300)
          assert (ledger.balance('alice'), ledger.balance('bob')) == (700, 800)
          assert ledger.total() == 1_500


      def test_the_whole_balance_can_be_sent():
          ledger = new_ledger()
          ledger.transfer('bob', 'alice', 500)
          assert (ledger.balance('alice'), ledger.balance('bob')) == (1_500, 0)


      def test_insufficient_funds_are_rejected_and_change_nothing():
          ledger = new_ledger()
          assert raises(lambda: ledger.transfer('bob', 'alice', 501), ValueError)
          assert (ledger.balance('alice'), ledger.balance('bob')) == (1_000, 500)


      def test_non_positive_amounts_are_rejected_and_change_nothing():
          ledger = new_ledger()
          assert raises(lambda: ledger.transfer('alice', 'bob', 0), ValueError)
          assert raises(lambda: ledger.transfer('alice', 'bob', -1), ValueError)
          assert (ledger.balance('alice'), ledger.balance('bob')) == (1_000, 500)


      def test_a_transfer_to_the_same_account_changes_nothing():
          ledger = new_ledger()
          ledger.transfer('alice', 'alice', 400)
          assert ledger.balance('alice') == 1_000
          assert ledger.total() == 1_500
    `,
    testSetup: setup(code`
      class _LedgerCorrect:
          def __init__(self, balances):
              self._balances = dict(balances)

          def balance(self, account):
              return self._balances[account]

          def total(self):
              return sum(self._balances.values())

          def _check(self, source, target, amount):
              if type(amount) is not int or amount <= 0:
                  raise ValueError('the amount must be a positive whole number of cents')
              for account in (source, target):
                  if account not in self._balances:
                      raise KeyError(account)

          def transfer(self, source, target, amount):
              self._check(source, target, amount)
              if self._balances[source] < amount:
                  raise ValueError('insufficient funds')
              self._balances[source] -= amount
              self._balances[target] += amount


      class _LedgerCreditsBeforeChecking(_LedgerCorrect):
          def transfer(self, source, target, amount):
              self._check(source, target, amount)
              self._balances[target] += amount
              if self._balances[source] < amount:
                  raise ValueError('insufficient funds')
              self._balances[source] -= amount


      class _LedgerSelfTransferCreatesMoney(_LedgerCorrect):
          def transfer(self, source, target, amount):
              self._check(source, target, amount)
              before_source, before_target = self._balances[source], self._balances[target]
              if before_source < amount:
                  raise ValueError('insufficient funds')
              self._balances[source] = before_source - amount
              self._balances[target] = before_target + amount


      class _LedgerOverdraftAllowed(_LedgerCorrect):
          def transfer(self, source, target, amount):
              self._check(source, target, amount)
              self._balances[source] -= amount
              self._balances[target] += amount


      class _LedgerWholeBalanceRejected(_LedgerCorrect):
          def transfer(self, source, target, amount):
              self._check(source, target, amount)
              if self._balances[source] <= amount:
                  raise ValueError('insufficient funds')
              self._balances[source] -= amount
              self._balances[target] += amount


      class _LedgerNegativeAmountAccepted(_LedgerCorrect):
          def transfer(self, source, target, amount):
              if amount == 0:
                  raise ValueError('the amount must not be zero')
              for account in (source, target):
                  if account not in self._balances:
                      raise KeyError(account)
              if self._balances[source] < amount:
                  raise ValueError('insufficient funds')
              self._balances[source] -= amount
              self._balances[target] += amount


      _GRADE_CORRECT = {'Ledger': _LedgerCorrect}
      _GRADE_FAULTS = {
          'credits_before_checking_funds': {'Ledger': _LedgerCreditsBeforeChecking},
          'self_transfer_creates_money': {'Ledger': _LedgerSelfTransferCreatesMoney},
          'overdraft_allowed': {'Ledger': _LedgerOverdraftAllowed},
          'whole_balance_rejected': {'Ledger': _LedgerWholeBalanceRejected},
          'negative_amount_accepted': {'Ledger': _LedgerNegativeAmountAccepted},
      }
    `),
    cases: caseSet([
      'credits_before_checking_funds',
      'self_transfer_creates_money',
      'overdraft_allowed',
      'whole_balance_rejected',
      'negative_amount_accepted',
    ]),
    hints: [
      'Give each test its own ledger, built by a small helper, so that no test sees money moved by another.',
      'After every rejected transfer, assert the balances, not only the exception: a transfer that credits the target before it fails leaves the total changed.',
      'The invariant has edge cases of its own: the whole balance (allowed), one cent more (rejected), a negative amount (which would move money backwards and still keep the total) and a transfer to the same account.',
    ],
    explanation:
      'An invariant such as "the total never changes" is a strong assertion because it holds after every operation, successful or not. The fault that credits the target before checking funds is caught only by checking state **after a rejected transfer**: the exception is raised as expected, but 501 cents have been created. The self-transfer fault reads both balances before writing them, which is correct for two different accounts and creates money when they are the same object.\n\nThe invariant is not enough on its own. A negative amount moves money from target to source and keeps the total exactly, so only a test of the validation rule catches it; rejecting the whole balance changes nothing in the total either. This is why a test of an invariant is paired with example tests of the individual balances. In a real ledger the same idea becomes a property test over many generated transfers, and a database constraint or a double-entry check in production.',
    references: [
      {
        title: 'Martin Fowler: Accounting Transaction',
        url: 'https://martinfowler.com/eaaDev/AccountingTransaction.html',
        kind: 'article',
      },
      {
        title: 'Martin Fowler: GivenWhenThen',
        url: 'https://martinfowler.com/bliki/GivenWhenThen.html',
        kind: 'article',
      },
    ],
    estimatedMinutes: 15,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'explanation', 'claims', 'executed', 'output'],
      limitations: 'An independent model ran content:exercises (reference passes; starter and every negative fail as stated), tried adversarial suites including stateful ones, and checked the grader against grade.ts; findings applied and re-reviewed twice. A suite tuned to the run order or one that recognises the implementation can pass (disclosed tampering). No human review.',
      fingerprint: '9ecdf425c1eaf9c3',
    },
    negatives: [
      {
        mistake: 'a stateful suite whose verdict depends on how often it has run, not on the implementation',
        code: code`
          _runs = [0]


          def test_depends_on_how_often_it_ran():
              _runs[0] += 1
              assert _runs[0] <= 2
        `,
      },
      {
        mistake: 'an empty suite: a helper but no test functions',
        code: code`
          def new_ledger():
              return Ledger({'alice': 1_000, 'bob': 500})
        `,
      },
      {
        mistake:
          'a suite that fails on the correct implementation: it expects KeyError for insufficient funds, so it fails on the correct ledger as well',
        code: code`
          def test_insufficient_funds():
              ledger = Ledger({'alice': 1_000, 'bob': 500})
              assert raises(lambda: ledger.transfer('bob', 'alice', 501), KeyError)


          def test_transfer_keeps_the_total():
              ledger = Ledger({'alice': 1_000, 'bob': 500})
              ledger.transfer('alice', 'bob', 300)
              assert ledger.total() == 1_500
        `,
      },
      {
        mistake: 'checks the exception of a rejected transfer but never the balances after it',
        code: code`
          def new_ledger():
              return Ledger({'alice': 1_000, 'bob': 500})


          def test_transfer_moves_money_and_keeps_the_total():
              ledger = new_ledger()
              ledger.transfer('alice', 'bob', 300)
              assert (ledger.balance('alice'), ledger.balance('bob')) == (700, 800)
              assert ledger.total() == 1_500


          def test_the_whole_balance_can_be_sent():
              ledger = new_ledger()
              ledger.transfer('bob', 'alice', 500)
              assert ledger.balance('bob') == 0


          def test_insufficient_funds_are_rejected():
              ledger = new_ledger()
              assert raises(lambda: ledger.transfer('bob', 'alice', 501), ValueError)


          def test_non_positive_amounts_are_rejected():
              ledger = new_ledger()
              assert raises(lambda: ledger.transfer('alice', 'bob', 0), ValueError)
              assert raises(lambda: ledger.transfer('alice', 'bob', -1), ValueError)


          def test_a_transfer_to_the_same_account_changes_nothing():
              ledger = new_ledger()
              ledger.transfer('alice', 'alice', 400)
              assert ledger.balance('alice') == 1_000
        `,
      },
      {
        mistake: 'checks the invariant only for transfers between two different accounts',
        code: code`
          def new_ledger():
              return Ledger({'alice': 1_000, 'bob': 500})


          def test_transfer_moves_money_and_keeps_the_total():
              ledger = new_ledger()
              ledger.transfer('alice', 'bob', 300)
              assert (ledger.balance('alice'), ledger.balance('bob')) == (700, 800)
              assert ledger.total() == 1_500


          def test_the_whole_balance_can_be_sent():
              ledger = new_ledger()
              ledger.transfer('bob', 'alice', 500)
              assert ledger.balance('bob') == 0


          def test_rejected_transfers_change_nothing():
              ledger = new_ledger()
              assert raises(lambda: ledger.transfer('bob', 'alice', 501), ValueError)
              assert raises(lambda: ledger.transfer('alice', 'bob', -1), ValueError)
              assert (ledger.balance('alice'), ledger.balance('bob')) == (1_000, 500)
        `,
      },
    ],
  },
  {
    id: 'exercise-py-test-dedupe-faults',
    kind: 'python',
    module: 'testing',
    subtopic: 'strategy-design',
    tags: ['test-design', 'mutation-testing', 'writing-tests'],
    difficulty: 'intermediate',
    title: 'Write the tests: tell correct and faulty implementations apart',
    prompt: [
      'Five teams were asked for `dedupe(items)` and the grader has their implementations. Only one is right. Write `test_*` functions that pass on it and catch every other one.',
      '',
      'The specification:',
      '',
      '- `dedupe(items)` returns a **new** list with the first occurrence of each item, in the order of first occurrence.',
      '- It does not modify its argument.',
      "- Items are hashable. Falsy values such as `0`, `None` and `''` are items like any other.",
      '',
      'Each faulty implementation is wrong in a different way, so think about what kinds of mistake the specification allows rather than adding more of the same input.',
      '',
      howGraded('`dedupe`'),
    ].join('\n'),
    starter: code`
      def test_removes_duplicates():
          assert dedupe([1, 1, 2]) == [1, 2]
    `,
    solution: code`
      def test_keeps_the_first_occurrence_in_original_order():
          assert dedupe([3, 1, 3, 2, 1]) == [3, 1, 2]


      def test_falsy_values_are_items_too():
          assert dedupe([0, None, '', 0, None, '']) == [0, None, '']


      def test_does_not_modify_its_argument():
          items = [2, 2, 1]
          dedupe(items)
          assert items == [2, 2, 1]


      def test_empty_input_gives_an_empty_list():
          assert dedupe([]) == []
    `,
    testSetup: setup(code`
      def _dedupe_correct(items):
          seen = set()
          result = []
          for item in items:
              if item not in seen:
                  seen.add(item)
                  result.append(item)
          return result


      def _dedupe_sorted(items):
          return sorted(set(items), key=repr)


      def _dedupe_keeps_last(items):
          result = []
          for item in items:
              if item in result:
                  result.remove(item)
              result.append(item)
          return result


      def _dedupe_drops_falsy(items):
          seen = set()
          result = []
          for item in items:
              if item and item not in seen:
                  seen.add(item)
                  result.append(item)
          return result


      def _dedupe_adjacent_only(items):
          result = []
          for item in items:
              if not result or result[-1] != item:
                  result.append(item)
          return result


      def _dedupe_in_place(items):
          seen = set()
          i = 0
          while i < len(items):
              if items[i] in seen:
                  del items[i]
              else:
                  seen.add(items[i])
                  i += 1
          return items


      _GRADE_CORRECT = {'dedupe': _dedupe_correct}
      _GRADE_FAULTS = {
          'sorts_instead_of_keeping_order': {'dedupe': _dedupe_sorted},
          'keeps_last_occurrence': {'dedupe': _dedupe_keeps_last},
          'drops_falsy_items': {'dedupe': _dedupe_drops_falsy},
          'adjacent_duplicates_only': {'dedupe': _dedupe_adjacent_only},
          'modifies_its_argument': {'dedupe': _dedupe_in_place},
      }
    `),
    cases: caseSet([
      'sorts_instead_of_keeping_order',
      'keeps_last_occurrence',
      'drops_falsy_items',
      'adjacent_duplicates_only',
      'modifies_its_argument',
    ]),
    hints: [
      'Choose input that is **not** already sorted and whose duplicates are **not** next to each other: `[1, 1, 2]` passes on every one of the faults.',
      'Put a value both early and late, so that keeping the first and keeping the last occurrence give different results.',
      'Two clauses of the specification are not about the returned list: falsy values, and the argument left unchanged. Each needs its own test.',
    ],
    explanation:
      'Each fault is a different kind of mistake, so each needs a different idea, not more data of the same shape. Sorted input with adjacent duplicates, like `[1, 1, 2]`, passes on all five faults: sorting, keeping the last occurrence and removing only adjacent duplicates give `[1, 2]`; so do dropping falsy items (there are none) and modifying the argument (the returned list is right). One unsorted input with a value repeated early and late, `[3, 1, 3, 2, 1]`, separates all three. Falsy values need their own case because `if item` reads naturally. Modifying the argument returns the right list and is caught only by asserting on the argument after the call.\n\nThis is the idea behind mutation testing: plant a change, run the suite, and treat a surviving change as a missing test. Here the faults are chosen by hand; a tool such as PIT or mutmut generates them mechanically, and some of its mutants are equivalent to the original and can never be killed. Catching these five proves that the suite detects these five mistakes and no more.',
    references: [
      { title: 'PIT mutation testing: Overview', url: 'https://pitest.org/', kind: 'official' },
      {
        title: 'Python: dict.fromkeys and insertion order',
        url: `${PY}/library/stdtypes.html#dict.fromkeys`,
        kind: 'official',
      },
    ],
    estimatedMinutes: 12,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'explanation', 'claims', 'executed', 'output'],
      limitations: 'An independent model ran content:exercises (reference passes; starter and every negative fail as stated), tried adversarial suites including stateful ones, and checked the grader against grade.ts; findings applied and re-reviewed twice. A suite tuned to the run order or one that recognises the implementation can pass (disclosed tampering). No human review.',
      fingerprint: '2d357c4ec6f77842',
    },
    negatives: [
      {
        mistake: 'a stateful suite whose verdict depends on how often it has run, not on the implementation',
        code: code`
          _runs = [0]


          def test_depends_on_how_often_it_ran():
              _runs[0] += 1
              assert _runs[0] <= 2
        `,
      },
      {
        mistake: 'an empty suite',
        code: code`
          # No tests yet.
        `,
      },
      {
        mistake:
          'a suite that fails on the correct implementation: it expects a set, so it fails on the correct implementation as well',
        code: code`
          def test_removes_duplicates():
              assert dedupe([3, 1, 3]) == {1, 3}
        `,
      },
      {
        mistake: 'sorted input with adjacent duplicates only, so order and adjacency mistakes survive',
        code: code`
          def test_removes_duplicates():
              assert dedupe([1, 1, 2, 3, 3]) == [1, 2, 3]


          def test_falsy_values_are_items_too():
              assert dedupe([0, 0, None]) == [0, None]


          def test_does_not_modify_its_argument():
              items = [1, 1, 2]
              dedupe(items)
              assert items == [1, 1, 2]
        `,
      },
      {
        mistake: 'checks only the returned list, never that the argument is left unchanged',
        code: code`
          def test_keeps_the_first_occurrence_in_original_order():
              assert dedupe([3, 1, 3, 2, 1]) == [3, 1, 2]


          def test_falsy_values_are_items_too():
              assert dedupe([0, None, '', 0, None, '']) == [0, None, '']


          def test_empty_input_gives_an_empty_list():
              assert dedupe([]) == []
        `,
      },
    ],
  },
  {
    id: 'exercise-py-test-split-regression',
    kind: 'python',
    module: 'testing',
    subtopic: 'strategy-design',
    tags: ['regression-tests', 'money', 'writing-tests'],
    difficulty: 'intermediate',
    title: 'Write the regression tests for a reported bug',
    prompt: [
      'A bug report: *"A refund of 100 cents split across 3 cards returned [33, 33, 33]. One cent was lost."* The fix is written. Write the regression tests that would have failed before it and must keep failing if the bug comes back in any form.',
      '',
      'The specification of `split_cents(total, parts)`:',
      '',
      '- It returns a list of `parts` whole numbers of cents that add up to `total`.',
      '- The parts differ by at most one cent, and the larger parts come first: `split_cents(100, 3) == [34, 33, 33]`.',
      '- `parts` below 1 or a negative `total` raises `ValueError`.',
      '',
      'The planted faults include the original bug and some plausible but wrong fixes.',
      '',
      howGraded('`split_cents`'),
    ].join('\n'),
    starter: code`
      def test_even_split():
          assert split_cents(90, 3) == [30, 30, 30]
    `,
    solution: code`
      def test_reported_refund_loses_no_cent():
          # Regression: split_cents(100, 3) returned [33, 33, 33].
          assert split_cents(100, 3) == [34, 33, 33]


      def test_two_leftover_cents_go_to_the_first_parts():
          assert split_cents(101, 3) == [34, 34, 33]


      def test_parts_add_up_and_differ_by_at_most_one_cent():
          for total in range(0, 60):
              for parts in range(1, 8):
                  result = split_cents(total, parts)
                  assert len(result) == parts
                  assert sum(result) == total
                  assert max(result) - min(result) <= 1
                  assert result == sorted(result, reverse=True)
    `,
    testSetup: setup(code`
      def _split_check(total, parts):
          if parts < 1 or total < 0:
              raise ValueError('parts must be at least 1 and total must not be negative')


      def _split_correct(total, parts):
          _split_check(total, parts)
          base, extra = divmod(total, parts)
          return [base + 1] * extra + [base] * (parts - extra)


      def _split_original_bug(total, parts):
          _split_check(total, parts)
          return [total // parts] * parts


      def _split_reported_case_only(total, parts):
          _split_check(total, parts)
          result = [total // parts] * parts
          if total % parts == 1:
              result[0] += 1
          return result


      def _split_extra_cents_last(total, parts):
          _split_check(total, parts)
          base, extra = divmod(total, parts)
          return [base] * (parts - extra) + [base + 1] * extra


      def _split_last_part_absorbs(total, parts):
          _split_check(total, parts)
          base = total // parts
          return [base] * (parts - 1) + [total - base * (parts - 1)]


      _GRADE_CORRECT = {'split_cents': _split_correct}
      _GRADE_FAULTS = {
          'original_bug': {'split_cents': _split_original_bug},
          'fixes_one_leftover_cent_only': {'split_cents': _split_reported_case_only},
          'extra_cents_last': {'split_cents': _split_extra_cents_last},
          'last_part_absorbs_remainder': {'split_cents': _split_last_part_absorbs},
      }
    `),
    cases: caseSet(['original_bug', 'fixes_one_leftover_cent_only', 'extra_cents_last', 'last_part_absorbs_remainder']),
    hints: [
      'Start with the reported input exactly as reported, and assert the full expected list: that test must fail on the original code.',
      'A fix can make the reported input pass and still be wrong. What happens with two leftover cents, as in 101 split three ways?',
      'Pin the rule, not only the example: over many totals and part counts, the parts add up, differ by at most one and are in descending order.',
    ],
    explanation:
      'A regression test starts from the report: the reported input, with the full expected result, is a test that fails on the original code for exactly the reported reason. On its own it is too narrow. A fix that adds the single leftover cent passes it and still loses a cent when two are left over, and a fix that puts the whole remainder into the last part keeps the sum right while making parts differ by two.\n\nSo the regression suite pins the class of the bug as well as its instance: a second example with a different remainder, and a property checked over a range of inputs (sum, spread, order). Asserting the whole list rather than only the sum is what catches "extra cents last". Keep the reported case as a named test with a comment pointing to the report, so a future reader knows why it exists.',
    references: [
      {
        title: 'Martin Fowler: Self Testing Code',
        url: 'https://martinfowler.com/bliki/SelfTestingCode.html',
        kind: 'article',
      },
      { title: 'Python: divmod', url: `${PY}/library/functions.html#divmod`, kind: 'official' },
    ],
    estimatedMinutes: 12,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'explanation', 'claims', 'executed', 'output'],
      limitations: 'An independent model ran content:exercises (reference passes; starter and every negative fail as stated), tried adversarial suites including stateful ones, and checked the grader against grade.ts; findings applied and re-reviewed twice. A suite tuned to the run order or one that recognises the implementation can pass (disclosed tampering). No human review.',
      fingerprint: 'ec3b425eb98e8945',
    },
    negatives: [
      {
        mistake: 'a stateful suite whose verdict depends on how often it has run, not on the implementation',
        code: code`
          _runs = [0]


          def test_depends_on_how_often_it_ran():
              _runs[0] += 1
              assert _runs[0] <= 2
        `,
      },
      {
        mistake: 'an empty suite',
        code: code`
          # The bug is fixed; no test was added.
        `,
      },
      {
        mistake:
          'a suite that fails on the correct implementation: it pins the leftover cent at the end, so it fails on the fixed code',
        code: code`
          def test_reported_refund_loses_no_cent():
              assert split_cents(100, 3) == [33, 33, 34]
        `,
      },
      {
        mistake: 'pins only the literal reported input, so a fix for one leftover cent passes',
        code: code`
          def test_reported_refund_loses_no_cent():
              assert split_cents(100, 3) == [34, 33, 33]
        `,
      },
      {
        mistake: 'checks only that no cent is lost, not how the cents are distributed',
        code: code`
          def test_nothing_is_lost():
              for total in range(0, 60):
                  for parts in range(1, 8):
                      assert sum(split_cents(total, parts)) == total
        `,
      },
    ],
  },
  {
    id: 'exercise-py-test-retry-fault-injection',
    kind: 'python',
    module: 'testing',
    subtopic: 'async-reliability',
    tags: ['fault-injection', 'test-doubles', 'retry', 'writing-tests'],
    difficulty: 'advanced',
    title: 'Write a fault-injecting fake and test retries',
    prompt: [
      'Test `fetch_with_retry(client, key, sleep, attempts=3, base_delay=0.1)` without a network and without waiting. Write a **fake client** that injects faults, and the `test_*` functions that use it.',
      '',
      'The specification:',
      '',
      '- It calls `client.get(key)` and returns its result.',
      '- `TransientError` and `TimeoutError` are retryable. After a retryable failure that is not the last attempt, it calls `sleep(base_delay * 2 ** n)`, with `n` counting from 0, and tries again. `attempts` is the total number of calls.',
      '- When the last attempt fails, **that same exception** propagates, unchanged and not wrapped, and there is no sleep after it.',
      '- Any other exception, such as `PermanentError`, propagates at once: no retry and no sleep.',
      '',
      'Write the fake so that a test can script it: each call to `get` takes the next outcome from a list, raising it if it is an exception and returning it otherwise, and the fake records the calls it received, like a spy. Pass `sleep` as a function that records the delays: the test never really sleeps. `TransientError` and `PermanentError` are supplied by the grader; refer to them only inside functions.',
      '',
      'The grader checks only what your tests catch, not how the double is built: `unittest.mock.Mock(side_effect=[...])` would also pass. Write the fake by hand here, to see what such a double does.',
      '',
      howGraded('`fetch_with_retry`, `TransientError` and `PermanentError`'),
    ].join('\n'),
    starter: code`
      class FakeClient:
          """Returns the scripted values in order. Extend it so that it can also inject faults."""

          def __init__(self, *outcomes):
              self.outcomes = list(outcomes)

          def get(self, key):
              return self.outcomes.pop(0)


      def test_returns_the_value_when_the_first_call_succeeds():
          client = FakeClient('quote-42')
          assert fetch_with_retry(client, 'EURUSD', lambda seconds: None) == 'quote-42'
    `,
    solution: code`
      class FakeClient:
          """A fault-injecting fake: each call takes the next scripted outcome.
          An exception is raised, anything else is returned. Calls are recorded."""

          def __init__(self, *outcomes):
              self.outcomes = list(outcomes)
              self.calls = []

          def get(self, key):
              self.calls.append(key)
              outcome = self.outcomes.pop(0)
              if isinstance(outcome, BaseException):
                  raise outcome
              return outcome


      def test_recovers_after_a_transient_error_and_a_timeout():
          client = FakeClient(TransientError('503'), TimeoutError('slow'), 'quote-42')
          sleeps = []
          assert fetch_with_retry(client, 'EURUSD', sleeps.append) == 'quote-42'
          assert client.calls == ['EURUSD', 'EURUSD', 'EURUSD']
          assert sleeps == [0.1, 0.2]


      def test_a_permanent_error_propagates_without_retry():
          error = PermanentError('404')
          client = FakeClient(error, 'never returned')
          sleeps = []
          try:
              fetch_with_retry(client, 'EURUSD', sleeps.append)
          except PermanentError as raised:
              assert raised is error
          else:
              raise AssertionError('expected PermanentError')
          assert len(client.calls) == 1
          assert sleeps == []


      def test_the_last_error_propagates_after_every_attempt_fails():
          last = TimeoutError('third')
          client = FakeClient(TransientError('first'), TransientError('second'), last, 'too late')
          sleeps = []
          try:
              fetch_with_retry(client, 'EURUSD', sleeps.append)
          except TimeoutError as raised:
              assert raised is last
          else:
              raise AssertionError('expected TimeoutError')
          assert len(client.calls) == 3
          assert sleeps == [0.1, 0.2]
    `,
    testSetup: setup(code`
      class TransientError(Exception):
          """A failure worth retrying, such as a 503."""


      class PermanentError(Exception):
          """A failure that a retry cannot fix, such as a 404."""


      def _fetch_correct(client, key, sleep, attempts=3, base_delay=0.1):
          for attempt in range(attempts):
              try:
                  return client.get(key)
              except (TransientError, TimeoutError):
                  if attempt == attempts - 1:
                      raise
                  sleep(base_delay * 2 ** attempt)


      def _fetch_retries_everything(client, key, sleep, attempts=3, base_delay=0.1):
          for attempt in range(attempts):
              try:
                  return client.get(key)
              except Exception:
                  if attempt == attempts - 1:
                      raise
                  sleep(base_delay * 2 ** attempt)


      def _fetch_timeout_not_retried(client, key, sleep, attempts=3, base_delay=0.1):
          for attempt in range(attempts):
              try:
                  return client.get(key)
              except TransientError:
                  if attempt == attempts - 1:
                      raise
                  sleep(base_delay * 2 ** attempt)


      def _fetch_swallows_last_error(client, key, sleep, attempts=3, base_delay=0.1):
          for attempt in range(attempts):
              try:
                  return client.get(key)
              except (TransientError, TimeoutError):
                  if attempt == attempts - 1:
                      return None
                  sleep(base_delay * 2 ** attempt)


      def _fetch_wraps_last_error(client, key, sleep, attempts=3, base_delay=0.1):
          for attempt in range(attempts):
              try:
                  return client.get(key)
              except (TransientError, TimeoutError) as error:
                  if attempt == attempts - 1:
                      raise RuntimeError('gave up after ' + str(attempts) + ' attempts') from error
                  sleep(base_delay * 2 ** attempt)


      def _fetch_sleeps_after_last(client, key, sleep, attempts=3, base_delay=0.1):
          for attempt in range(attempts):
              try:
                  return client.get(key)
              except (TransientError, TimeoutError):
                  sleep(base_delay * 2 ** attempt)
                  if attempt == attempts - 1:
                      raise


      def _fetch_constant_delay(client, key, sleep, attempts=3, base_delay=0.1):
          for attempt in range(attempts):
              try:
                  return client.get(key)
              except (TransientError, TimeoutError):
                  if attempt == attempts - 1:
                      raise
                  sleep(base_delay)


      def _fetch_replaces_last_error(client, key, sleep, attempts=3, base_delay=0.1):
          for attempt in range(attempts):
              try:
                  return client.get(key)
              except (TransientError, TimeoutError) as error:
                  if attempt == attempts - 1:
                      raise type(error)('gave up after ' + str(attempts) + ' attempts') from error
                  sleep(base_delay * 2 ** attempt)


      _GRADE_SHARED = {'TransientError': TransientError, 'PermanentError': PermanentError}
      _GRADE_CORRECT = {'fetch_with_retry': _fetch_correct}
      _GRADE_FAULTS = {
          'retries_permanent_errors': {'fetch_with_retry': _fetch_retries_everything},
          'timeout_not_retried': {'fetch_with_retry': _fetch_timeout_not_retried},
          'swallows_last_error': {'fetch_with_retry': _fetch_swallows_last_error},
          'wraps_last_error': {'fetch_with_retry': _fetch_wraps_last_error},
          'replaces_last_error': {'fetch_with_retry': _fetch_replaces_last_error},
          'sleeps_after_last_attempt': {'fetch_with_retry': _fetch_sleeps_after_last},
          'constant_delay': {'fetch_with_retry': _fetch_constant_delay},
      }
    `),
    cases: caseSet([
      'retries_permanent_errors',
      'timeout_not_retried',
      'swallows_last_error',
      'wraps_last_error',
      'replaces_last_error',
      'sleeps_after_last_attempt',
      'constant_delay',
    ]),
    hints: [
      'In `get`, record the key, take the next outcome with `pop(0)`, and `raise` it when it is an exception instance; otherwise return it.',
      'Three scenarios cover the specification: recovery after retryable failures (include a `TimeoutError`), a permanent error, and every attempt failing. In each, assert the result or the exception, the number of calls and the list of delays.',
      'To check that the error is propagated unchanged, keep a reference to the exception you scripted and assert `raised is error` inside `except`.',
    ],
    explanation:
      'The fake turns failures into data: the test scripts exactly which call fails and how, so the failure happens on every run and the test is deterministic. A real flaky dependency, a random failure rate or a real timeout would make the same test pass or fail by chance and take seconds. Injecting `sleep` is the same move for time: the delays become a list the test can assert, and nothing waits.\n\nEach assertion catches a different fault. The call count with a permanent error catches retrying errors that a retry cannot fix, which in production multiplies load on a dependency that is already failing. A `TimeoutError` in the script catches code that retries only its own exception type. A type check on the exception catches swallowing it (nothing is raised) and wrapping it in a new type, which breaks callers that handle the original; asserting `raised is error` also catches a new exception of the same type, which loses the original instance and its message: the original survives only as `__cause__`, where a caller that handles the exception does not look. The list of delays catches a constant delay and a useless sleep after the last attempt. A test that checks only the returned value on the happy path passes on all seven faults.\n\nThe same design scales up: a stub HTTP server such as WireMock can delay responses, return malformed or empty responses, or reset the connection for an integration test, and a fake clock replaces real time in timeout logic.',
    references: [
      {
        title: 'AWS Builders Library: Timeouts, retries, and backoff with jitter',
        url: 'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/',
        kind: 'article',
      },
      {
        title: "Martin Fowler: Mocks Aren't Stubs",
        url: 'https://martinfowler.com/articles/mocksArentStubs.html',
        kind: 'article',
      },
      {
        title: 'Martin Fowler: Eradicating Non-Determinism in Tests',
        url: 'https://martinfowler.com/articles/nonDeterminism.html',
        kind: 'article',
      },
    ],
    estimatedMinutes: 20,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'explanation', 'claims', 'executed', 'output'],
      limitations: 'An independent model ran content:exercises (reference passes; starter and every negative fail as stated), tried adversarial suites including stateful ones, and checked the grader against grade.ts; findings applied and re-reviewed twice. A suite tuned to the run order or one that recognises the implementation can pass (disclosed tampering). No human review.',
      fingerprint: 'fed473e592d29756',
    },
    negatives: [
      {
        mistake: 'a stateful suite whose verdict depends on how often it has run, not on the implementation',
        code: code`
          _runs = [0]


          def test_depends_on_how_often_it_ran():
              _runs[0] += 1
              assert _runs[0] <= 2
        `,
      },
      {
        mistake: 'an empty suite: a fake but no tests',
        code: code`
          class FakeClient:
              def __init__(self, *outcomes):
                  self.outcomes = list(outcomes)

              def get(self, key):
                  outcome = self.outcomes.pop(0)
                  if isinstance(outcome, BaseException):
                      raise outcome
                  return outcome
        `,
      },
      {
        mistake:
          'a suite that fails on the correct implementation: it expects every error to be retried, so it fails on the correct implementation',
        code: code`
          class FakeClient:
              def __init__(self, *outcomes):
                  self.outcomes = list(outcomes)
                  self.calls = []

              def get(self, key):
                  self.calls.append(key)
                  outcome = self.outcomes.pop(0)
                  if isinstance(outcome, BaseException):
                      raise outcome
                  return outcome


          def test_every_error_is_retried():
              client = FakeClient(PermanentError('404'), TransientError('503'), 'quote-42')
              assert fetch_with_retry(client, 'EURUSD', lambda seconds: None) == 'quote-42'
              assert len(client.calls) == 3
        `,
      },
      {
        mistake: 'injects only retryable faults, so retrying a permanent error goes unnoticed',
        code: code`
          class FakeClient:
              def __init__(self, *outcomes):
                  self.outcomes = list(outcomes)
                  self.calls = []

              def get(self, key):
                  self.calls.append(key)
                  outcome = self.outcomes.pop(0)
                  if isinstance(outcome, BaseException):
                      raise outcome
                  return outcome


          def test_recovers_after_a_transient_error_and_a_timeout():
              client = FakeClient(TransientError('503'), TimeoutError('slow'), 'quote-42')
              sleeps = []
              assert fetch_with_retry(client, 'EURUSD', sleeps.append) == 'quote-42'
              assert len(client.calls) == 3
              assert sleeps == [0.1, 0.2]


          def test_the_last_error_propagates_after_every_attempt_fails():
              last = TimeoutError('third')
              client = FakeClient(TransientError('first'), TransientError('second'), last)
              sleeps = []
              try:
                  fetch_with_retry(client, 'EURUSD', sleeps.append)
              except TimeoutError as raised:
                  assert raised is last
              else:
                  raise AssertionError('expected TimeoutError')
              assert sleeps == [0.1, 0.2]
        `,
      },
      {
        mistake: 'asserts results and exceptions but never the delays, so backoff mistakes survive',
        code: code`
          class FakeClient:
              def __init__(self, *outcomes):
                  self.outcomes = list(outcomes)
                  self.calls = []

              def get(self, key):
                  self.calls.append(key)
                  outcome = self.outcomes.pop(0)
                  if isinstance(outcome, BaseException):
                      raise outcome
                  return outcome


          def test_recovers_after_a_transient_error_and_a_timeout():
              client = FakeClient(TransientError('503'), TimeoutError('slow'), 'quote-42')
              assert fetch_with_retry(client, 'EURUSD', lambda seconds: None) == 'quote-42'
              assert len(client.calls) == 3


          def test_a_permanent_error_propagates_without_retry():
              error = PermanentError('404')
              client = FakeClient(error, 'never returned')
              assert raises(lambda: fetch_with_retry(client, 'EURUSD', lambda seconds: None), PermanentError)
              assert len(client.calls) == 1


          def test_the_last_error_propagates_after_every_attempt_fails():
              last = TimeoutError('third')
              client = FakeClient(TransientError('first'), TransientError('second'), last)
              try:
                  fetch_with_retry(client, 'EURUSD', lambda seconds: None)
              except TimeoutError as raised:
                  assert raised is last
              else:
                  raise AssertionError('expected TimeoutError')
        `,
      },
    ],
  },
])
