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
])
