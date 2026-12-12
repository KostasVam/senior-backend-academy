import { code, defineLessons } from '../define'

/**
 * Part 7D (P7D.2) lesson: writing tests, test doubles and deterministic fault injection. Its
 * practice is the test-writing Code Lab exercises in src/content/exercises/testing.ts. The
 * Python in the worked example was run with Python 3.11 on 2026-12-12 and the values shown
 * are the real ones.
 */
export default defineLessons([
  {
    id: 'testing-writing-tests-and-fault-injection',
    title: 'Writing tests: doubles, deterministic faults and what a suite proves',
    objectives: [
      { concept: 'test-levels', objective: 'tl-levels' },
      { concept: 'test-doubles', objective: 'td-roles' },
      { concept: 'test-doubles', objective: 'td-seams' },
      { concept: 'deterministic-tests', objective: 'det-fault-injection' },
      { concept: 'test-case-design', objective: 'tcd-write-suite' },
      { concept: 'test-coverage', objective: 'tcov-limits' },
      { concept: 'regression-tests', objective: 'reg-reproduce-first' },
    ],
    level: 3,
    prerequisites: ['retries-backoff', 'timeouts'],
    minutes: 90,
    segments: [
      {
        id: 'kinds-of-test',
        type: 'explanation',
        title: 'The kinds of test, and what each one proves',
        depths: {
          refresher: [
            '- **Unit test**: this piece of logic gives the right result for these inputs, with its collaborators replaced. Fast and precise; proves nothing about the real collaborators.',
            '- **Integration test**: this code works with a real database, broker or HTTP stack: mappings, queries, transactions, serialisation.',
            '- **Contract test**: provider and consumer agree on the interface, without deploying both.',
            '- **End-to-end test**: a user journey works through the deployed system. Realistic, slow, flaky, poor at locating a cause.',
            '- **Regression test**: a bug that once happened cannot come back unnoticed.',
            '- **Property test**: an invariant holds for many generated inputs, not only the ones somebody listed.',
            '- **Fault-injection test**: the code behaves as designed when a dependency fails: it times out, retries, falls back, propagates the right error and recovers.',
          ].join('\n'),
          foundational: [
            'A test proves one thing: that a stated behaviour holds under stated conditions. The kinds of test differ in **which conditions are real**. A unit test replaces collaborators, so it proves the logic and nothing about the database it never touched. An integration test runs the real database or HTTP stack, so it can show a wrong mapping or a query that only fails on real data, at the cost of speed. An end-to-end test runs everything and proves that one journey works, but when it fails it rarely tells you where.',
            '',
            'Some kinds are defined by **what they protect** rather than by their level. A regression test pins a bug that happened, so it cannot return unnoticed. A contract test pins an interface between teams. A property test pins an invariant over many generated inputs. A fault-injection test pins the behaviour under failure: a timeout, an error, a duplicate message. These can be written at any level, and most of them are cheapest as unit tests with a controllable double.',
            '',
            'The rule from the test pyramid still applies: test each risk at the lowest level that can fail for it. A rounding rule belongs in a unit test; a column mapping needs a real database; that the payment page reaches the payment provider needs one end-to-end check, not fifty.',
            '',
            '**Common misconceptions.** "Integration tests prove more, so they are always better" ignores that a slower, flakier test that cannot locate the cause is run less and trusted less. And "a green end-to-end test proves the parts" is false: it proves the one path it took.',
          ].join('\n'),
        },
        simplifications: [
          'Performance, security and exploratory testing are left out: this lesson is about tests you write as code.',
        ],
      },
      {
        id: 'seams-and-doubles',
        type: 'explanation',
        title: 'Seams and test doubles: fake, stub, mock and spy',
        depths: {
          refresher: [
            '- A **seam** is a place where a test can substitute behaviour without editing the code under test: a parameter, a constructor argument, an interface (a port).',
            '- **Stub**: returns canned answers. **Fake**: a working but simplified implementation (an in-memory repository, a scriptable client). **Spy**: records how it was called. **Mock**: is told in advance which calls to expect and fails the test otherwise. **Dummy**: fills a parameter that is never used.',
            '- The classicist style, as Martin Fowler describes it, prefers **state verification** (assert on results and resulting state) with real objects, fakes and stubs; the mockist style verifies **interactions** with mocks. Either way, verify interactions when the call itself is the behaviour.',
            '- Patching a module global works but couples the test to how the code imports its dependency; a seam in the signature does not.',
          ].join('\n'),
          foundational: [
            'Code is testable when a test can control what it depends on. The place where a test substitutes something is a **seam**. The simplest seams are in the signature: `fetch_with_retry(client, key, sleep)` takes the client and the sleep function as parameters, so a test can pass its own. A constructor argument or an interface the code depends on (a port, in ports-and-adapters terms) does the same for a class. Without a seam, a test must patch a module global or a class attribute, which depends on how the code imports its dependency and breaks when that changes.',
            '',
            'What the test passes in is a **test double**, named by its role. A **stub** answers with canned values: "the exchange rate is 1.08". A **fake** is a working, simplified implementation: an in-memory repository, or a client that plays back a scripted list of outcomes. A **spy** records what it received so the test can inspect it afterwards: the keys requested, the delays slept. A **mock** is set up with expectations of the calls it should receive and verifies them itself. A **dummy** just fills a parameter. One object can play several roles: the scripted client in the exercises is a fake that is also a spy.',
            '',
            'The choice matters for what the test can see. Asserting on the result and on state (the balance after a rejected transfer, the error that reached the caller) survives refactoring. Asserting that `get` was called exactly three times with exact arguments is right when the number of calls **is** the behaviour, as with retries, and wrong when it merely describes the current implementation. A test that mocks every collaborator and verifies every call proves that the code makes those calls, not that it works.',
            '',
            '**Common misconceptions.** "Mock" is not a synonym for every double; the distinction tells you whether the test verifies state or interactions. And "a fake is too much work" overlooks that a twenty-line fake replaces dozens of brittle per-test mock setups.',
          ].join('\n'),
        },
        simplifications: [
          'Mocking libraries (unittest.mock, Mockito) are not covered. The doubles here are written by hand, but the Code Lab grader does not check that: a `unittest.mock.Mock` with `side_effect` would pass the same exercise.',
        ],
      },
      {
        id: 'recall-doubles',
        type: 'recall',
        title: 'Recall: which double plays which role',
        item: { kind: 'question', id: 'testing-strategy-002' },
      },
      {
        id: 'deterministic-faults',
        type: 'explanation',
        title: 'Deterministic faults, timeouts and retries',
        depths: {
          refresher: [
            '- Test failure behaviour by **scripting** the failure in a fake: "the first call raises a timeout, the second returns a value". The same failure happens on every run.',
            '- A real flaky dependency, a random failure rate or a real network makes the test flaky and slow; it is chaos, not a test.',
            '- Inject **time**: pass `sleep` or a clock, and assert the delays instead of waiting for them.',
            '- A timeout is tested in two parts: the code reacts correctly when the dependency times out (the fake raises the timeout error), and the deadline is configured and measured against the injected clock.',
            '- For retries, assert the **number of calls**, the **delays**, which errors are **not** retried, and the **exact error** that reaches the caller when attempts run out.',
          ].join('\n'),
          foundational: [
            'Failure paths are where the bugs are, and they are hard to reach: a real dependency rarely fails on demand. The answer is to turn the failure into data. A **fault-injecting fake** plays back a script: each call takes the next outcome, raising it if it is an exception and returning it otherwise. The test decides that the first call times out, the second fails with a 503 and the third succeeds, and that happens on every run, on every machine, in microseconds.',
            '',
            'The tempting alternatives make tests **flaky**. A fake that fails 30% of the time at random passes or fails by chance. A test against a real server that is stopped halfway depends on timing. A test that waits for a real timeout takes seconds and still races with the scheduler. Non-determinism in a suite trains people to rerun red builds, which is how real failures get ignored.',
            '',
            '**Time** is a dependency like any other. Code that sleeps between retries should take the sleep function (or a clock) as a seam. The test passes a spy such as `sleeps.append`, so nothing waits and the delays become a list it can assert: `[0.1, 0.2]` proves exponential backoff, and the absence of a third entry proves there is no useless sleep after the last attempt.',
            '',
            '**Testing a timeout** has two halves. That the code **reacts** correctly when a call times out is tested by a fake that raises the timeout exception: does it retry, fall back, or propagate? That the timeout is **enforced** at the right deadline is tested against a fake clock that the test advances, or once at the integration level against a stub server configured to delay its response (WireMock can delay, drop and reset connections).',
            '',
            '**Testing retries** means asserting four things: the number of calls; the delays; that errors a retry cannot fix (a 404, a validation error) are **not** retried, because retrying them multiplies load on a dependency that is already in trouble; and that when attempts run out the caller receives the right error, not `None` and not an unrelated wrapper. The same scripting handles **duplicate delivery**: give a consumer the same message twice and assert that the effect happened once.',
          ].join('\n'),
          production: [
            'In a service, the same design gives you a fault-injection layer at every boundary. Unit tests script the client: timeouts, 503s with and without `Retry-After`, a 404, a response that arrives after the deadline. Integration tests point the real HTTP client at a stub server that delays responses, returns malformed or empty responses or resets the connection (WireMock offers these faults), which proves the client library configuration (connect and read timeouts, connection pool limits) that a fake cannot. Consumer tests redeliver the same message and assert idempotent processing.',
            '',
            'Retries at several layers multiply: three attempts at the edge, three in the service and three in the client is up to 27 calls to the dependency. A fault-injection test that counts calls end to end catches that before an incident does. Game days and chaos experiments in staging test the same behaviour against real infrastructure; they find what the model missed, but they are experiments, not a deterministic suite.',
          ].join('\n'),
        },
        simplifications: [
          'Jitter is left out of the examples: with jitter, inject the random source too, or assert a range instead of exact delays.',
          "asyncio is not used: `asyncio.run` is not available in the Code Lab's Pyodide, so the examples are synchronous.",
        ],
      },
      {
        id: 'fallback-example',
        type: 'worked-example',
        title: 'Worked example: timeouts, retries, fallback and recovery',
        problem:
          '`price(client, key, sleep, last_known, attempts=3)` asks a price service for a quote. A call that times out is retried with delays of 0.1 s and 0.2 s. After three timeouts it returns the last known price marked `stale`; when the service answers, it returns the price marked `fresh` and updates `last_known`. Write one deterministic test that proves the timeout handling, the retry count, the fallback and the recovery.',
        assumptions: [
          'Python 3.11. A timeout reaches `price` as a `TimeoutError` raised by `client.get`.',
          'The test may not use the network or really sleep.',
        ],
        steps: [
          {
            text: 'Find the seams: the client and the sleep function are both parameters, and the cache of last known prices is passed in.',
            why: 'Every dependency the test must control is already substitutable, so nothing needs to be patched.',
            code: {
              language: 'python',
              code: code`
                def price(client, key, sleep, last_known, attempts=3):
                    """A fresh price, or the last known one marked stale after \`attempts\` timeouts."""
                    for attempt in range(attempts):
                        try:
                            value = client.get(key)
                            last_known[key] = value
                            return value, 'fresh'
                        except TimeoutError:
                            if attempt < attempts - 1:
                                sleep(0.1 * 2 ** attempt)
                    return last_known[key], 'stale'
              `,
            },
          },
          {
            text: 'Write a fake client that plays back a script of outcomes and counts its calls.',
            why: 'The script makes the outage happen the same way on every run; the counter makes the client a spy as well, so the test can assert the number of attempts.',
            code: {
              language: 'python',
              code: code`
                class ScriptedClient:
                    """A fake price service: each call takes the next scripted outcome."""

                    def __init__(self, *outcomes):
                        self.outcomes = list(outcomes)
                        self.calls = 0

                    def get(self, key):
                        self.calls += 1
                        outcome = self.outcomes.pop(0)
                        if isinstance(outcome, BaseException):
                            raise outcome
                        return outcome
              `,
            },
          },
          {
            text: 'Script the outage, three timeouts, and decide what to assert after the call.',
            why: 'The outage is where the fallback, the retry count and the delays are all observable at once. Each assertion catches a different mistake: no fallback, a wrong number of attempts, a wrong backoff or a sleep after the last attempt.',
            learnerCompletes: true,
            state: "result ('1.0840', 'stale'); down.calls == 3; sleeps == [0.1, 0.2]",
          },
          {
            text: 'Script the recovery with a client that answers, and assert the fresh price and the updated cache.',
            why: 'Recovery is a behaviour of its own: a fallback that sticks after the dependency is back is an outage that never ends.',
            state: "result ('1.0842', 'fresh'); up.calls == 1; cache == {'EURUSD': '1.0842'}",
            code: {
              language: 'python',
              code: code`
                def test_falls_back_after_three_timeouts_then_recovers():
                    cache = {'EURUSD': '1.0840'}
                    sleeps = []
                    down = ScriptedClient(TimeoutError(), TimeoutError(), TimeoutError())
                    assert price(down, 'EURUSD', sleeps.append, cache) == ('1.0840', 'stale')
                    assert down.calls == 3
                    assert sleeps == [0.1, 0.2]
                    up = ScriptedClient('1.0842')
                    assert price(up, 'EURUSD', sleeps.append, cache) == ('1.0842', 'fresh')
                    assert up.calls == 1
                    assert cache == {'EURUSD': '1.0842'}
              `,
            },
          },
        ],
        result:
          "The test runs in well under a millisecond and gives the same result every time. During the outage `price` returned `('1.0840', 'stale')` after exactly 3 calls and slept `[0.1, 0.2]`; after recovery it returned `('1.0842', 'fresh')` after 1 call and updated the cache.",
        incorrectApproach: {
          approach:
            'Use a client that fails at random 50% of the time and run the test a few times, or point the test at a real price service and stop it halfway through.',
          whyItFails:
            'Whether three timeouts in a row happen is now a matter of chance or timing, so the test is flaky: it can pass without ever reaching the fallback and fail for reasons unrelated to the code. It also really waits, and it cannot assert exact call counts or delays.',
        },
        next: { kind: 'exercise', id: 'exercise-py-test-retry-fault-injection' },
      },
      {
        id: 'apply-fault-injection',
        type: 'application',
        title: 'Application: a fault-injecting fake for a retry policy',
        item: { kind: 'exercise', id: 'exercise-py-test-retry-fault-injection' },
      },
      {
        id: 'what-a-suite-proves',
        type: 'explanation',
        title: 'Catching planted faults, and why that does not prove a suite complete',
        depths: {
          refresher: [
            '- A suite is judged twice: it must **pass on correct code** (no false alarms) and **fail on wrong code**. A suite that always fails meets only the second condition.',
            '- **Mutation testing** automates the second check: it changes the code (`<` to `<=`, a constant, a removed call), runs the suite, and reports each change that no test notices as a **surviving mutant**.',
            '- A survivor usually means a missing boundary test or an assertion that checks too little.',
            '- Killing every planted fault proves the suite catches **those** faults. It does not prove the suite complete: other mistakes exist, and some mutants are equivalent to the original and cannot be killed.',
          ].join('\n'),
          foundational: [
            'How do you know a test suite is good? Coverage tells you which lines ran, not whether anything checked their result. A better question is: **would the suite notice if the code were wrong?** Mutation testing asks it mechanically. A tool such as PIT for Java or mutmut for Python makes small changes to the code, one at a time: a boundary operator, a negated condition, a removed call, a constant. It runs the suite against each **mutant**. A mutant that makes some test fail is killed; one that passes everything **survives**, and points at a gap: usually a missing boundary value or an assertion that checks too little.',
            '',
            'The test-writing exercises in the Code Lab work the same way with hand-picked faults. The grader runs your tests against a correct implementation, where every test must pass, and against each planted faulty implementation, where at least one test must fail. The first condition matters as much as the second: a suite that always fails "catches" every fault and is useless. Your module is loaded afresh for every implementation, so module-level state does not carry over between runs; state kept elsewhere (imported modules, builtins, shared classes) does, and a suite whose result on the correct implementation changes is rejected. The faults are visible to anyone who reads the exercise, and a test that recognises which implementation it was given (by its name, say) instead of checking behaviour would pass while testing nothing, as would a counter kept in `sys.modules`, `builtins`, an imported module or a shared class and tuned to the order in which the grader runs; the check is meant to catch honest mistakes, not to stop tampering.',
            '',
            'Catching every planted fault is evidence, not proof. The faults are a sample of plausible mistakes, and a suite tuned to them can still miss another. Mutation tools report the same limit in their own way: some mutants are **equivalent** to the original (they change the code but not its behaviour) and can never be killed, and a high mutation score on trivial code says little. Use surviving faults to find the next test to write, not as a number to maximise.',
            '',
            '**Common misconceptions.** "All planted faults are caught, so the suite is complete" confuses a sample with the population. "100% coverage means mutants will be killed" is false whenever covered code is not asserted on. And "a test that fails is a good test" forgets that it must also pass on correct code.',
          ].join('\n'),
        },
        simplifications: [
          'Mutation operators, mutation score and incremental mutation analysis are described only in outline.',
        ],
      },
      {
        id: 'apply-boundaries',
        type: 'application',
        title: 'Application: tests for the boundaries of a rule',
        item: { kind: 'exercise', id: 'exercise-py-test-discount-tiers' },
      },
      {
        id: 'apply-invariant',
        type: 'application',
        title: 'Application: tests for a business invariant',
        item: { kind: 'exercise', id: 'exercise-py-test-ledger-invariant' },
      },
      {
        id: 'apply-faulty-implementations',
        type: 'application',
        title: 'Application: tests that tell implementations apart',
        item: { kind: 'exercise', id: 'exercise-py-test-dedupe-faults' },
      },
      {
        id: 'apply-regression',
        type: 'application',
        title: 'Application: regression tests for a reported bug',
        item: { kind: 'exercise', id: 'exercise-py-test-split-regression' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Each kind of test proves one thing under stated conditions; test each risk at the lowest level that can fail for it.',
          'Put dependencies behind seams (parameters, constructor arguments, ports) and pass a fake, stub or spy instead of patching globals.',
          'Script failures in a fake so they happen identically on every run; inject sleep or a clock instead of waiting.',
          'For retries, assert the call count, the delays, which errors are not retried, and the exact error the caller receives.',
          'A good suite passes on correct code and fails on wrong code; surviving faults show the next test to write.',
          'Catching every planted fault or mutant is evidence about those faults only, not proof that the suite is complete.',
        ],
      },
    ],
    completion: {
      attempt: [
        'recall-doubles',
        'apply-fault-injection',
        'apply-boundaries',
        'apply-invariant',
        'apply-faulty-implementations',
        'apply-regression',
      ],
    },
    resources: [
      { kind: 'primer', id: 'testing/strategy-design' },
      { kind: 'primer', id: 'testing/async-reliability' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against Meszaros (xUnit Test Patterns), Fowler (Mocks Aren\'t Stubs, Test Double), the WireMock fault docs and mutation-testing sources; the worked example was run on Python 3.11. Findings applied and re-reviewed. No human review.',
      fingerprint: 'e279c843eba019c3',
    },
  },
])
