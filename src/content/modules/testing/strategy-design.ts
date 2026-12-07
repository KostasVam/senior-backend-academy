import { code, defineQuestions } from '@/content/define'

export default defineQuestions('testing', 'strategy-design', [
  {
    id: 'testing-strategy-001',
    tags: ['test-strategy', 'test-pyramid', 'risk-based-testing', 'integration-tests', 'flaky-tests'],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Reshaping a test suite that misses the real failures',
    prompt:
      'You join a team that owns a payment-fees service (Spring Boot, PostgreSQL, Kafka, one partner REST API). The suite has 1,900 unit tests in which every collaborator is mocked, and 40 end-to-end tests that take 50 minutes against a shared staging environment and fail for unrelated reasons about once in five runs. Line coverage is 87%.\n\nLast quarter\'s three production incidents were:\n\n1. a native SQL query that worked on the in-memory test database but not on PostgreSQL;\n2. a partner API field that changed from a number to a string;\n3. a fee charged twice when a Kafka message was redelivered.\n\nHow would you reshape the test strategy? Say which kind of test should own each of these risks, and why.',
    rubric: [
      { id: 'map-risks', text: 'Maps each incident to the lowest test level that can fail for that reason: real-database repository test, contract or verified-stub test for the partner API, consumer test that delivers the same message twice', weight: 3, level: 'must' },
      { id: 'why-missed', text: 'Explains why the current suite missed them: mocks encode the author\'s assumptions about collaborators, and coverage counts executed lines, not verified behaviour at boundaries', weight: 2, level: 'must' },
      { id: 'keep-unit', text: 'Keeps fast unit tests for domain logic such as fee rules, asserting on results rather than on interactions', weight: 2, level: 'must' },
      { id: 'shrink-e2e', text: 'Reduces end-to-end tests to a few critical journeys or smoke checks and explains their cost: slow, flaky, shared state, poor failure localisation', weight: 2, level: 'senior' },
      { id: 'hermetic', text: 'Makes tests hermetic and deterministic: dependencies owned by the test run (containers, stubs), no shared environment state, controlled time, no sleeps', weight: 2, level: 'senior' },
      { id: 'flaky-process', text: 'Treats flakiness as a defect with a process (quarantine, track, fix the cause) instead of re-running until green', weight: 2, level: 'senior' },
      { id: 'economics', text: 'Sequences the change by risk and incident data, with pipeline time budgets and stages, and measures escaped defects and flake rate rather than a coverage target', weight: 2, level: 'staff' },
      { id: 'beyond-tests', text: 'Complements tests with design and production safeguards: idempotency enforced by a database constraint, canary releases, reconciliation and alerts', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Proposes raising the coverage target as the main remedy',
      'Proposes adding more end-to-end tests for each incident',
      'Dismisses unit tests altogether, or mocks altogether, as a matter of principle',
      'Accepts automatic retries of failing tests as the answer to flakiness',
    ],
    explanation:
      'The three incidents have one thing in common: each happened at a **boundary** that the suite replaces with something the developer wrote. A mocked repository returns what the test author believes the query returns. A mocked HTTP client returns what the author believes the partner sends. A unit test of the listener calls the handler once. The tests verify the code against the author\'s assumptions, and the incidents are exactly the cases where the assumptions were wrong. Coverage cannot see this, because the lines were executed.\n\nA risk-driven reshaping assigns each risk to the cheapest test that can actually fail for that reason:\n\n- **SQL and mapping**: repository tests against the real database engine and the real migrations, started by the test run (Testcontainers).\n- **Partner API**: tests of the HTTP client against a stub server whose responses are tied to a contract, ideally verified against the partner or at least against recorded real responses, plus tolerant parsing.\n- **Redelivery**: a component test that runs the real consumer against a real broker and database, delivers the same message twice and asserts that one fee exists. The property being tested, idempotency, must also exist in the design: a unique key on the message or business id, written in the same transaction as the fee.\n- **Business rules**: keep the fast unit tests, but assert on outcomes. Tests that verify every interaction with mocks break on refactoring and prove little.\n- **End-to-end**: a handful of smoke journeys that prove the deployment is wired together. Their failures are expensive to diagnose, so they should be few and stable.\n\nThe second half of the answer is about operating the suite: hermetic tests, a process for flaky tests, a pipeline split into a fast pre-merge stage and slower later stages, and success measured by escaped defects and feedback time.',
    productionImplications:
      'A suite that is slow and randomly red changes behaviour: people stop reading failures, merge on retry, and batch changes to avoid the wait, which makes each release riskier. The cost of the wrong test shape is therefore paid in incidents and lead time, not only in CI minutes. Review each production incident with the question "which test should have caught this, and at what level?" and add that test, so the suite evolves from evidence instead of from a diagram of a pyramid.',
    misconceptions: [
      {
        claim: 'High coverage means the code is well tested.',
        correction:
          'Coverage shows which lines ran during tests. It says nothing about whether results were checked or whether the collaborators behaved like the real ones.',
      },
      {
        claim: 'End-to-end tests are the most valuable because they test the real system.',
        correction:
          'They are the only tests of the assembled system, and also the slowest, least stable and hardest to diagnose. Most risks can be exercised at a lower level with real dependencies under the test\'s control.',
      },
    ],
    modelAnswer:
      'All three incidents happened at a boundary that our tests replace with a mock, so the tests were checking the code against our own assumptions. Coverage does not notice that. I would give each risk to the cheapest test that can genuinely fail for it.\n\nFor SQL, repository tests against real PostgreSQL in a container, with the schema built by the real migrations. For the partner API, tests of our client against a stub server whose responses come from a contract we verify, not from what we imagine the partner sends. For redelivery, a test that runs the real consumer with a broker and a database, publishes the same message twice and asserts a single fee, and behind that a design that makes it true: a unique key stored in the same transaction as the fee.\n\nI would keep the unit tests for fee rules but make them assert on results instead of on mock interactions, and delete those that only restate the implementation. The forty end-to-end tests I would cut down to a few smoke journeys, because a fifty-minute suite that fails one run in five is training people to ignore it.\n\nThen the operational side: every test owns its dependencies, flaky tests are quarantined and fixed like bugs, the pipeline has a fast stage before merge and a slower one after. I would do this incrementally, starting with the three incident classes, and measure escaped defects and feedback time instead of chasing a coverage number.',
    followUps: [
      {
        prompt: 'A manager responds: "Simpler idea: make 90% coverage a merge gate." How do you answer?',
        difficulty: 'advanced',
        keyPoints: [
          'Coverage is useful as a detector of untested areas, not as a target',
          'As a gate it is satisfied most cheaply by tests without meaningful assertions, which adds maintenance cost and no protection',
          'None of the three incidents would have been prevented: the code involved was covered',
          'Offer measures that track the goal: escaped defects, mutation score on critical modules, flake rate, pipeline duration',
        ],
        modelAnswer:
          'I would agree with the goal and disagree with the instrument. Coverage is good at telling us where we have no tests at all, so I am happy to watch it and to question drops. As a gate it mainly produces tests written to execute lines, and all three incidents were in code that was already covered, so the gate would not have helped. If we want a number, I would propose ones closer to the outcome: defects that escape to production, the mutation score of the fee calculation module, the flake rate and the pipeline time. And I would show the plan for the three incident classes, because that is where the risk demonstrably is.',
      },
      {
        prompt: 'Describe concretely how you would test that a redelivered message does not charge a second fee, and what in the design makes that test possible.',
        difficulty: 'expert',
        keyPoints: [
          'Design: an idempotency key (event id or business key) with a unique constraint, inserted in the same database transaction as the fee',
          'Test with a real broker and database: publish the same event twice, wait for a condition instead of sleeping, assert one fee row and one processed-key row',
          'To know the second delivery was processed, publish a later marker event and wait for its effect before asserting',
          'Also test the crash window directly by invoking the handler twice with the same record, simulating processing that committed before the offset did',
          'Assert the second delivery is acknowledged, not sent to a dead-letter topic',
        ],
        modelAnswer:
          'First the design, because the test only verifies what the design provides. The handler stores the event id, or a business key, in a table with a unique constraint, in the same transaction that inserts the fee. A duplicate then either finds the key and skips, or violates the constraint and rolls back; either way there is one fee. For the test I start Kafka and PostgreSQL in containers, publish the same event twice, then publish a different marker event and wait, by polling, until the marker has been processed. At that point I know both copies were consumed, and I assert exactly one fee and that nothing went to the dead-letter topic. I would add a narrower test that calls the handler twice with the same record, which is the redelivery after a crash between the database commit and the offset commit.',
      },
    ],
    prerequisites: ['Test levels', 'Test doubles', 'At-least-once delivery'],
    versions: [],
    references: [
      {
        title: 'Martin Fowler (Ham Vocke): The Practical Test Pyramid',
        url: 'https://martinfowler.com/articles/practical-test-pyramid.html',
        kind: 'article',
      },
      {
        title: 'Software Engineering at Google (Winters, Manshreck, Wright)',
        kind: 'book',
        locator: 'Chapters 11 to 14: Testing overview, unit testing, test doubles, larger testing',
      },
    ],
    estimatedSeconds: 540,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'testing-strategy-002',
    tags: ['test-doubles', 'mock', 'stub', 'fake', 'dummy'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Naming the test double in each situation',
    prompt:
      'Match each situation with the kind of test double it describes, using the terms as defined by Meszaros and Fowler. One item on the right is not a test double and is not used.',
    left: [
      {
        id: 'in-memory-repo',
        text: 'A `PaymentRepository` implemented with a `HashMap`. It really stores and finds payments, and many tests share it instead of a database.',
      },
      {
        id: 'canned-rate',
        text: 'A `RateProvider` hard-wired to return 1.25. The test asserts only on the converted amount that the code under test returns.',
      },
      {
        id: 'expected-call',
        text: 'A `Ledger` double told in advance to expect exactly one `post(entry)` call with a given entry. Checking that expectation is what makes the test pass or fail.',
      },
      {
        id: 'never-used',
        text: 'An `AuditLog` passed only because the constructor demands one. The code path under test never calls it.',
      },
    ],
    right: [
      { id: 'fake', text: 'Fake' },
      { id: 'stub', text: 'Stub' },
      { id: 'mock', text: 'Mock' },
      { id: 'dummy', text: 'Dummy' },
      { id: 'fixture', text: 'Fixture' },
    ],
    pairs: {
      'in-memory-repo': 'fake',
      'canned-rate': 'stub',
      'expected-call': 'mock',
      'never-used': 'dummy',
    },
    explanation:
      '"Mock" is used loosely for every kind of test double, and Mockito creates all of them with the same `mock()` call. The distinctions still matter, because they describe **what the test relies on**.\n\n- A **dummy** fills a parameter list and is never used.\n- A **stub** supplies canned answers to the code under test. The test verifies the *result* (state verification); the stub itself is not checked.\n- A **mock** carries expectations about the calls it should receive. The test verifies the *interaction* (behaviour verification).\n- A **fake** is a working implementation with a shortcut that makes it unsuitable for production, such as an in-memory repository. It has behaviour of its own, so it can also be wrong, and good fakes are tested against the same contract as the real thing.\n\nA spy, the fifth classic double, is a stub that records how it was called so the test can assert on it afterwards. A fixture is not a double at all: it is the fixed state and set of objects a test starts from.',
    productionImplications:
      'The choice affects how tests age. Suites built on mocks with detailed interaction expectations are coupled to how the code does its job, so harmless refactoring breaks dozens of tests, and they pass happily when the real collaborator behaves differently from the expectation. Prefer real objects where they are cheap, fakes for owned dependencies with real behaviour (repositories, clocks, queues), stubs for supplying inputs, and reserve interaction verification for cases where the call itself is the required outcome, such as "a payment instruction was sent exactly once".',
    misconceptions: [
      {
        claim: 'Anything created with Mockito is a mock.',
        correction:
          'The library call is the same, but the role differs. An object that only returns canned values with `when(...).thenReturn(...)` is acting as a stub; it becomes a mock in the strict sense when the test verifies the calls made to it.',
      },
      {
        claim: 'Verifying every interaction makes a test more thorough.',
        correction:
          'It makes the test more tightly bound to the implementation. Thoroughness comes from checking observable outcomes over the relevant inputs.',
      },
    ],
    modelAnswer:
      'The in-memory repository is a fake: a real, working implementation with a shortcut. The rate provider that always returns the same number is a stub, because it only feeds the code under test and the assertion is on the result. The ledger with an expected call is a mock in the strict sense, since the test verifies the interaction. And the audit log that is never touched is a dummy. The distinction I care about in practice is state verification versus interaction verification: I default to real objects, fakes and stubs, and I verify interactions only when the call itself is the behaviour, like sending exactly one payment instruction.',
    followUps: [
      {
        prompt: 'When is verifying an interaction the right assertion, and when is it a smell?',
        difficulty: 'intermediate',
        keyPoints: [
          'Right when the call is the observable effect: a message published, an email sent, a payment submitted to a gateway',
          'Right for asserting that something did not happen, such as no charge after validation fails',
          'A smell when it restates the implementation: verifying getters, call order of internal helpers, or queries whose result is asserted anyway',
          'A smell when the collaborator could be the real object or a fake at similar cost',
        ],
      },
      {
        prompt: 'Your team maintains an in-memory fake of a repository used by hundreds of tests. How do you keep it from drifting away from the real implementation?',
        difficulty: 'advanced',
        keyPoints: [
          'Write one contract test suite and run it against both the fake and the real implementation backed by the real database',
          'Keep the fake owned by the team that owns the real implementation',
          'Make the fake enforce the same constraints that matter: uniqueness, not-null, ordering guarantees',
          'Accept and document what the fake cannot reproduce (transactions, locking, query plans) and cover those with integration tests',
        ],
      },
    ],
    prerequisites: ['Unit testing', 'Dependency injection'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Mocks Aren\'t Stubs', url: 'https://martinfowler.com/articles/mocksArentStubs.html', kind: 'article' },
      { title: 'Martin Fowler: TestDouble', url: 'https://martinfowler.com/bliki/TestDouble.html', kind: 'article' },
      { title: 'xUnit Test Patterns (Gerard Meszaros)', kind: 'book', locator: 'Chapter 11, Using Test Doubles' },
    ],
    estimatedSeconds: 80,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'testing-strategy-003',
    tags: ['mutation-testing', 'code-coverage', 'boundary-values', 'pitest'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'A surviving mutant in fully covered code',
    prompt:
      'Transfers of 10,000.00 or more must go to manual review. The class and its tests are shown with an excerpt of a PIT mutation testing report. Line and branch coverage are both 100%.\n\nWhat does the surviving mutant tell you, and what is the appropriate response?',
    exhibits: [
      {
        id: 'code',
        kind: 'code',
        language: 'java',
        title: 'Production code and tests',
        code: code`
          public final class ReviewPolicy {
              static final long MANUAL_REVIEW_FROM_CENTS = 1_000_000;   // 10,000.00

              public boolean needsManualReview(long amountCents) {
                  return amountCents >= MANUAL_REVIEW_FROM_CENTS;
              }
          }

          class ReviewPolicyTest {
              private final ReviewPolicy policy = new ReviewPolicy();

              @Test
              void largeTransferIsReviewed() {
                  assertTrue(policy.needsManualReview(2_500_000));
              }

              @Test
              void smallTransferIsNotReviewed() {
                  assertFalse(policy.needsManualReview(40_000));
              }
          }
        `,
      },
      {
        id: 'report',
        kind: 'code',
        language: 'plaintext',
        title: 'PIT report for ReviewPolicy.needsManualReview',
        code: code`
          negated conditional                            KILLED
          replaced boolean return with true              KILLED
          replaced boolean return with false             KILLED
          changed conditional boundary                   SURVIVED
        `,
      },
    ],
    options: [
      {
        id: 'equivalent',
        text: 'The mutant behaves exactly like the original code, so no test can kill it; exclude it from the report.',
        rationale:
          'An equivalent mutant has the same behaviour for every input. This one changes `>=` to `>`, which gives a different answer for exactly 1,000,000 cents.',
      },
      {
        id: 'coverage-gap',
        text: 'One branch of the comparison is not executed by the tests; add tests until branch coverage is complete.',
        rationale:
          'Both outcomes of the comparison are already executed, once by each test. Coverage is complete, which is exactly why coverage cannot reveal this gap.',
      },
      {
        id: 'boundary',
        text: 'No test uses an amount for which `>=` and `>` give different answers; add a test at exactly the threshold.',
        rationale:
          'Correct. The suite checks one value far above and one far below. With `>` instead of `>=` both tests still pass, so the rule "10,000.00 itself is reviewed" is not protected by any test.',
      },
      {
        id: 'more-values',
        text: 'The tests use too few amounts; add several more large and small values, such as 5,000,000 and 100, to increase confidence.',
        rationale:
          'More values from the same two groups exercise the same behaviour again. The mutant would survive every one of them, because only the threshold value distinguishes the two operators.',
      },
    ],
    answer: 'boundary',
    explanation:
      'Mutation testing changes the production code in small ways (each change is a *mutant*) and re-runs the tests. If some test fails, the mutant is **killed**. If all tests still pass, it **survived**: the suite cannot tell the changed program from the original.\n\nHere PIT\'s conditional-boundary mutator turned `>=` into `>`. The two programs differ for a single input, 1,000,000 cents. Since neither test uses that value, both pass against the mutant. In business terms: if someone accidentally changed the rule so that a transfer of exactly 10,000.00 skipped review, the build would stay green.\n\nCoverage could not show this. Coverage answers "was this line or branch executed?", and both branches were. Mutation testing answers the stronger question "would a test fail if this code were wrong?".\n\nThe right response is a boundary test: exactly 1,000,000 must be reviewed, and 999,999 must not. Not every survivor deserves a test, though. Some mutants are equivalent (no input distinguishes them), and some sit in code where the difference does not matter, such as log messages.',
    productionImplications:
      'Off-by-one errors at thresholds are a classic source of money and compliance defects: limits, fee tiers, age and date cut-offs. Mutation testing is the practical way to find where a suite executes such code without pinning it down. It is expensive, since tests run once per mutant, so apply it to the modules where correctness matters most, run it incrementally on changed code or nightly, and treat the score as a prompt for review, not as a gate to be gamed.',
    misconceptions: [
      {
        claim: 'With 100% branch coverage, every decision in the code has been tested.',
        correction:
          'Every decision has been executed in both directions. Whether the tests would notice a wrong decision, especially at its boundary, is a separate question.',
      },
      {
        claim: 'A surviving mutant means there is a bug in the production code.',
        correction:
          'It means there is a gap in the tests: a change in behaviour that no test detects. The production code may be perfectly correct.',
      },
    ],
    modelAnswer:
      'The mutant changed greater-or-equal into greater-than and all tests still passed, so my suite cannot distinguish those two rules. They differ only at exactly the threshold, and I have no test there, just one value far above and one far below. Coverage is a hundred percent because both outcomes were executed, which shows the limit of coverage: it measures execution, not detection. I would add boundary tests, the threshold itself and one cent below it, and I would check with the business which side the boundary belongs on while I am at it. I would not add tests for every survivor blindly; some mutants are equivalent or irrelevant.',
    followUps: [
      {
        prompt: 'How would a property-based test have approached this rule, and would it have found the gap?',
        difficulty: 'intermediate',
        keyPoints: [
          'State the rule as properties over generated amounts: any amount at or above the threshold is reviewed, any amount below it is not',
          'Generators for numeric ranges deliberately include edge values such as the range bounds, so a range starting at the threshold exercises it',
          'A failing case is shrunk to a minimal counterexample, typically the boundary itself',
          'It complements example tests; the property must not simply re-implement the production comparison in a way that copies its bug',
        ],
      },
      {
        prompt: 'How would you introduce mutation testing into a large codebase without doubling build times?',
        difficulty: 'advanced',
        keyPoints: [
          'Scope it to high-value packages such as pricing, limits and ledger logic',
          'Run only against changed code in pull requests, with full runs on a schedule',
          'Use history or incremental analysis and exclude generated code, logging and trivial accessors',
          'Report trends and surviving mutants for review; avoid a hard threshold that invites assertion-free tests',
        ],
      },
    ],
    prerequisites: ['Code coverage metrics', 'Boundary value analysis'],
    versions: [{ tech: 'PIT (pitest)', range: '1.x', note: 'The conditionals boundary mutator is active by default.' }],
    references: [
      { title: 'PIT documentation: Mutators (Conditionals Boundary)', url: 'https://pitest.org/quickstart/mutators/', kind: 'official' },
      {
        title: 'Software Engineering at Google (Winters, Manshreck, Wright)',
        kind: 'book',
        locator: 'Chapter 11, Testing Overview: a note on code coverage',
      },
    ],
    hints: ['For which input do `>=` and `>` return different results?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'testing-strategy-004',
    tags: ['code-coverage', 'branch-coverage', 'jacoco', 'test-adequacy'],
    difficulty: 'foundational',
    format: 'true-false',
    interaction: 'boolean',
    title: 'What full line coverage says about an if statement',
    prompt:
      'A Java method contains a single `if` statement with no `else` branch. The test suite executes every line of the method at least once, and JaCoCo reports 100% line coverage for it.\n\nStatement: **The suite has therefore executed both outcomes of the `if` condition, true and false.**',
    answer: false,
    explanation:
      'The statement is false. Consider:\n\n```java\nint fee(int amount) {\n    int fee = 0;\n    if (amount > 1000) {\n        fee = 5;\n    }\n    return fee;\n}\n```\n\nOne test with `amount = 2000` executes every line: the assignment, the condition, the body and the return. Line coverage is 100%. The false outcome, where the body is skipped, has never run. If the rule were wrong for small amounts (say, they should pay 1), no test would notice.\n\nJaCoCo counts a line as covered when at least one of its instructions has executed, and reports a line whose branches were only partly taken as "partly covered" while still counting it towards line coverage. **Branch coverage** counts each outcome of each decision separately; here it would be 50%. A compound condition such as `a && b` has more branches at bytecode level than the source suggests, and even full branch coverage does not mean the tests *check* the outcome, which is what mutation testing measures.',
    productionImplications:
      'Report branch coverage alongside line coverage and look at partly covered lines in reviews of risky code; they point exactly at untested decisions. Do not turn either number into a hard target that tests are written to satisfy, because coverage measures what ran, not what was verified. For critical rules (fees, limits, eligibility), require tests on both sides of each boundary.',
    misconceptions: [
      {
        claim: '100% line coverage means all paths through the code have been tested.',
        correction: 'It means every line ran at least once. Skipped branches, combinations of conditions and paths are not measured.',
      },
      {
        claim: 'High branch coverage means the behaviour is verified.',
        correction: 'Coverage records execution. A test without meaningful assertions covers code without checking it.',
      },
    ],
    modelAnswer:
      'False. With an if and no else, a single test where the condition is true runs every line, including the condition line itself, so line coverage is 100% while the false path never ran. JaCoCo shows that line as partly covered and branch coverage would be 50%. So I look at branch coverage and partly covered lines for important decisions, and I remember that even branch coverage only says the code ran, not that a test checked the result.',
    followUps: [
      {
        prompt: 'Branch coverage is 100% for a method with `if (a && b)`. Which situation can still be untested?',
        difficulty: 'intermediate',
        keyPoints: [
          'Short-circuit evaluation: tests may cover true/true and false/(not evaluated) without ever making b false while a is true',
          'Bytecode-level branch counting helps, since each condition has its own jump',
          'Modified condition/decision coverage (MC/DC) requires each condition to independently affect the outcome',
          'Even full condition coverage says nothing about assertions; mutation testing does',
        ],
      },
    ],
    prerequisites: ['Code coverage'],
    versions: [],
    references: [
      { title: 'JaCoCo documentation: Coverage Counters', url: 'https://www.jacoco.org/jacoco/trunk/doc/counters.html', kind: 'official' },
      { title: 'Martin Fowler: TestCoverage', url: 'https://martinfowler.com/bliki/TestCoverage.html', kind: 'article' },
    ],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'testing-strategy-005',
    tags: ['unittest-mock', 'patching', 'python', 'test-doubles'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Patching the clock for a function that imported it by name',
    prompt:
      'The function under test reads the time through a name imported with `from time import time as now`, as a module under test might. The test patches `time.time` with `unittest.mock`.\n\nWhat does the program print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        code: code`
          import time
          from time import time as now  # how the module under test imports it
          from unittest import mock


          def stamp():
              return now()


          with mock.patch("time.time", return_value=1000.0):
              print(time.time())
              print(stamp() == 1000.0)

          print(time.time() == 1000.0)
        `,
        expectedOutput: '1000.0\nFalse\nFalse',
      },
    ],
    options: [
      {
        id: 'not-seen',
        text: '`1000.0`, `False`, `False`',
        rationale:
          'Correct. The patch replaces the `time` attribute of the `time` module, which `time.time()` looks up on each call. `now` was bound to the original function at import, so `stamp()` returns the real time. After the block the patch is undone.',
      },
      {
        id: 'seen',
        text: '`1000.0`, `True`, `False`',
        rationale: 'This assumes that `now` follows the module attribute. It is a separate name holding a reference to the original function object, and the patch does not change that reference.',
      },
      {
        id: 'leaks',
        text: '`1000.0`, `True`, `True`',
        rationale: 'Neither part holds: `stamp()` does not see the patch, and `mock.patch` used as a context manager restores the original attribute on exit.',
      },
      {
        id: 'leaks-only',
        text: '`1000.0`, `False`, `True`',
        rationale: 'The second value is right, but the patch does not outlive the `with` block.',
      },
    ],
    answer: 'not-seen',
    explanation:
      '`mock.patch("time.time", ...)` temporarily replaces the attribute `time` on the module object `time`. Code that looks the attribute up at call time, like `time.time()`, sees the mock.\n\n`from time import time as now` ran before the patch. It copied a reference to the original function into the importing module\'s namespace under the name `now`. Replacing the attribute on the `time` module later does not touch that name, so `stamp()` still calls the real function.\n\nThis is the rule the `unittest.mock` documentation calls **"where to patch"**: patch the name where it is *looked up*, not where it is defined. If `billing.py` does `from time import time`, the test must patch `billing.time`; if it does `import time` and calls `time.time()`, patching `time.time` works. On leaving the `with` block the original attribute is restored, so the last line prints `False`.\n\nA more robust design avoids patching altogether: pass a clock function or object into the code under test.',
    productionImplications:
      'This failure is quiet: the test still passes or fails for reasons unrelated to the patch, and tests that depend on time become flaky around midnight or month ends. Patching by string target also couples tests to import style, so a harmless refactoring from `import time` to `from time import time` breaks them. Prefer injecting dependencies such as clocks, random generators and HTTP clients, and keep patching for code you cannot change.',
    misconceptions: [
      {
        claim: 'Patching a function replaces it everywhere it is used.',
        correction: 'Patching replaces one attribute on one object. Names that already refer to the original function keep referring to it.',
      },
      {
        claim: 'You should patch a function in the module where it is defined.',
        correction: 'You patch it where the code under test looks it up, which for a `from ... import` is the importing module.',
      },
    ],
    modelAnswer:
      'It prints 1000.0, then False, then False. The patch swaps the time attribute on the time module, so time.time() sees it. But now was bound to the original function when it was imported, and patching the module attribute does not change that binding, so stamp() still returns the real time. After the with block the patch is removed. The rule is to patch where the name is looked up, which here would be the module under test. Better still, I would inject a clock so the test does not depend on import style.',
    followUps: [
      {
        prompt: 'What does `autospec=True` add when patching, and what problem does it prevent?',
        difficulty: 'intermediate',
        keyPoints: [
          'The mock takes the signature of the real object, so calls with wrong arguments fail',
          'Attributes that do not exist on the real object raise AttributeError instead of returning new mocks',
          'It prevents tests that pass against a mock whose interface has drifted from the real code',
          'It costs some speed and does not check return values or behaviour',
        ],
      },
    ],
    prerequisites: ['Python import system', 'Test doubles'],
    versions: [],
    references: [
      { title: 'Python documentation: unittest.mock, Where to patch', url: 'https://docs.python.org/3/library/unittest.mock.html#where-to-patch', kind: 'official' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'testing-strategy-006',
    tags: ['property-based-testing', 'mutation-testing', 'characterization-tests', 'tdd', 'bdd'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Picking a testing technique for five situations',
    prompt:
      'Match each situation with the testing technique that addresses it **most directly**. Each technique is used at most once, and two techniques are not used.',
    left: [
      {
        id: 'codec',
        text: 'A codec converts orders to and from a binary wire format. You want confidence for inputs nobody thought of, such as empty lists, extreme values and unusual Unicode.',
      },
      {
        id: 'weak-assertions',
        text: 'Line coverage is 95%, yet defects keep slipping through. You want to know whether the tests would notice if the logic were subtly wrong.',
      },
      {
        id: 'legacy',
        text: 'You must refactor an untested 2,000-line pricing class whose correct behaviour nobody can fully specify, without changing what it does.',
      },
      {
        id: 'shared-understanding',
        text: 'Product owners and developers keep disagreeing about when an order qualifies for free shipping. You want concrete examples that both sides agree on before coding.',
      },
      {
        id: 'new-module',
        text: 'You are writing a new tax-rate module and want its interface shaped by how callers use it, adding each rule only when a failing test demands it.',
      },
    ],
    right: [
      { id: 'property', text: 'Property-based testing' },
      { id: 'mutation', text: 'Mutation testing' },
      { id: 'characterization', text: 'Characterization (golden master) tests' },
      { id: 'bdd', text: 'Behaviour-driven development with Given/When/Then examples' },
      { id: 'tdd', text: 'Test-driven development' },
      { id: 'contract', text: 'Consumer-driven contract testing' },
      { id: 'load', text: 'Load testing with an open workload model' },
    ],
    pairs: {
      codec: 'property',
      'weak-assertions': 'mutation',
      legacy: 'characterization',
      'shared-understanding': 'bdd',
      'new-module': 'tdd',
    },
    explanation:
      '- **Property-based testing** states invariants that hold for all inputs, such as `decode(encode(x)) == x`, and lets a generator produce hundreds of inputs, including edge cases, then shrinks failures to a minimal counterexample. Round trips are its textbook use.\n- **Mutation testing** changes the code in small ways (flips a comparison, removes a call) and checks whether some test fails. Surviving mutants show code that runs under test but is not really checked, which is exactly the gap between high coverage and escaping defects.\n- **Characterization tests** record what legacy code does today, right or wrong, so that a refactoring can be checked for unchanged behaviour. They pin behaviour rather than specify it.\n- **BDD** is about shared understanding: concrete examples written in business language, agreed before implementation, which can later be automated as acceptance tests.\n- **TDD** writes a failing test first, makes it pass with the simplest code, then refactors; the tests act as the first client of the interface and drive its design.\n\nContract testing addresses compatibility between a consumer and a provider, and load testing addresses capacity and latency; neither situation here is about those.',
    productionImplications:
      'These techniques complement each other. A codec can have example tests for documented cases and property tests for the rest; a legacy class can get characterization tests, then be refactored under them, then gain proper specification tests. Mutation testing is expensive on a whole codebase, so run it incrementally on changed code or on critical modules. BDD only pays off when business people actually read and agree on the examples; otherwise Given/When/Then is just verbose test naming.',
    misconceptions: [
      {
        claim: 'BDD means using Cucumber or Gherkin syntax.',
        correction: 'BDD is the practice of agreeing on behaviour through concrete examples. Tools can automate those examples, but the tool is not the practice.',
      },
      {
        claim: 'Characterization tests assert correct behaviour.',
        correction: 'They assert current behaviour, including its bugs, so that refactoring does not change it unintentionally. Fixing bugs is a separate, deliberate step.',
      },
    ],
    modelAnswer:
      'The codec round trip is the classic property-based test: decode of encode should give back the input for generated inputs, with shrinking to a minimal failure. High coverage with escaping defects is what mutation testing measures, whether the tests notice changed logic. Refactoring untested legacy code calls for characterization tests that pin current behaviour. The free shipping disagreement is a shared-understanding problem, so BDD-style examples agreed with the product owners. And designing a new module test-first is TDD. Contract testing and load testing do not fit any of these.',
    followUps: [
      {
        prompt: 'Which properties would you test for a function that sorts orders by priority and then by creation time?',
        difficulty: 'intermediate',
        keyPoints: [
          'The output is a permutation of the input: same elements, same count',
          'Adjacent elements are in order under the comparison',
          'Stability, if required: orders with equal keys keep their relative input order',
          'Idempotence: sorting the output again changes nothing',
        ],
      },
    ],
    prerequisites: ['Unit testing basics', 'Test doubles'],
    versions: [],
    references: [
      { title: 'Hypothesis documentation (property-based testing for Python)', url: 'https://hypothesis.readthedocs.io/en/latest/', kind: 'official' },
      { title: 'PIT mutation testing: Overview', url: 'https://pitest.org/', kind: 'official' },
      { title: 'Working Effectively with Legacy Code (Michael Feathers)', kind: 'book', locator: 'Chapter 13, I Need to Make a Change, but I Don\'t Know What Tests to Write' },
      { title: 'Martin Fowler: GivenWhenThen', url: 'https://martinfowler.com/bliki/GivenWhenThen.html', kind: 'article' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'testing-strategy-007',
    tags: ['code-review', 'test-smells', 'mockito', 'assertions', 'behaviour-verification'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Reviewing a unit test for a money transfer',
    prompt:
      'You are reviewing the unit test in the exhibit for a money transfer. `TransferService.transfer` loads both accounts, moves the amount, and saves both.\n\nWhich review comments identify **real weaknesses** of this test? Select all that apply.',
    exhibits: [
      {
        id: 'test',
        kind: 'code',
        language: 'java',
        title: 'TransferServiceTest.java',
        code: code`
          class TransferServiceTest {

              private final AccountRepository accounts = mock(AccountRepository.class);
              private final TransferService service = new TransferService(accounts);

              @Test
              void transfer() {
                  Account from = new Account("A-1", new BigDecimal("100.00"));
                  Account to = new Account("A-2", new BigDecimal("0.00"));
                  when(accounts.findById("A-1")).thenReturn(Optional.of(from));
                  when(accounts.findById("A-2")).thenReturn(Optional.of(to));

                  service.transfer("A-1", "A-2", new BigDecimal("30.00"));

                  verify(accounts).findById("A-1");
                  verify(accounts).findById("A-2");
                  verify(accounts, times(2)).save(any(Account.class));
              }
          }
        `,
      },
    ],
    options: [
      {
        id: 'no-outcome',
        text: 'No assertion checks the balances after the transfer, so moving the wrong amount, or in the wrong direction, would still pass.',
        rationale:
          'Correct. The test checks that the service talked to the repository, not that money moved correctly. The balances of `from` and `to` (or the saved arguments) are the behaviour that matters.',
      },
      {
        id: 'verify-stubs',
        text: 'Verifying the `findById` calls repeats the stubbing and ties the test to how the service loads data.',
        rationale:
          'Correct. A harmless refactoring would break the test without any behaviour being at risk. If the service did not call `findById`, it could not get the accounts and the outcome assertions would fail anyway. Verifying stubbed queries only adds coupling to implementation details.',
      },
      {
        id: 'name',
        text: 'The name `transfer` states no expected behaviour, so a failure report does not say which rule broke.',
        rationale:
          'Correct. A name such as `movesAmountFromSourceToTarget` documents the rule and makes a red build informative. It matters more as the class gains tests for insufficient funds and other cases.',
      },
      {
        id: 'real-db',
        text: 'A unit test of a service must not use a test double for the repository; it has to run against the real database to be meaningful.',
        rationale:
          'Replacing the repository is legitimate in a unit test of the service\'s logic; persistence is covered by repository and integration tests. A fake repository might be better than a mock here, but a real database is not a requirement.',
      },
      {
        id: 'one-assert',
        text: 'A test may contain only one assertion, so the three `verify` calls should be split into three separate tests, each failing for exactly one reason.',
        rationale:
          'The useful rule is one behaviour per test, not one assertion. Several assertions about the same outcome belong together.',
      },
      {
        id: 'matcher',
        text: '`any(Account.class)` is a bug, because Mockito argument matchers work only in `when` stubbing, and `verify` needs a concrete `Account` instance.',
        rationale:
          'Mockito\'s `ArgumentMatchers` documentation says matchers can be used for both verification and stubbing, and they are common in `verify`. The only rule is that if one argument uses a matcher, all arguments of that call must.',
      },
    ],
    answer: ['no-outcome', 'verify-stubs', 'name'],
    explanation:
      'This test is a common shape: it mirrors the implementation call by call. It stubs two queries, calls the method, then verifies the same queries and the saves. It would pass for a service that subtracted 30 from both accounts, added it to the source, or saved unchanged objects.\n\nA better test asserts the **state that results**: `from` has 70.00 and `to` has 30.00, and the saved objects carry those balances (an `ArgumentCaptor` or an in-memory fake repository makes that easy). Verifying an interaction is right when the interaction itself is the behaviour, such as sending a notification or publishing an event, not when it is a query whose result is already needed for the outcome. Mockito\'s own documentation says that stubbed invocations usually need no verification.\n\nThe naming comment is minor but real: test names are the first thing a reader sees when the build is red.\n\nThe three distractors are popular rules applied too strictly. Test doubles for repositories are fine in unit tests; "one assertion per test" is a misreading of "one reason to fail"; and matchers work in `verify`.',
    productionImplications:
      'Tests that mirror implementation create the worst combination: they break on every refactoring, which makes the team dislike tests, yet they miss real defects. In reviews, ask "what bug would make this test fail?" for each test. If the answer is "only a change in how the code is written", the test needs outcome assertions. An in-memory fake repository shared across service tests often produces clearer state-based tests than per-test mocks.',
    misconceptions: [
      {
        claim: 'Verifying every call to a mock makes a test more thorough.',
        correction: 'Verifying stubbed queries adds coupling without checking behaviour. Thoroughness comes from asserting outcomes.',
      },
      {
        claim: 'Each test should contain exactly one assertion.',
        correction: 'Each test should check one behaviour. Several assertions describing that behaviour are fine.',
      },
    ],
    modelAnswer:
      'The main problem is that the test never checks the result. It verifies that findById and save were called, which would also be true if the service moved the wrong amount or in the wrong direction. I would assert the balances, 70 and 30, on the objects or through a captor or a fake repository. The findById verifications are noise: they were stubbed, and without them the outcome could not be right anyway, so they only couple the test to the implementation. And the name should state the rule. The other comments are over-applied rules: mocking the repository is fine in a unit test, several assertions are fine, and matchers work in verify.',
    followUps: [
      {
        prompt: 'When is verifying an interaction the right assertion? Give an example from this domain.',
        difficulty: 'advanced',
        keyPoints: [
          'When the interaction is the observable behaviour, typically a command with a side effect outside the unit',
          'Example: a transfer must publish a TransferCompleted event or send a notification exactly once',
          'Also negative cases: no event is published when the transfer is rejected',
          'Queries whose results feed the outcome should be stubbed, not verified',
        ],
      },
    ],
    prerequisites: ['Mockito basics', 'State versus interaction verification'],
    versions: [],
    references: [
      { title: 'Mockito documentation: Mockito class Javadoc (stubbing and verification)', url: 'https://javadoc.io/doc/org.mockito/mockito-core/latest/org/mockito/Mockito.html', kind: 'official' },
      { title: 'Martin Fowler: Mocks Aren\'t Stubs', url: 'https://martinfowler.com/articles/mocksArentStubs.html', kind: 'article' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07', fingerprint: 'f94fa575229d10be', limitations: 'Options reworded to remove answer cues on 2026-12-07; new distractors checked against Mockito ArgumentMatchers documentation.' },
  },
  {
    id: 'testing-strategy-008',
    tags: ['property-based-testing', 'money-allocation', 'generators', 'overflow', 'jqwik'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Property-based tests for splitting an amount by weights',
    prompt:
      'A payments company splits an amount in minor units (for example cents) between several parties according to integer weights; for example 10,000 cents split 1:1:1. The function is:\n\n`List<Long> allocate(long amountMinor, List<Integer> weights)`\n\nExplain how you would test it with property-based testing: which properties you would state, how you would generate inputs, and how you would combine this with example-based tests.',
    rubric: [
      { id: 'conservation', text: 'States conservation: the parts always sum exactly to the amount', weight: 3, level: 'must' },
      { id: 'fairness', text: 'States a fairness bound: each part differs from its exact proportional share by less than one minor unit, and zero weights get zero', weight: 3, level: 'must' },
      { id: 'metamorphic', text: 'Adds structural properties: same length as weights, determinism, scaling all weights by k changes nothing (for a leftover rule that depends only on the weight ratios), non-negative parts for non-negative amounts', weight: 2, level: 'senior' },
      { id: 'generators', text: 'Designs generators that include edge cases (0, 1, very large amounts, one party, many parties, zero weights) and relies on shrinking and recorded seeds', weight: 2, level: 'senior' },
      { id: 'overflow', text: 'Recognises overflow of amount multiplied by weight as a real risk that large generated values should expose', weight: 2, level: 'staff' },
      { id: 'examples', text: 'Keeps example-based tests for business decisions the properties cannot fix, such as who receives the leftover cents, and for the error contract', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Re-implementing the allocation algorithm in the test to compute the expected result',
      'Only testing amounts that divide evenly',
      'Computing expected shares with floating point',
      'No plan for reproducing a failure found by a random generator',
    ],
    explanation:
      'Property-based testing replaces "for this input expect this output" with "for every input, these statements hold". For allocation, the strongest properties are:\n\n1. **Conservation**: `sum(parts) == amountMinor`. Money is never created or lost.\n2. **Fairness bound**: for each i, `|parts[i] - amount * w[i] / W| < 1`, computed exactly with rational arithmetic or `BigInteger`, never with doubles. Parties with weight 0 get 0.\n3. **Structural and metamorphic properties**: the result has one entry per weight; it is deterministic; multiplying all weights by the same factor gives the same result, provided the leftover rule depends only on the ratios of the weights (largest remainder with a fixed tie-break does); parts are non-negative for a non-negative amount.\n\nTogether, conservation and the bound determine the result up to who gets the leftover units, which is a business rule (largest remainder, first parties, a rotating rule). That is where **example-based tests** belong: `allocate(100, [1, 1, 1])` must give `[34, 33, 33]` if that is the rule, plus tests for the error contract (empty list, all weights zero, negative weights).\n\n**Generators** must reach the edges: amounts 0, 1, and values close to `Long.MAX_VALUE`; one party and many; zero weights; large weights. The large values matter, because `amount * weight` overflows a `long` well before the amount does, and that is precisely the kind of bug example-based tests miss. Libraries such as jqwik and Hypothesis shrink a failing input to a minimal one. jqwik reports the random seed of each run so that it can be replayed; Hypothesis keeps failing examples in a local database and replays them first, and a fixed seed can be set with `@seed`.',
    productionImplications:
      'Allocation bugs are small per transaction and large in aggregate: a cent lost per split becomes a reconciliation break at month end. Property tests document the invariants that finance cares about, and the failing examples they find should be kept as permanent example-based regression tests. Run a moderate number of tries on each build and a larger exploration nightly, and make sure every failure can be reproduced: by the reported seed in jqwik, by the saved example in Hypothesis.',
    misconceptions: [
      {
        claim: 'Property-based tests need an independent implementation to compare against.',
        correction: 'Most useful properties are relations that are easy to check, such as sums, bounds and invariance under scaling, not a second implementation.',
      },
      {
        claim: 'Random inputs make tests flaky.',
        correction: 'A failure found by a generator is a real bug in the code or the property. Recorded seeds and shrinking make it reproducible.',
      },
    ],
    modelAnswer:
      'I would state conservation first: the parts always sum to the amount. Then a fairness bound: each part is within one minor unit of its exact share, computed with BigInteger or rationals, never doubles, and zero weights get zero. Then cheaper properties: one result per weight, deterministic, unchanged when all weights are scaled by the same factor, non-negative for non-negative amounts. Those properties do not decide who gets the leftover cents, so I would pin that business rule with a few example tests, like 100 split three ways giving 34, 33, 33, plus the error cases. For generators I would push to the edges, including amounts near Long.MAX_VALUE, because amount times weight overflowing is exactly what a property test finds and an example test does not. With jqwik I get shrinking and a seed to reproduce failures.',
    followUps: [
      {
        prompt: 'A property test fails with the shrunk counterexample `amount = 4611686018427387904, weights = [2, 1]`. What is the likely defect, and how do you fix it?',
        difficulty: 'advanced',
        keyPoints: [
          'The amount is 2^62; multiplying it by the weight 2 gives 2^63, which overflows a long and becomes negative',
          'The implementation computes amount * weight before dividing by the total weight',
          'Fix: divide first using quotient and remainder (q = amount / W, r = amount % W, part = q * w + r * w / W, rounded down, which equals the exact floor of the share), then hand out the few leftover units by the business rule; r * w can still overflow for very large weights, so check it or use BigInteger',
          'Use Math.multiplyExact where overflow should be an error, and keep the counterexample as a regression test',
        ],
        modelAnswer:
          'That amount is 2 to the 62, and times 2 it is 2 to the 63, which wraps to a negative long, so the implementation multiplies before dividing. I would restructure it to divide first: take the quotient and remainder of the amount by the total weight, give each party quotient times weight plus the remainder times weight divided by the total (rounded down), and then hand out the few leftover units by the agreed rule. The remaining product is much smaller but can still overflow with huge weights, so I would check it with multiplyExact. Alternatively use BigInteger. The shrunk input becomes a permanent example test.',
      },
      {
        prompt: 'The team wants property tests in every pull request build without making builds slow or unpredictable. How do you set that up?',
        difficulty: 'expert',
        keyPoints: [
          'A bounded number of tries per property in pull requests, a much larger exploration in a nightly job',
          'Print and persist seeds; replay failures with the recorded seed; libraries can store failing examples and retry them first',
          'Promote every real failure to an example-based regression test',
          'Treat a newly found failure on an unrelated pull request as a real bug with an owner, not as flakiness; decide whether PR builds use fixed seeds for stability and nightly runs explore',
        ],
        modelAnswer:
          'I would give each property a modest number of tries in pull requests and run a much larger exploration nightly. The library reports the seed (jqwik) or saves the failing example (Hypothesis), and replays the previous counterexample first. Any failure we find gets turned into a plain example test so it is checked forever. The tension is that random exploration can surface an old bug on someone else\'s pull request; I would accept that and route it to the owner as a real bug, or, if the team prefers stable PR builds, use fixed seeds there and leave exploration to the nightly job.',
      },
    ],
    prerequisites: ['Unit testing', 'Integer overflow', 'Rounding of money amounts'],
    versions: [],
    references: [
      { title: 'jqwik User Guide', url: 'https://jqwik.net/docs/current/user-guide.html', kind: 'official', locator: 'Shrinking; random seed; rerunning falsified properties' },
      { title: 'Hypothesis documentation (property-based testing for Python)', url: 'https://hypothesis.readthedocs.io/en/latest/reference/api.html', kind: 'official', locator: 'Example database; seed; reproduce_failure; shrinking' },
      { title: 'Java SE 21 API: Math.multiplyExact and Math.multiplyHigh', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Math.html', kind: 'official', locator: 'multiplyExact(long, long)' },
    ],
    estimatedSeconds: 600,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references', 'explanation', 'rubric'],
      limitations:
        'Property, overflow and fix claims were run outside the repository in JDK 21 probes (recorded in the batch file); the item has no exhibit. jqwik 1.10 and Hypothesis docs were read. Interview advice on test cadence is judgement.',
      fingerprint: '6b89870a877792bc',
    },
  },
  {
    id: 'testing-strategy-009',
    tags: ['test-structure', 'arrange-act-assert', 'test-naming', 'assertions'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Choosing the best-structured test of an order cancellation',
    prompt:
      "A team writes tests for `Order.cancel()`: an unpaid order becomes `CANCELLED` and no refund is requested. Four developers each submit one JUnit test for this rule.\n\nWhich test is best structured?",
    options: [
      {
        id: 'focused',
        text: '`cancelsUnpaidOrder_marksItCancelledWithoutRefund`: builds an unpaid order in the test, calls `cancel()` once, and asserts the status is `CANCELLED` and that no refund was requested.',
        rationale:
          'Correct. It arranges its own data, performs one action, asserts on the observable outcome, and its name states the behaviour, so a failure report says which rule broke.',
      },
      {
        id: 'everything',
        text: '`testCancel`: cancels one order, asserts, then pays and cancels a second order, asserts, then cancels the first order again and asserts that nothing changed.',
        rationale:
          'Wrong. It checks several behaviours, so it can fail for several reasons and a failure does not say which. If the first assertion fails, the later ones never run.',
      },
      {
        id: 'no-assert',
        text: '`orderTest1`: builds an unpaid order and calls `cancel()`; it passes as long as no exception is thrown.',
        rationale:
          'Wrong. With no assertion the test cannot fail for a wrong result, and the name says nothing about the behaviour.',
      },
      {
        id: 'shared-state',
        text: '`cancelWorks`: cancels the order stored in a static field that an earlier test created and paid, then asserts on its status.',
        rationale:
          'Wrong. It depends on another test having run and on leftover state, so its result depends on order. Each test should build what it needs.',
      },
    ],
    answer: 'focused',
    explanation:
      "A well-structured test has three visible parts. **Arrange**: create the objects and data the test needs, inside the test or in a clearly shared fixture that no other test changes. **Act**: perform the one operation under test. **Assert**: check the observable outcome, here the resulting status and the absence of a refund.\n\nTwo more habits matter. A test should have one reason to fail, which means it checks one behaviour (several assertions on one behaviour are fine, several behaviours are not). And its name states the behaviour and the situation, so that a red test is already a bug report. Tests that share mutable state, or that pass without asserting, give false confidence or order-dependent failures.",
    productionImplications:
      "Tests are read far more often when they fail than when they are written. Clear structure and names shorten diagnosis, and independent tests let a suite run in parallel and in any order. Tests with several behaviours or hidden state are the ones teams end up deleting.",
    misconceptions: [
      {
        claim: 'A test may contain only one assert statement.',
        correction: 'The rule is one behaviour per test. Several assertions that describe the same outcome are fine.',
      },
      {
        claim: 'A test that does not throw has passed something meaningful.',
        correction: 'Without an assertion on the result, a wrong result still passes.',
      },
    ],
    modelAnswer:
      "The first one. It builds its own unpaid order, calls cancel once, and asserts the outcome: status cancelled and no refund. The name states the rule, so a failure tells me what broke. The others each break a habit: the second checks several behaviours so it fails for several reasons, the third has no assertion, and the fourth depends on state left behind by another test.",
    followUps: [
      {
        prompt: 'The setup for these tests takes fifteen lines. Where do you put it?',
        difficulty: 'intermediate',
        keyPoints: [
          'A test data builder or factory method with sensible defaults',
          'Shared fixtures must be immutable or recreated for each test',
          'Keep what matters for the case visible in the test itself',
        ],
      },
    ],
    prerequisites: ['Unit tests'],
    versions: [],
    references: [
      { title: 'Software Engineering at Google (Winters, Manshreck, Wright)', kind: 'book', locator: 'Chapter 12, Unit Testing: Writing Clear Tests' },
      { title: 'Martin Fowler: GivenWhenThen', url: 'https://martinfowler.com/bliki/GivenWhenThen.html', kind: 'article' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'claims'], limitations: 'Arrange-act-assert and given-when-then checked on the Fowler page. One reason to fail and behaviour-based naming are common practice; the Software Engineering at Google chapter 12 locator was not opened and the reference was left as is.', fingerprint: '0e6b40e7a29de97f' },
  },
  {
    id: 'testing-strategy-010',
    tags: ['equivalence-partitioning', 'test-design', 'input-classes'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Choosing one input per class for a shipping-fee rule',
    prompt:
      "A shipping-fee function takes an order total in euros. The rule is:\n\n- total below 50.00: fee 4.90\n- total from 50.00 up to and including 199.99: fee 2.90\n- total of 200.00 or more: fee 0.00\n- total of 0 or less: rejected with an error\n\nYou want the smallest set of inputs that exercises each equivalence class of the rule at least once. Which set is it?",
    options: [
      {
        id: 'four-classes',
        text: '10.00, 120.00, 350.00 and -5.00',
        rationale:
          'Correct. The rule divides inputs into four classes: below 50 (positive), 50 to 199.99, 200 or more, and zero or negative. One representative from each is enough to exercise each class, because inputs within a class are treated alike.',
      },
      {
        id: 'one-class',
        text: '1.00, 2.00, 3.00 and 4.00',
        rationale:
          'Wrong. Four inputs, but all in the class below 50. They add no new behaviour and the other three classes are never exercised.',
      },
      {
        id: 'no-invalid',
        text: '10.00, 120.00 and 350.00',
        rationale:
          'Wrong. Covers the three fee classes but not the class of invalid inputs, which has its own behaviour (an error).',
      },
      {
        id: 'edges-only',
        text: '50.00 and 200.00',
        rationale:
          'Wrong. These are values on the edges of classes; they sit in two of the classes and leave the lowest fee class and the invalid class unexercised. Edge values are chosen by boundary analysis, which complements partitioning rather than replacing it.',
      },
    ],
    answer: 'four-classes',
    explanation:
      "**Equivalence partitioning** divides the input domain into classes whose members the program should treat the same way, then tests one representative of each class. The assumption is that if one value in a class exposes a bug, others in it would too, and that if one passes, the others probably pass. Invalid inputs form classes of their own: here, totals of zero or less.\n\nThe fee rule has four classes, so four tests cover them. This is the minimum, not the whole job: bugs concentrate where one class meets another, so partitioning is combined with boundary values, which test the values on either side of each edge.",
    productionImplications:
      "Partitioning keeps suites small and meaningful: instead of dozens of arbitrary examples, each test has a stated reason. Writing the classes down also exposes missing requirements, such as what the rule says for a total of exactly 0, or for a null.",
    misconceptions: [
      {
        claim: 'More inputs always mean better coverage of the rule.',
        correction: 'Inputs from the same class exercise the same behaviour. Add inputs only when they belong to a class or boundary not yet tested.',
      },
      {
        claim: 'Invalid inputs do not need tests.',
        correction: 'They are classes with their own expected behaviour, and they are where many production errors appear.',
      },
    ],
    modelAnswer:
      "I partition the input by how the rule treats it: positive below 50, 50 to 199.99, 200 and above, and zero or negative as invalid. That gives four classes, so 10.00, 120.00, 350.00 and minus 5.00 is the smallest set that exercises each one. Then I would add boundary values around 50, 200 and 0, because that is where bugs cluster.",
    followUps: [
      {
        prompt: 'Which requirements question does writing the classes down raise about this rule?',
        difficulty: 'intermediate',
        keyPoints: [
          'What happens for exactly zero, null, or a total with more than two decimals',
          'Whether the invalid class has one error behaviour or several',
          'Currency and rounding of the totals at the thresholds',
        ],
      },
    ],
    prerequisites: ['Unit tests'],
    versions: [],
    references: [
      { title: 'ISTQB Certified Tester Foundation Level syllabus v4.0.1', url: 'https://istqb.org/wp-content/uploads/2024/11/ISTQB_CTFL_Syllabus_v4.0.1.pdf', kind: 'official', locator: 'Sections 4.2.1 Equivalence Partitioning and 4.2.2 Boundary Value Analysis' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Partition set and one-per-partition reasoning checked against ISTQB CTFL v4.0.1 4.2.1; the unique minimal set was verified by reading the rule. Treating invalid inputs as their own partition is ISTQB-consistent.', fingerprint: '8ca13a05b82c5128' },
  },
  {
    id: 'testing-strategy-011',
    tags: ['boundary-values', 'test-design', 'off-by-one'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Which inputs expose an off-by-one error in a threshold',
    prompt:
      "A shipping-fee function takes an order total in euros with two decimals. Totals of 0 or less are rejected, totals below 50.00 pay 4.90, totals from 50.00 up to and including 199.99 pay 2.90, and totals of 200.00 or more pay nothing.\n\nA developer wrote `if (total < 50.00)` correctly but wrote `if (total > 200.00)` for the free-shipping check. Which set of test inputs, chosen by boundary-value analysis, would expose this defect and also cover the other edges?",
    options: [
      {
        id: 'around-edges',
        text: '0.00, 0.01, 49.99, 50.00, 199.99, 200.00 and 200.01',
        rationale:
          'Correct. Boundary-value analysis tests each edge and its neighbours at the smallest step (0.01). The input 200.00 is the one that exposes the defect: the rule says 0.00 but the code charges 2.90. The values around 0 and 50 check the other edges.',
      },
      {
        id: 'middles',
        text: '25.00, 75.00, 125.00, 175.00, 250.00, 300.00 and 400.00',
        rationale:
          'Wrong. These are typical values inside each class, so they behave correctly with both the right and the wrong comparison. They cannot expose a mistake at an edge.',
      },
      {
        id: 'round-numbers',
        text: '1.00, 49.00, 51.00, 149.00, 199.00, 201.00 and 250.00',
        rationale:
          'Wrong. They are near the edges but not at the smallest step, so they never test 200.00 itself, and a wrong comparison at 200.00 passes unnoticed.',
      },
      {
        id: 'edges-only',
        text: '-1.00, 0.00, 50.00, 100.00, 200.00, 250.00 and 300.00',
        rationale:
          'Wrong. 200.00 does expose this defect, but nothing is tested just below the edges (49.99, 199.99), so a defect such as `total < 49.99` or `total <= 199.98` would pass, and the smallest positive total (0.01) is untested.',
      },
    ],
    answer: 'around-edges',
    explanation:
      "**Boundary value analysis** picks inputs on and next to the edges between classes, because defects cluster there: an off-by-one error such as `<` instead of `<=`, an exclusive instead of inclusive limit, or a wrong threshold. For each edge, test the last value of one class and the first value of the next, using the smallest step the type allows. With cents, that step is 0.01.\n\nHere the edges are at 0 (invalid to valid), 50.00 and 200.00. The code `total > 200.00` treats exactly 200.00 as paying a fee; the test at 200.00 expects 0.00 and fails. Typical values from the middle of each class pass with both versions, which is why boundaries are tested in addition to representatives from each class.",
    productionImplications:
      "Threshold bugs often cost money or customers: a discount that starts a cent late, a limit one over. Write the boundary tests as a table (a parameterized test) so that the rule's edges are documented in the suite, and when the threshold changes the table shows what to change.",
    misconceptions: [
      {
        claim: 'Testing the threshold value itself is enough.',
        correction: 'Test both sides: the value just below tells you which side the threshold belongs to.',
      },
      {
        claim: 'Values near the edge, such as one euro away, test the boundary.',
        correction: 'Use the smallest step of the type; a larger step can skip over the case where the comparison is wrong.',
      },
    ],
    modelAnswer:
      "I would test each edge and both neighbours at the smallest step: 0.00 and 0.01, 49.99 and 50.00, 199.99 and 200.00, plus 200.01. The input 200.00 exposes the defect, because the rule says the fee is zero at exactly 200 and the code charges 2.90. Values in the middle of each class would pass with both versions of the comparison, so they would never find it.",
    followUps: [
      {
        prompt: 'How would you write these boundary cases so the rule is easy to read and to change?',
        difficulty: 'intermediate',
        keyPoints: [
          'A parameterized test with a table of input and expected fee',
          'Name the edge in each row',
          'Derive the values from the threshold constants where it helps',
        ],
      },
    ],
    prerequisites: ['Equivalence partitioning'],
    versions: [],
    references: [
      { title: 'ISTQB Certified Tester Foundation Level syllabus v4.0.1', url: 'https://istqb.org/wp-content/uploads/2024/11/ISTQB_CTFL_Syllabus_v4.0.1.pdf', kind: 'official', locator: 'Sections 4.2.1 Equivalence Partitioning and 4.2.2 Boundary Value Analysis' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Boundary analysis checked against ISTQB CTFL v4.0.1 4.2.2 (two-value and three-value). Distractor rationale for the edges-only option corrected in review. The defect at 200.00 verified by reading the code.', fingerprint: '3957c740bcddf0ab' },
  },
  {
    id: 'testing-strategy-012',
    tags: ['end-to-end-tests', 'test-pyramid', 'test-levels', 'flaky-tests'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'What a few end-to-end tests are for',
    prompt:
      "A checkout service has fast unit tests for its pricing and discount rules and repository tests against a real PostgreSQL in a container. A teammate asks what end-to-end tests would add, and how many to write.\n\nWhich answer matches how end-to-end tests are best used?",
    options: [
      {
        id: 'wiring',
        text: 'A handful that drive the deployed system through the key journeys, such as signing in and placing an order, to show the assembled pieces work together.',
        rationale:
          'Correct. End-to-end tests are the only tests that exercise the whole deployed assembly, including configuration and wiring. They are also slow, flaky and hard to diagnose, so a few critical journeys is the right number.',
      },
      {
        id: 'all-rules',
        text: 'One for every discount rule and customer type, each driven through the browser, so that every rule is tested the way users actually meet it.',
        rationale:
          'Wrong. Rule logic is cheap to test at unit level in milliseconds with precise failures. Running every rule through the whole system multiplies runtime and flakiness for no extra information.',
      },
      {
        id: 'sql',
        text: 'Tests of every SQL query and mapping through the full deployment, because only the deployed system shows whether the queries are correct.',
        rationale:
          'Wrong. Repository tests against the real database already show that, in seconds and with the failing query in view.',
      },
      {
        id: 'replace',
        text: 'They replace the lower levels: if the journeys pass, the unit and repository tests are redundant and can be deleted.',
        rationale:
          'Wrong. A passing journey shows little about corner cases of each rule, and when it fails it does not say where. Removing the lower levels leaves a slow suite that diagnoses poorly.',
      },
    ],
    answer: 'wiring',
    explanation:
      "Tests differ in what they exercise and what they cost. A **unit test** runs one unit in isolation in milliseconds, so many can run on every change and each failure points to a small area. An **integration test** runs real collaborators such as a database or a message broker, and finds mismatches that doubles hide. An **end-to-end test** drives the whole deployed system, usually through its public interface.\n\nMoving up the levels increases realism, and also runtime, flakiness (more moving parts, timing, shared environments) and the difficulty of finding the cause. The test pyramid is the heuristic that follows: many unit tests, fewer integration tests, very few end-to-end tests. The few at the top answer a question nothing below can: is the assembled, configured system working for the critical journeys?",
    productionImplications:
      "Keep the end-to-end set small, stable and running against an environment the test controls, and use it as a smoke check after deployment. When one fails, the usual fix is to add a lower-level test that would have caught the same problem sooner, not another end-to-end test.",
    misconceptions: [
      {
        claim: 'End-to-end tests are the most valuable because they test the real system.',
        correction: 'They are the only tests of the assembled system and the most expensive and least stable. Most risks can be tested at a lower level with real dependencies under the test\'s control.',
      },
      {
        claim: 'A passing end-to-end test makes the lower-level tests redundant.',
        correction: 'It covers few paths and does not localize failures. The levels answer different questions.',
      },
    ],
    modelAnswer:
      "A handful of them, covering the critical journeys through the deployed system: sign in, place an order, see the confirmation. They are the only tests that prove the assembled and configured pieces work together. But they are slow, flaky and hard to diagnose, so rules and queries are tested lower down, where failures are fast and precise. When a journey fails, I add a lower-level test for the cause.",
    followUps: [
      {
        prompt: 'The end-to-end suite fails one run in five for unrelated reasons. What do you do?',
        difficulty: 'intermediate',
        keyPoints: [
          'Treat flakiness as a defect: quarantine, find the cause (timing, shared state, environment) and fix it',
          'Own the environment and data in the test run rather than sharing a staging environment',
          'Push the checks that do not need the whole system down to lower levels',
        ],
      },
    ],
    prerequisites: ['Unit tests', 'Integration tests'],
    versions: [],
    references: [
      { title: 'Martin Fowler (Ham Vocke): The Practical Test Pyramid', url: 'https://martinfowler.com/articles/practical-test-pyramid.html', kind: 'article' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Checked against the Fowler Practical Test Pyramid (few end-to-end tests for key journeys, flaky and slow, push tests down). Level definitions are common usage.', fingerprint: 'c77d88c22fffec27' },
  },
  {
    id: 'testing-strategy-013',
    tags: ['regression-tests', 'bug-fix', 'test-first'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'Protecting a bug fix against coming back',
    prompt:
      "A production bug: when an order is partly shipped, `RefundCalculator` refunds the shipping fee twice. You have found the cause. The team wants the bug fixed and kept from coming back.\n\nWhich sequence of work gives the best protection?",
    options: [
      {
        id: 'reproduce-first',
        text: 'Write a test with the failing order, watch it fail, fix the code, watch it pass, and keep the test.',
        rationale:
          'Correct. A test that has been seen to fail for the right reason, and pass after the fix, proves it detects this bug. Kept in the suite, it is a regression test that fails if the bug returns.',
      },
      {
        id: 'manual',
        text: 'Fix the code, verify the refund by hand in staging with a partly shipped order, and describe the check in the ticket for the record.',
        rationale:
          'Wrong. A manual check protects nothing once the ticket is closed; the next change can reintroduce the bug without anyone noticing.',
      },
      {
        id: 'after',
        text: 'Fix the code first, then write a test that covers the changed lines and passes.',
        rationale:
          'Wrong. A test written after the fix has never been seen to fail, so nothing shows that it would have caught the bug. It may only execute the lines without checking the amount refunded.',
      },
      {
        id: 'comment',
        text: 'Fix the code and add a comment above the changed lines explaining that shipping must be refunded once.',
        rationale:
          'Wrong. Comments are not executed. A later change can drop the rule while the comment stays, and nothing fails.',
      },
    ],
    answer: 'reproduce-first',
    explanation:
      "A **regression test** pins behaviour that once broke so that the suite fails if it breaks again. The most reliable way to write one for a bug is to reproduce first: write the smallest test that exhibits the wrong result, run it, and see it fail for the reason you expect. Then fix the code and see it pass.\n\nThe red step matters. A test that was never red may be passing for the wrong reason, for example because it asserts on the wrong thing or never reaches the faulty branch. Keep the test at the lowest level that can show the bug: here a unit test of `RefundCalculator` with a partly shipped order, with the refunded amounts asserted.",
    productionImplications:
      "A bug seen once tends to return, especially in code that nobody fully understands. Making a failing test a required part of every bug fix grows the suite exactly where the system has been fragile, and shows reviewers that the fix works.",
    misconceptions: [
      {
        claim: 'A test written after the fix is just as good.',
        correction: 'It is useful, but without having seen it fail you do not know it detects the bug. Reproduce first when you can.',
      },
      {
        claim: 'Regression tests belong only at the end-to-end level.',
        correction: 'Put them at the lowest level that can show the failure; that is cheaper, faster and more precise.',
      },
    ],
    modelAnswer:
      "I would write a test with the partly shipped order that reproduces the double refund, run it and see it fail, then fix RefundCalculator and see it go green, and keep the test. Seeing it fail first shows the test really detects this bug, and keeping it means the suite fails if someone reintroduces it. A manual check, a comment, or a test written afterwards that has never failed leaves no proof.",
    followUps: [
      {
        prompt: 'The bug was found in a large legacy class with no tests and you cannot reproduce it in a unit test. What now?',
        difficulty: 'intermediate',
        keyPoints: [
          'Find a seam: extract the calculation or inject the collaborator',
          'Write a characterization test around the existing behaviour first',
          'Fall back to a higher-level test if a seam is not yet possible, and note the debt',
        ],
      },
    ],
    prerequisites: ['Unit tests'],
    versions: [],
    references: [
      { title: 'Martin Fowler: Self Testing Code', url: 'https://martinfowler.com/bliki/SelfTestingCode.html', kind: 'article' },
    ],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['key', 'distractors', 'explanation', 'references', 'claims'], limitations: 'Test-first bug fix checked on Fowler Self Testing Code (write a test that exposes the bug) and the Practical Test Pyramid. The remark that a test written after the fix may pass for the wrong reason is reasoning.', fingerprint: '2d28c41589466cd1' },
  },
])
