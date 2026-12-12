import { defineLessons } from '../define'

/**
 * Two skills that sit at the edges of concurrent code: proving a race exists with a test that
 * fails every time, and stopping concurrent work cleanly within a deadline. The Java output in
 * the shutdown example was produced on JDK 21 (docs/verification/part7d/).
 */
export default defineLessons([
  {
    id: 'concurrency-testing-and-cancellation',
    title: 'Testing concurrent code and stopping it cleanly',
    objectives: [
      { concept: 'shared-mutable-state', objective: 'shared-state-race-recognition' },
      { concept: 'shared-mutable-state', objective: 'race-deterministic-test' },
      { concept: 'executors-thread-pools', objective: 'ex-shutdown-cancel' },
    ],
    level: 3,
    prerequisites: ['thread', 'synchronization'],
    minutes: 55,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['thread', 'synchronization'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: spotting shared state',
        items: [{ kind: 'question', id: 'concurrency-jmm-007' }],
      },
      {
        id: 'testing-explained',
        type: 'explanation',
        title: 'Three kinds of evidence: an interleaving, a stress test, a proof',
        depths: {
          refresher: [
            '- A **reproducible interleaving** forces one specific order of steps. If that order breaks the invariant, the test fails on every run. It proves the bug exists; it says nothing about other orders.',
            '- A **stress test** runs many threads many times and hopes the scheduler produces a bad order. A failure proves a bug; a pass proves little, because the bad order may be rare on this machine.',
            '- A **proof** covers every order: an argument from happens-before rules and lock discipline, or a tool that explores all interleavings of a small model.',
            '- Assert the **invariant** (two increments give 2), not the steps a particular implementation takes.',
            '- Never use `sleep` to create an order. Use latches, barriers or a scripted scheduler.',
          ].join('\n'),
          foundational: [
            'A race is a bug that needs one particular order of steps. Two increments of a counter lose an update only if both threads read the old value before either writes the new one. Most runs do not produce that order, so most runs pass.',
            '',
            'There are three ways to gain confidence, and they give different evidence:',
            '',
            '- **A reproducible interleaving.** You decide the order. In Java you hold one thread between its read and its write with a latch or a barrier, let the other thread run, then release the first. In a test harness you can also write the threads so that each step is explicit and a scheduler you control runs them in a given order. The test fails on every run, which makes the bug easy to show, debug and keep fixed. But it checks only the orders you thought of.',
            '- **A stress test.** Start many threads at the same moment behind one start latch, repeat thousands of times, and check the invariant after each round. It finds orders you did not think of, but only with some probability, which depends on the machine, the JIT and the load. A failing run is real evidence; a passing run is weak evidence. On one machine with six logical CPUs and JDK 21, runs of 2,000 trials found between 0 and 2 lost updates with one or a hundred increments per thread, and between 0 and 13 with ten thousand; many runs found none, although the race is there every time. The counts change from run to run, and no number of passing runs is a proof.',
            '- **A proof.** Every order is covered, either by reasoning (every access to the counter holds the same lock, so the read-add-write cannot interleave) or by a tool that explores the interleavings of a small model exhaustively.',
            '',
            'Two habits make any of these tests honest. Assert the property every correct implementation guarantees, not the trace of one implementation. And never use `sleep` to order threads: a sleep makes an order likely on a quiet machine and unlikely on a loaded one, which is how flaky tests are made.',
          ].join('\n'),
          mechanism: [
            '**Forcing an order in Java.** Give the code under test a hook between its read and its write (a test subclass, an injected callback or a test-only latch). Thread A runs until the hook and waits on a `CountDownLatch`; thread B runs to completion; the test counts the latch down and joins A. The happens-before edges of `countDown` and `await` make the order certain, not likely.',
            '',
            '**A scripted scheduler.** If each thread is written as a sequence of steps, for example a Python generator that yields at every point where another thread may run, a scheduler can run them in an order given as data: `a, b, a, b`. A lock becomes a step that yields `blocked` until the lock is free. This removes the operating system scheduler from the test entirely; Java tools such as Lincheck and model checkers apply the same idea to real code.',
            '',
            '**Stress tests done well.** Start all threads behind one latch so they really overlap; run many short rounds rather than one long one; check the invariant after each round; record the seed or round number of a failure. Tools such as jcstress (OpenJDK) run small concurrent actors millions of times under different JIT modes and report every observed outcome, including outcomes that are allowed by the Java Memory Model but rare on x86.',
            '',
            '**Proof.** For lock-based code the argument is: name the state, name the lock that guards it, show that every access holds that lock. For lock-free publication it is a happens-before chain. Model checkers (for example TLA+ on a design, or exhaustive interleaving tools on code) cover every order of a bounded model.',
          ].join('\n'),
          production: [
            '- **Write the deterministic test first** when you fix a race: it fails before the fix, passes after, and keeps the bug from returning.',
            '- **Keep stress tests,** but read their passes as weak evidence. Run them on CI machines with several cores and repeat them; a race that fails once in 10,000 rounds is still a race.',
            '- **Treat a flaky concurrency test as a bug report,** not noise. Capture a thread dump on timeout so a hang can be diagnosed.',
            '- **Put a timeout on every concurrent test** so that a deadlock fails the test instead of hanging the build.',
            '- **Review by argument.** A code review question for shared state is "which lock or edge makes this safe?", because the test suite cannot answer it.',
          ].join('\n'),
        },
        simplifications: [
          'Lincheck, jcstress and model checkers are named, not taught.',
          'Fault injection for rejection and timeouts is covered only through the shutdown example below.',
        ],
      },
      {
        id: 'evidence-table',
        type: 'diagram',
        title: 'What each kind of evidence can and cannot show',
        purpose: 'Notice the asymmetry: every kind can show that a bug exists, only a proof can show that none does.',
        exhibit: {
          id: 'evidence-kinds',
          kind: 'table',
          title: 'Evidence about a race, by kind',
          columns: ['Kind', 'Fails on a racy counter', 'A pass means', 'Typical tools'],
          rows: [
            ['Reproducible interleaving', 'Every run, for the order you scripted', 'This order is safe; others are unchecked', 'Latches, barriers, a scripted scheduler, Lincheck'],
            ['Stress test', 'Some runs, depending on machine and load', 'No bad order happened to occur', 'Start latch plus many rounds, jcstress'],
            ['Proof', 'Not a run: the argument fails', 'No order breaks the invariant, within the model', 'Lock discipline argument, happens-before chain, model checker'],
          ],
          caption: 'Use all three: the interleaving to show and keep a known bug fixed, the stress test to look for unknown orders, the argument to claim correctness.',
        },
        alt: 'A table with three rows. A reproducible interleaving fails on every run for the scripted order; a pass means only that order is safe; tools are latches, barriers, a scripted scheduler and Lincheck. A stress test fails on some runs depending on the machine and load; a pass means no bad order happened to occur; tools are a start latch with many rounds and jcstress. A proof is not a run; a pass means no order breaks the invariant within the model; tools are a lock discipline argument, a happens-before chain and a model checker.',
      },
      {
        id: 'worked-scripted-race',
        type: 'worked-example',
        title: 'Worked example: turning a flaky race into a test that always fails',
        problem:
          'A counter\'s `increment()` reads `value`, then writes `value + 1`. A stress test with two threads fails rarely. Write a test that fails on every run while the bug exists and passes once the counter is fixed, in a harness where each thread is a Python generator that yields at every point where another thread may run.',
        assumptions: [
          'The harness provides `run_schedule(threads, schedule)`, which advances the named generator one step per schedule entry and then runs the unfinished threads one at a time, so it never interleaves them on its own.',
          'The racy counter yields once, between its read and its write.',
          'The fixed counter holds a lock (a step that yields `blocked` while another thread holds it) around the read and the write.',
        ],
        steps: [
          {
            text: 'Name the invariant: after two increments from 0, `value` is 2.',
            why: 'The test must check what every correct implementation guarantees, not how one implementation gets there.',
          },
          {
            text: 'Find the order that breaks it: both threads read before either writes. With one yield between read and write, that is the schedule `a, b, a, b`.',
            why: 'A race is one specific order; the test has to produce exactly that order.',
            state: 'a reads 0 · b reads 0 · a writes 1 · b writes 1 → value 1',
          },
          {
            text: 'Write the test: create the counter, two generator threads, run the schedule, assert the invariant.',
            why: 'Running the schedule from data makes the order certain on every run, with no dependence on timing.',
            code: {
              language: 'python',
              code: [
                'def test_two_increments(counter_class):',
                '    counter = counter_class()',
                "    threads = {'a': counter.increment(), 'b': counter.increment()}",
                "    run_schedule(threads, ['a', 'b', 'a', 'b'])",
                "    assert counter.value == 2, f'two increments left {counter.value}'",
              ].join('\n'),
            },
          },
          {
            text: 'Check it against the fixed counter. What does thread b do at its first step, while a holds the lock?',
            why: 'A test is only useful if it passes on correct code; otherwise it cannot tell fixed from broken.',
            learnerCompletes: true,
            state: 'b yields "blocked" until a releases the lock; then b reads 1 and writes 2, so the assertion holds.',
          },
        ],
        result:
          'The test fails on the racy counter on every run and passes on the locked one. It proves that the race exists and that the fix removes this order. It does not prove that no other order breaks the code; that needs the lock-discipline argument or exhaustive exploration.',
        incorrectApproach: {
          approach: 'Run the two increments with `time.sleep(0.01)` between the threads so that they "overlap", and assert the value.',
          whyItFails:
            'A sleep does not produce the read-read-write-write order; it only shifts when each thread runs. Here the threads run one after the other, so the racy counter ends at 2 and the test passes. With real threads the outcome would depend on load, which is the flakiness the test was meant to remove.',
        },
        next: { kind: 'exercise', id: 'exercise-py-scripted-interleaving' },
      },
      {
        id: 'cancellation-explained',
        type: 'explanation',
        title: 'Cancellation and shutdown: interruption, drains and deadlines',
        depths: {
          refresher: [
            '- **Cancellation is cooperative.** In Java, `Thread.interrupt()` sets a flag or makes `sleep`, `wait`, `join` and interruptible I/O throw. Code that never checks keeps running.',
            '- Catch `InterruptedException`, clean up, and rethrow it or restore the flag with `Thread.currentThread().interrupt()`.',
            '- `shutdown()` refuses new tasks and still runs queued ones. `shutdownNow()` returns the tasks that never started and interrupts the running ones. `awaitTermination(t)` waits at most `t` and returns whether the pool terminated.',
            '- Stop in the direction work flows: intake, then the pool, then the clients the tasks use.',
            '- A **deadline budget** is the time left; pass it down as timeouts and stop starting new work when it is spent.',
            '- **asyncio** is cooperative too: `Task.cancel()` delivers `CancelledError` at the next `await`.',
          ].join('\n'),
          foundational: [
            'Stopping concurrent work is harder than starting it. A thread cannot be killed safely from outside, because it might hold a lock or have half-written a record. So every platform uses **cooperative cancellation**: one party asks, the running code notices at a safe point, cleans up and stops.',
            '',
            'A service needs this in two situations:',
            '',
            '- **A request is abandoned.** The caller timed out, or one of three parallel calls failed and the other two results are useless. The siblings should stop, release their connections and not waste capacity.',
            '- **The process is stopping.** The platform sends a termination signal and gives the process a grace period. Work in progress should finish or be handed back so that it is redone elsewhere, and nothing should be left half-written.',
            '',
            'Both come down to three questions: how does running code learn it should stop, how long do we wait, and what happens to work that did not finish? A **deadline** answers the second: instead of fixed timeouts at each layer, the request carries the time it has left, and each call uses at most that.',
          ].join('\n'),
          mechanism: [
            '**Java interruption.** `Thread.interrupt()` (Java SE 21) makes a thread blocked in `Object.wait`, `Thread.join` or `Thread.sleep` clear its interrupt status and throw `InterruptedException`; a thread blocked on an `InterruptibleChannel` gets the channel closed and a `ClosedByInterruptException`; a thread blocked in a `Selector` returns from the selection with the status set; otherwise only the status is set. `isInterrupted()` reads the flag; the static `Thread.interrupted()` reads and clears it. A task that catches the exception and cannot rethrow it calls `Thread.currentThread().interrupt()` so that its caller, often the pool, still sees the request.',
            '',
            '**Cancelling a task.** `Future.cancel(true)` interrupts the thread running the task. A request that fans out to several tasks cancels the siblings when one fails or when the deadline passes.',
            '',
            '**Executor shutdown** (ExecutorService, Java SE 21): `shutdown()` starts an orderly shutdown in which previously submitted tasks run and new ones are rejected; it does not wait. `shutdownNow()` attempts to stop running tasks, halts waiting ones and returns them; typical implementations interrupt, so a task that ignores interrupts may never stop. `awaitTermination(timeout, unit)` returns `true` if the pool terminated and `false` if the timeout passed. The documented pattern is `shutdown`, `awaitTermination`, then `shutdownNow` and a second bounded `awaitTermination`. `close()` (Java 19+) waits without a timeout.',
            '',
            '**In-flight work.** Running tasks either finish within the drain budget or are interrupted. Queued tasks run under `shutdown` and are returned unstarted by `shutdownNow`. Whatever did not finish must be safe to redo: keep the work unacknowledged until it is done and make it idempotent.',
            '',
            '**asyncio contrast.** `Task.cancel()` arranges for `CancelledError` to be thrown into the coroutine at its next suspension, so cancellation can land at any `await`, not only in blocking calls. `CancelledError` derives from `BaseException`; clean up in `finally` and re-raise it, because `asyncio.timeout` and `TaskGroup` are built on cancellation and break if it is swallowed. A `TaskGroup` cancels the remaining tasks when one fails and waits for them, which is the structured form of "cancel the siblings and wait". `gather` without `return_exceptions` propagates the first error but leaves the others running. Code that blocks the thread or computes without awaiting cannot be cancelled, like Java code that never checks its interrupt flag.',
          ].join('\n'),
          production: [
            '- **Budget the grace period explicitly**: a few seconds to stop intake, most of the time to drain, a short forced step, and a margin before the hard kill.',
            '- **Propagate the remaining time** into HTTP and database timeouts, and do not start retries once shutdown has begun.',
            '- **Never acknowledge before completion.** Redelivery plus idempotency turns a forced stop into repeated work instead of lost or duplicated effects.',
            '- **Blocking calls that ignore interruption** (many socket reads) need their own timeouts; interruption will not end them.',
            '- **Log each phase** of shutdown with counts and durations, so that hitting the hard kill is visible.',
          ].join('\n'),
        },
        simplifications: [
          'Structured concurrency (StructuredTaskScope) is a preview API in Java 21 and is left out.',
          'Signal handling at the process level is covered in the operating-systems lesson, not here.',
        ],
      },
      {
        id: 'worked-shutdown-deadline',
        type: 'worked-example',
        title: 'Worked example: a request with a deadline, then a pool that drains',
        problem:
          'A request has a 300 ms budget and fans out to three calls on a pool: `price` (100 ms), `stock` (fails after 50 ms) and `rates` (2 s). Later the service shuts down a pool of two threads holding `flush` (200 ms) and `stubborn` (1.2 s, swallows interrupts) with `rebuild` (300 ms) and `audit` (100 ms) queued. Show what each step does. The output below was produced by `docs/verification/part7d/ShutdownDeadlineDemo.java` on JDK 21.',
        assumptions: [
          'Each call stands for a blocking call that responds to interruption (it sleeps).',
          'Times have margins of at least 50 ms; output was identical over three runs.',
          'Fictional service names.',
        ],
        steps: [
          {
            text: 'Submit the three calls through an `ExecutorCompletionService` and wait for each result with `poll(remaining)`, where `remaining` is the deadline minus now.',
            why: 'The deadline is one budget for the whole request; each wait uses only what is left of it.',
            code: {
              language: 'java',
              code: [
                'long deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(300);',
                'for (int i = 0; i < calls.size(); i++) {',
                '    long remaining = deadline - System.nanoTime();',
                '    Future<String> next = done.poll(Math.max(0, remaining), TimeUnit.NANOSECONDS);',
                '    if (next == null) break;          // deadline exceeded',
                '    results.add(next.get());          // throws ExecutionException if the call failed',
                '}',
              ].join('\n'),
            },
          },
          {
            text: '`stock` fails at 50 ms. In `finally`, call `cancel(true)` on every future: the two still running are interrupted, catch `InterruptedException`, release their connection and restore the flag.',
            why: 'Their results are useless once the request has failed; interrupting them frees threads and connections at once instead of after 2 s.',
            state: 'part 1: failed: stock failed; results []; cancelled 2 · price and rates: interrupted, gave its connection back',
          },
          {
            text: 'Run the request again with nothing failing: `price` and `stock` finish, `rates` does not by 300 ms, `poll` returns null, and only `rates` is cancelled.',
            why: 'A deadline is a failure mode of its own: partial results and one cancelled sibling.',
            state: 'part 2: deadline of 300 ms exceeded; results [price, stock]; cancelled 1',
          },
          {
            text: 'Shut the second pool down: `shutdown()`, then `awaitTermination(250 ms)`. A submit after `shutdown` is rejected. `flush` finishes and the queued `rebuild` starts, so queued work still runs.',
            why: 'The orderly phase gives in-flight and queued work the chance to finish without interruption.',
            state: 'submit after shutdown -> RejectedExecutionException · awaitTermination(250 ms) -> false',
          },
          {
            text: 'The pool did not terminate, so call `shutdownNow()` and `awaitTermination(300 ms)`. What does `shutdownNow` return, what happens to `rebuild` and `stubborn`, and why does the second wait also return false?',
            why: 'The forced step has limits; knowing them is what lets you set the budget and decide what must be idempotent.',
            learnerCompletes: true,
            state:
              'shutdownNow returned 1 task (audit, never started) · rebuild was interrupted and cleaned up · stubborn swallowed the interrupt and ran on, so awaitTermination(300 ms) -> false; the pool terminated after about 1200 ms',
          },
        ],
        result:
          'A deadline turns into `poll(remaining)` and `cancel(true)` on the siblings; shutdown is intake stopped, a bounded drain, a forced interrupt with a second bounded wait, and a report of what is left. Interruption stops only code that cooperates: `stubborn` ignored it and held the pool for 1.2 s. In asyncio the failing request of part 1 would be a `TaskGroup` inside `asyncio.timeout(0.3)`: the failure cancels the siblings at their next `await` and the group waits for their cleanup. That form loses part 2\'s partial results, because the timeout cancels the whole group; to keep them, use per-task timeouts or `asyncio.wait(tasks, timeout=0.3)` and cancel the tasks still pending.',
        incorrectApproach: {
          approach: 'On SIGTERM call `shutdownNow()` immediately, then `awaitTermination` with no practical limit, and acknowledge messages when a job starts.',
          whyItFails:
            'Running jobs are interrupted without a chance to finish, queued jobs are dropped, a job that ignores interrupts blocks the wait until the platform kills the process anyway, and messages acknowledged at the start are lost for any job that did not finish.',
        },
        next: { kind: 'question', id: 'concurrency-executors-041' },
      },
      {
        id: 'apply-shutdown',
        type: 'application',
        title: 'Application: a shutdown that hangs',
        item: { kind: 'question', id: 'concurrency-executors-040' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'A scripted interleaving makes a race fail on every run; a stress test fails only sometimes; only an argument or exhaustive exploration shows that no order breaks the invariant.',
          'Assert the invariant, not the trace, and never order threads with sleep.',
          'Cancellation is cooperative: interruption (Java) or CancelledError at an await (asyncio). Clean up in finally and keep the cancellation visible: restore the flag, re-raise the error.',
          'shutdown runs queued work and refuses new work; shutdownNow returns unstarted tasks and interrupts running ones; awaitTermination is always bounded.',
          'Stop intake, drain, force, then close clients; split the grace period into budgets and make unfinished work safe to redo.',
        ],
      },
    ],
    completion: { attempt: ['quick-check', 'apply-shutdown'] },
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against the Java SE 21 API and JLS 17.4, the Python asyncio docs, and Lamport 1978 and Mattern; the Java demos were re-run on JDK 21. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '19b06b7d3dd67216',
    },
  },
])
