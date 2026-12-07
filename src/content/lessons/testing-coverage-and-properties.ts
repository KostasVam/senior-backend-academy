import { defineLessons } from '../define'

/**
 * Part 4.1 lesson for coverage and property-based testing. The coverage report and the
 * Hypothesis counterexample in the worked examples were produced by running coverage.py 7.18
 * and Hypothesis 6.170 on Python 3.11 on 2026-12-07.
 */
export default defineLessons([
  {
    id: 'testing-coverage-and-properties',
    title: 'Coverage and what it does not prove, and property-based testing',
    objectives: [
      { concept: 'test-coverage', objective: 'tcov-line-branch' },
      { concept: 'test-coverage', objective: 'tcov-limits' },
      { concept: 'property-based-testing', objective: 'pbt-idea' },
      { concept: 'property-based-testing', objective: 'pbt-properties' },
    ],
    level: 2,
    prerequisites: [],
    minutes: 40,
    segments: [
      {
        id: 'what-coverage-measures',
        type: 'explanation',
        title: 'What coverage measures, and what it does not',
        depths: {
          refresher: [
            '- **Line (statement) coverage**: which lines ran. **Branch coverage**: which outcomes of each decision ran (the true and the false of an `if`).',
            '- One test can give 100% line coverage of an `if` with no `else` while the false outcome never runs. Branch coverage shows the gap.',
            '- Coverage records **execution, not verification**: a test that calls code and asserts nothing covers it fully.',
            '- **Mutation testing** changes the code (flips `>` to `>=`, removes a call) and checks that some test fails. A **surviving mutant** means no test notices that change: a missing assertion or boundary test.',
            '- Use coverage to find **untested areas**. As a target it is cheaply satisfied by tests that check nothing.',
          ].join('\n'),
          foundational: [
            'Coverage tools instrument the code and record what ran while the tests executed. **Line coverage** reports which lines were executed; **branch coverage** reports, for each decision, whether both outcomes happened. The difference is easy to miss. Take a method with a single `if` and no `else`: one test where the condition is true runs every line, including the `if` line itself, so line coverage is 100%, yet the case where the condition is false was never run. Branch coverage reports that as a partially covered decision. Even branch coverage does not cover combinations of conditions in `a && b`, where short-circuit evaluation can hide a case.',
            '',
            'More importantly, coverage measures **execution, not verification**. A test that calls a function and never asserts on the result covers all its lines and verifies nothing. That is why a coverage percentage proves little about quality, and why making it a target tends to produce tests that exist to run lines.',
            '',
            '**Mutation testing** asks the better question: would the tests notice if the code were wrong? A tool such as PIT makes small changes to the code, called mutants (change `>=` to `>`, negate a condition, remove a call), and runs the tests. If a test fails the mutant is killed; if all tests pass, the mutant survived, which means the tests execute that code without checking its behaviour. A surviving mutant on a comparison usually points at a missing boundary test: nothing uses an input for which the two operators differ.',
            '',
            'So the useful way to treat coverage is as a detector. Low coverage in a module with business rules shows where there are no tests at all. High coverage tells you little. Mutation results, defects that escape to production and the speed of the suite are closer to the outcomes you care about.',
            '',
            '**Common misconceptions.** "100% line coverage means all paths were tested" is false: skipped branches and combinations are not counted. "High coverage means the behaviour is verified" is false: coverage counts execution. And "a coverage gate improves quality" is rarely true: it is met most cheaply by tests that assert nothing.',
          ].join('\n'),
        },
        simplifications: [
          'MC/DC, path coverage and the differences between tools’ counters (bytecode versus source) are not covered.',
          'Equivalent mutants (changes that cannot alter behaviour) are not discussed.',
        ],
      },
      {
        id: 'coverage-example',
        type: 'worked-example',
        title: 'Worked example: full line coverage, a missing branch and a surviving mutant',
        problem:
          'A function charges a late fee of 25 when a payment is more than 30 days late. One test calls it with 45 days late. Measure its coverage, close the gap, and then ask whether the tests would notice if `>` became `>=`.',
        assumptions: [
          'Python 3.11 with coverage.py 7.18, run with `--branch`.',
          'The rule: more than 30 days late pays the fee, so exactly 30 days late does not.',
        ],
        steps: [
          {
            text: 'Run the single test under coverage with branch measurement. The report shows the function with every statement executed (no missing lines) and a combined statement-and-branch figure of 86% for the file, with the branch from line 3 to line 5 (the condition being false) listed as missing.',
            why: 'Line coverage is full, because `late_fee(45)` runs the condition, the assignment and the return. The false outcome never ran, which only branch coverage can show.',
            code: {
              language: 'python',
              code: 'def late_fee(days_late):\n    fee = 0\n    if days_late > 30:\n        fee = 25\n    return fee\n\n# test: assert late_fee(45) == 25',
            },
            state: 'statements: 0 missed · branches: 1 of 2 outcomes partly covered (3->5 missing)',
          },
          {
            text: 'Add a second test, `late_fee(10) == 0`. Branch coverage is now complete.',
            why: 'Both outcomes of the decision now run. Coverage is full by every counter, yet nothing yet proves the threshold is in the right place.',
            learnerCompletes: true,
            state: 'both outcomes executed; branch coverage 100%',
          },
          {
            text: 'Imagine the mutant `days_late >= 30`. Run the two tests against it by hand: `late_fee(45)` still returns 25, and `late_fee(10)` still returns 0. Both pass, so the mutant survives.',
            why: 'Neither test uses an input on which `>` and `>=` differ. This is exactly what a mutation tool such as PIT would report as a surviving conditional-boundary mutant, with coverage still at 100%.',
            state: 'mutant `>=` survives: no test uses 30',
          },
          {
            text: 'Add the boundary test `late_fee(30) == 0`. Against the mutant it returns 25 and fails, so the mutant is killed.',
            why: 'The new test asserts the rule at its edge. This is a gap that no coverage figure shows and a boundary-value test closes.',
            state: 'mutant `>=` is killed by the 30-day test',
          },
        ],
        result:
          'One test gave 100% line coverage and a combined figure of 86% once branches were counted (the false outcome of the if was missing). A second test completed branch coverage. Only a third test, on exactly 30 days, would notice the change from `>` to `>=`.',
        incorrectApproach: {
          approach:
            'Treating the 100% line coverage report after the first test as proof that the function is tested and moving on.',
          whyItFails:
            'The report counts executed lines. The false outcome of the decision never ran, and even after it does, no test checks the threshold. Coverage found nothing wrong because the code was executed; the weakness is in what the tests assert.',
        },
      },
      {
        id: 'recall-line-branch',
        type: 'recall',
        title: 'Recall: full line coverage of an if',
        item: { kind: 'question', id: 'testing-strategy-004' },
      },
      {
        id: 'apply-mutant',
        type: 'application',
        title: 'Application: reading a surviving mutant',
        item: { kind: 'question', id: 'testing-strategy-003' },
      },
      {
        id: 'what-properties-are',
        type: 'explanation',
        title: 'Property-based testing: invariants over generated inputs',
        depths: {
          refresher: [
            '- An **example test** checks chosen inputs. A **property test** states a rule that must hold for all valid inputs and checks it on many **generated** inputs.',
            '- When a property fails, the library **shrinks** the input to a minimal counterexample, and can replay it later.',
            '- Useful properties: **round trip** (decode(encode(x)) == x), **invariants** (the parts of a split sum to the whole), **comparison with a simple model**, **idempotence**, and “never throws for valid input”.',
            '- **Generators** describe valid inputs; constraining them well is half of the work.',
            '- It complements example tests: examples document known cases, properties search for the unknown ones.',
          ].join('\n'),
          foundational: [
            'An example-based test says: for this input, I expect this output. It checks only the cases its author thought of. A **property-based test** says instead: for **any** valid input, this statement is true. The framework (jqwik for Java, Hypothesis for Python) generates many inputs, runs the property on each, and reports a counterexample if one fails. It then **shrinks** the failing input: it simplifies it step by step to the smallest input that still fails, so you debug a tiny case instead of a large random one. It can also store the failure and replay it.',
            '',
            'The skill is stating good properties. Common shapes are the **round trip** (encoding and then decoding returns the original), an **invariant** (splitting an amount between parties gives shares that add up to the amount, and none is negative), **comparison with a simple model** (a fast implementation agrees with an obviously correct slow one), **idempotence** (normalising twice equals normalising once) and robustness (the parser never throws on valid input). A property says what must hold, not what the output is, so it is useful when you cannot list the expected result for every input.',
            '',
            'Generators describe what a valid input is: integers within a range, lists of one to eight positive weights, strings of a given alphabet. If generators produce mostly invalid input that the code rejects, the test checks nothing. The best use is together with example tests: examples for the cases the business named and the boundaries you know, properties to search the rest. A failure found by a property should be copied into an example test so it stays a regression test.',
            '',
            '**Common misconceptions.** "Property-based testing is random testing" ignores shrinking, replay and the deliberate design of generators. "Properties replace examples" is wrong: examples document intent. And "the property is the implementation again" is a trap: a property that recomputes the answer the same way proves nothing; state something simpler that must be true of the answer.',
          ].join('\n'),
        },
        simplifications: ['Stateful property testing, custom shrinkers and generator performance are not covered.'],
      },
      {
        id: 'property-example',
        type: 'worked-example',
        title: 'Worked example: an invariant finds a lost cent',
        problem:
          'A function splits an amount in cents between parties according to integer weights. A first version gives each party `amount * weight // total`. State a property, run it, and find the bug.',
        assumptions: [
          'Python 3.11 with Hypothesis 6.170.',
          'Amounts are non-negative integers up to 10^9; weights are 1 to 1000, from one to eight parties.',
        ],
        steps: [
          {
            text: 'State the property: for every valid amount and weights, the shares sum to the amount.',
            why: 'This is an invariant that the business requires and that does not depend on how the shares are computed, so it does not repeat the implementation.',
            code: {
              language: 'python',
              code: 'def allocate_bad(amount, weights):\n    total = sum(weights)\n    return [amount * w // total for w in weights]\n\n@given(st.integers(0, 10**9), st.lists(st.integers(1, 1000), min_size=1, max_size=8))\ndef test_bad(amount, weights):\n    assert sum(allocate_bad(amount, weights)) == amount',
            },
          },
          {
            text: 'Run the property. Hypothesis finds a failure and shrinks it to `amount=1, weights=[1, 1]`.',
            why: 'The library tried many inputs, found one that breaks the invariant, and then reduced it to the smallest case. One cent split between two equal parties gives shares of 0 and 0, so a cent has been lost.',
            state: 'Failing test case: test_bad(amount=1, weights=[1, 1]) · shares [0, 0], sum 0',
            learnerCompletes: true,
          },
          {
            text: 'Fix it by giving the remainder, one cent at a time, to the first parties. Run the same property: it passes on all generated inputs.',
            why: 'The invariant now holds. Copy the shrunk case `allocate(1, [1, 1])` into an example test so the fix is documented as a regression test.',
            code: {
              language: 'python',
              code: 'def allocate(amount, weights):\n    total = sum(weights)\n    shares = [amount * w // total for w in weights]\n    for i in range(amount - sum(shares)):\n        shares[i] += 1\n    return shares',
            },
            state: 'property passes on all generated inputs',
          },
        ],
        result:
          'The property failed on the first version with the minimal counterexample amount=1, weights=[1, 1] (the output of the run) and passed after the remainder was distributed. An example test for the shrunk case keeps it fixed.',
        incorrectApproach: {
          approach:
            'Writing the property as `allocate(amount, weights) == [amount * w // total for w in weights]`, the same formula as the code.',
          whyItFails:
            'It repeats the implementation, including its defect, so it passes while a cent is lost. A good property states something that must be true of the result whatever the method, here that the shares add up.',
        },
      },
      {
        id: 'apply-technique',
        type: 'application',
        title: 'Application: which technique fits which situation',
        item: { kind: 'question', id: 'testing-strategy-006' },
      },
      {
        id: 'transfer-allocation',
        type: 'transfer',
        title: 'Transfer: properties for a money allocation in Java',
        item: { kind: 'question', id: 'testing-strategy-008' },
        shift:
          'The example used an invariant on sums in Python; here you choose several properties, generators and the combination with examples for a Java function over longs, including overflow.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Line coverage counts executed lines; branch coverage shows whether each decision went both ways.',
          'Coverage measures execution, not verification. Use it to find untested areas, not as a target.',
          'A surviving mutant means a change that no test notices, often a missing boundary or assertion.',
          'A property test states a rule for all valid inputs, checks it on generated ones and shrinks failures.',
          'State properties that do not repeat the implementation: round trips, invariants, comparison with a simple model.',
        ],
      },
    ],
    completion: { attempt: ['recall-line-branch', 'apply-mutant', 'apply-technique', 'transfer-allocation'] },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references', 'executed'],
      limitations:
        'coverage.py 7.18 report and Hypothesis 6.170 shrunk counterexample reproduced on Python 3.11. Claims checked against JaCoCo, coverage.py, Fowler TestCoverage, PIT overview and the jqwik guide (partly read). The surviving-mutant walk-through was reasoned by hand, not run in PIT.',
      fingerprint: '3e85a9cc15692240',
    },
  },
])
