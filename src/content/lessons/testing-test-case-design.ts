import { defineLessons } from '../define'

/**
 * Part 4.1 lesson for test-case design and regression tests. The Python in the worked
 * example was run with Python 3.11 on 2026-12-07 and the printed values are the real ones.
 */
export default defineLessons([
  {
    id: 'testing-test-case-design',
    title: 'Designing test cases: structure, assertions, partitions and boundaries',
    objectives: [
      { concept: 'test-case-design', objective: 'tcd-structure' },
      { concept: 'test-case-design', objective: 'tcd-assertions' },
      { concept: 'test-case-design', objective: 'tcd-partitions-boundaries' },
      { concept: 'regression-tests', objective: 'reg-reproduce-first' },
    ],
    level: 2,
    prerequisites: [],
    minutes: 40,
    segments: [
      {
        id: 'anatomy-of-a-test',
        type: 'explanation',
        title: 'The anatomy of a test, and assertions that can fail',
        depths: {
          refresher: [
            '- A test case is one scenario: **arrange** its own data, **act** once, **assert** on the observable outcome. Given-when-then is the same shape.',
            '- It has **one reason to fail** (one behaviour; several assertions about it are fine) and a **name that states the behaviour**, so a red test reads like a bug report.',
            '- Tests do not share mutable state and do not depend on running order.',
            '- An assertion must be able to fail for a wrong result. Prefer asserting on **outcomes** (returned value, resulting state, message emitted) to asserting on calls.',
            '- Assertions fail silently when they run on another thread or inside a callback, when the code that reaches them is never executed (an empty loop), or when the wait that precedes them times out unnoticed.',
          ].join('\n'),
          foundational: [
            'A **test case** checks one scenario. It has three visible parts. **Arrange**: create the objects and data the scenario needs, inside the test or in a fixture no other test changes. **Act**: call the operation under test, once. **Assert**: check the outcome that a caller could observe. The same three-part breakdown is called given-when-then; the page on it by Martin Fowler credits Bill Wake with the arrange, act, assert formulation.',
            '',
            'Two habits make tests useful when they fail. First, a test has **one reason to fail**: it checks one behaviour, so a failure says which behaviour broke. Several assertions that describe the same outcome (a status and a timestamp of one cancellation) are fine; a test that cancels, pays and re-cancels several orders is three tests. Second, the **name states the behaviour and the situation**, for example `cancelsUnpaidOrder_marksItCancelledWithoutRefund`, not `testCancel` or `orderTest1`. Tests that read and run independently can be run in any order and in parallel.',
            '',
            'An **assertion** is only worth having if it can fail when the result is wrong. Prefer to assert on outcomes: the balance after a transfer, the value returned, the message published. Verifying that a method was called checks how the code works rather than what it does, and breaks on harmless refactoring; use it when the call is the behaviour (one payment instruction sent). Beware assertions that cannot fire: an assertion on another thread, or inside an asynchronous callback, may throw after the test method has returned, so the runner never sees it; a `for` loop asserting over a list that is empty passes vacuously; and a wait such as `latch.await(5, SECONDS)` returns `false` on timeout, which passes unnoticed if the result is ignored. A good check is to break the code on purpose and see the test fail.',
            '',
            '**Common misconceptions.** "A test may have only one assert" is not the rule; one behaviour per test is. "A test that does not throw has passed something" is false when nothing is asserted. And "more tests means better tests" ignores that tests without a distinct purpose only add maintenance cost.',
          ].join('\n'),
        },
        simplifications: ['Fixtures, parameterized tests and test data builders are mentioned only briefly.'],
      },
      {
        id: 'partitions-and-boundaries',
        type: 'explanation',
        title: 'Choosing the cases: equivalence partitions and boundary values',
        depths: {
          refresher: [
            '- **Equivalence partitioning**: split the input into classes the program should treat alike, then test **one representative per class**. Invalid inputs are classes too.',
            '- **Boundary value analysis**: bugs cluster at the edges between classes, so test the last value of one class and the first of the next, using the **smallest step the type allows** (one cent, one second, one element).',
            '- Representatives from the middle of a class pass with both `<` and `<=`; only edge values separate them.',
            '- Writing the classes down exposes missing requirements (what happens at exactly zero, for null, for the maximum?).',
          ].join('\n'),
          foundational: [
            'You cannot test every input, so you choose. **Equivalence partitioning** gives the first rule: divide the input domain into classes whose members the program should treat identically, and test one value per class. If one value in a class finds a bug, others probably would too; if it passes, others probably pass. Invalid inputs form classes of their own, usually with an error as the expected behaviour. A rule with four outcomes has at least four tests.',
            '',
            '**Boundary value analysis** gives the second rule. Mistakes happen where one class meets another: `<` written for `<=`, an exclusive limit treated as inclusive, a threshold off by one. Values from the middle of a class cannot show them, because they behave the same under the right and wrong comparison. So for each edge, test the last value on one side and the first value on the other, at the smallest step of the data type: for money in cents, 0.01; for integers, 1; for instants, the nanosecond or the exact instant itself.',
            '',
            'Together these give a small, justified set of cases. Each test has a stated reason: this is the representative of the child class, this is the value just below the adult threshold. The classes can be written as a table in a parameterized test, so the rule documents itself and a changed threshold is a visible change. The same boundary thinking applies to time: a test of an expiry at its exact instant needs a clock that the test controls, because the wall clock cannot be set to a given nanosecond.',
            '',
            '**Common misconceptions.** "Testing the threshold value itself is enough" misses the other side of the edge: the neighbour tells you which class the threshold belongs to. "Values one unit away are near enough" can skip the very value where the comparison goes wrong when the type has a smaller step. And "invalid input does not need tests" ignores that errors at the edges of the domain are what production meets.',
          ].join('\n'),
        },
        simplifications: ['Decision tables, pairwise testing and state-transition testing are not covered.'],
      },
      {
        id: 'boundary-example',
        type: 'worked-example',
        title: 'Worked example: representatives pass, a boundary finds the bug',
        problem:
          'A fare function takes an age in whole years: below 0 or above 120 is invalid; 0 to 4 is free; 5 to 17 is a child fare; 18 to 64 is an adult fare; 65 and over is a senior fare. The code compares `age <= 18` where the rule says a child is under 18. Design the cases and show which of them finds the defect.',
        assumptions: [
          'Python 3.11; the function returns the strings "free", "child", "adult" and "senior" and raises `ValueError` for an invalid age.',
          'Ages are integers, so the smallest step is 1.',
        ],
        steps: [
          {
            text: 'List the classes: below 0 (invalid), 0 to 4, 5 to 17, 18 to 64, 65 to 120, and above 120 (invalid). That is six classes.',
            why: 'Each class has its own expected result, including the two error classes. One representative of each is the minimum.',
            state: 'classes: invalid-low, free, child, adult, senior, invalid-high',
          },
          {
            text: 'Pick a representative from the middle of each valid class: 2, 10, 40 and 80, plus -5 and 200 for the invalid classes. Run them against the buggy function.',
            why: 'This is the partitioning step. It answers whether each class is handled at all.',
            state:
              'the four valid representatives all return the expected fare with the buggy code: [True, True, True, True]',
          },
          {
            text: 'Add boundary values on both sides of each edge, at step 1: -1, 0, 4, 5, 17, 18, 64, 65, 120 and 121. Run them against the buggy function.',
            why: 'Edges are where comparisons go wrong. Testing both neighbours of each edge shows which class each edge value belongs to.',
            learnerCompletes: true,
            state: 'age 18 expects "adult" but the buggy code returns "child"; every other boundary passes',
          },
          {
            text: 'Fix `<=` to `<` and rerun the boundary cases. Keep them as a table-driven test.',
            why: 'The boundary table is now a regression test that fails if the comparison is changed again, and it documents the rule.',
            state: 'all ten boundary cases return the expected result: 18 gives "adult", 17 gives "child"',
          },
        ],
        result:
          'The six representatives passed with the buggy code; only the boundary value 18 failed (it returned "child" instead of "adult"). Representatives show that each class is handled, boundaries show that the edges are in the right place.',
        incorrectApproach: {
          approach:
            'Adding many more middle-of-class ages, such as 3, 7, 12, 25, 33, 50, 70 and 90, to make the suite more thorough.',
          whyItFails:
            'Every extra value is in a class that is already tested and behaves the same with `<` and `<=`. The suite grows and the defect at 18 still passes. Cases should be added for a new class or a new edge, not for volume.',
        },
      },
      {
        id: 'recall-structure',
        type: 'recall',
        title: 'Recall: what a well-structured test looks like',
        item: { kind: 'question', id: 'testing-strategy-009' },
      },
      {
        id: 'apply-assertions',
        type: 'application',
        title: 'Application: an assertion that cannot fail',
        item: { kind: 'question', id: 'testing-async-006' },
      },
      {
        id: 'apply-partitions',
        type: 'application',
        title: 'Application: one input per class',
        item: { kind: 'question', id: 'testing-strategy-010' },
      },
      {
        id: 'apply-boundaries',
        type: 'application',
        title: 'Application: exposing an off-by-one threshold',
        item: { kind: 'question', id: 'testing-strategy-011' },
      },
      {
        id: 'regression-first',
        type: 'explanation',
        title: 'Regression tests: reproduce first',
        depths: {
          refresher: [
            '- A **regression test** pins behaviour that once broke, so the suite fails if it breaks again.',
            '- For a bug: write the smallest test that shows the wrong result, **see it fail for the expected reason**, fix the code, see it pass, **keep the test**.',
            '- A test that was never red may pass for the wrong reason. A manual check or a comment protects nothing.',
            '- Put the test at the lowest level that can show the failure.',
          ].join('\n'),
          foundational: [
            'A bug that escaped to production means that the suite had a gap. A **regression test** closes it and keeps it closed. The most reliable way to write one is to reproduce first: find the smallest input that shows the wrong result, write a test that asserts the right result, and run it. It must fail, and for the reason the bug report describes. Then fix the code and run it again: it passes, and from now on it fails if anyone reintroduces the problem.',
            '',
            'Seeing the test fail matters. A test written after the fix, or one that was never run red, may be passing because it asserts on the wrong thing or never reaches the faulty branch, so it proves nothing about the bug. A manual check in staging protects only that one moment, and a comment is not executed. Keep the test at the lowest level that can fail for the cause, usually a unit test, since it is faster and points at the faulty code. If the code has no tests and no seam, first write a characterization test around the existing behaviour.',
            '',
            '**Common misconceptions.** "A test written after the fix is just as good" overlooks that it has never been seen to detect the bug. And "regression tests belong at the end-to-end level" ignores the cost: a lower-level test is cheaper and more precise.',
          ].join('\n'),
        },
        simplifications: [
          'Characterization tests and contract tests as regression protection are described only in the refactoring and integration material.',
        ],
      },
      {
        id: 'apply-regression',
        type: 'application',
        title: 'Application: protecting a bug fix',
        item: { kind: 'question', id: 'testing-strategy-013' },
      },
      {
        id: 'transfer-clock',
        type: 'transfer',
        title: 'Transfer: a boundary in time',
        item: { kind: 'question', id: 'testing-async-003' },
        shift:
          'The edge is no longer a number you can pass in: it is an instant, so the test must control the clock to put the code exactly on the boundary.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A test arranges its own data, acts once, asserts on the outcome, and is named for the behaviour.',
          'An assertion must be able to fail: check outcomes, and watch for assertions that never run or never reach the runner.',
          'Partition the input into classes and test one representative of each, invalid inputs included.',
          'Add boundary values on both sides of every edge, at the smallest step of the type.',
          'Fix a bug test-first: see the test fail for the right reason, fix, and keep it.',
        ],
      },
    ],
    completion: {
      attempt: [
        'recall-structure',
        'apply-assertions',
        'apply-partitions',
        'apply-boundaries',
        'apply-regression',
        'transfer-clock',
      ],
    },
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Fare example run on Python 3.11 (only age 18 fails); partitioning and boundaries checked against ISTQB CTFL v4.0.1; given-when-then on Fowler; CountDownLatch.await javadoc. Regression-first section follows Fowler Self Testing Code. Decision tables and pairwise are not covered.',
      fingerprint: 'a7e236ad51ed5ab6',
    },
  },
])
