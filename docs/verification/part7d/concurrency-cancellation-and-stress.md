# P7D.3: cancellation, shutdown and stress-test runs

Run on 2026-12-12 with Eclipse Temurin 21.0.5+11 (`C:/Program Files/Eclipse Adoptium/jdk-21.0.5.11-hotspot`), Windows 11, 6 logical CPUs.

## ShutdownDeadlineDemo.java

Supports the worked example `worked-shutdown-deadline` in the lesson
`concurrency-testing-and-cancellation` and the question `concurrency-executors-041`.

```
javac ShutdownDeadlineDemo.java && java ShutdownDeadlineDemo
```

Three runs produced identical output. Task threads record events; `main` prints them sorted,
so the order of two threads interrupted at the same moment does not change the output.

```
part 1: failed: stock failed; results []; cancelled 2
  part 1 event: price: interrupted, gave its connection back
  part 1 event: rates: interrupted, gave its connection back
part 2: deadline of 300 ms exceeded; results [price, stock]; cancelled 1
  part 2 event: price: completed
  part 2 event: rates: interrupted, gave its connection back
  part 2 event: stock: completed
part 3: shutdown() called; queued work still runs, new work is refused
part 3: submit after shutdown -> RejectedExecutionException
part 3: awaitTermination(250 ms) -> false
part 3: shutdownNow() returned 1 task(s) that never started
part 3: awaitTermination(300 ms) after shutdownNow -> false
part 3: terminated eventually -> true, after about 1200 ms
  part 3 event: flush: completed
  part 3 event: rebuild: interrupted, gave its connection back
  part 3 event: stubborn: completed
  part 3 event: stubborn: swallowed the interrupt and kept going
```

What the output confirms:

- `Future.cancel(true)` interrupts running siblings; a task blocked in `Thread.sleep` receives
  `InterruptedException` and runs its cleanup (parts 1 and 2).
- `shutdown()` refuses new work (`RejectedExecutionException`) but runs queued work: `rebuild`
  was queued and started after `flush` finished (part 3).
- `shutdownNow()` returned the one task that had not started (`audit`) and interrupted the
  running ones. `rebuild` stopped; `stubborn`, which swallows the interrupt, ran to its end, so
  the second `awaitTermination` returned `false` and the pool terminated only after about 1.2 s.

The timings use margins of at least 50 ms. A heavily loaded machine could change part 2 (a
call finishing after the budget) or part 3 (`rebuild` not yet started at 250 ms).

## RacyStress.java

Supports the lesson's claim that a stress test of a racy counter fails only on some runs.
Each trial starts two threads behind one `CountDownLatch`; each adds `perThread` to a plain
`long`. 2,000 trials per row. Lost-update counts (trials out of 2,000) from eleven runs on the
same machine and JDK:

| Runs | 1 increment | 100 increments | 10,000 increments |
| --- | --- | --- | --- |
| Author, first 3 runs | 0, 0, 0 | 0, 0, 0 | 2, 1, 0 |
| Author, 5 re-runs after review | 0, 0, 0, 0, 0 | 0, 0, 0, 0, 0 | 1, 0, 4, 3, 0 |
| Independent reviewer, 3 runs | 2, 0, 1 | 1, 0, 1 | 7, 4, 13 |

The counts vary from run to run and between sessions. The race is real in every row, and
lost updates do occur with one or a hundred increments per thread (the reviewer saw them),
but most runs of those rows found none, and some runs of the largest row found none either.
The JIT compiler may also keep `hits` in a register for the whole loop, which changes the race
window again. This is the point the lesson makes: no stress result is a proof, a passing run is
weak evidence, and a failing run is hard to reproduce. An earlier version of the lesson said
that every trial with one or a hundred increments passed; that did not reproduce and was
corrected. The scripted schedule in `exercise-py-scripted-interleaving` fails on
every run.

## SafePublication.java

Model-answer code for `concurrency-jmm-041`: an immutable `Settings` (final fields,
`Map.copyOf`) published through a `volatile` field, with four reader threads checking that
the map's `version` entry matches the object's `version` field while 200,000 versions are
published. The exhibit of the question (the racy `SettingsHolder`) was also compiled with `javac`.

```
published 200000 versions; last version read back: 200000
reader checks: more than 0, violations: 0
```

A run without violations supports the design but does not prove it; the question's
happens-before argument (JLS 17.4.5 and 17.5) is the proof. The racy version was not
stress-tested: on x86 it is not expected to show the failure.

## Python exercises

`npm run content:exercises -- --only <id>` on 2026-12-12 (Pyodide, the Code Lab engine):

```
ok    exercise-py-scripted-interleaving  (6 cases, 5 negative(s))
ok    exercise-py-asyncio-fetch-all  (7 cases, 7 negative(s))
ok    exercise-py-vector-clocks  (15 cases, 6 negative(s))
```

After the review fixes (2026-12-12):

```
ok    exercise-py-scripted-interleaving  (6 cases, 6 negative(s))
ok    exercise-py-asyncio-fetch-all  (8 cases, 8 negative(s))
ok    exercise-py-vector-clocks  (19 cases, 9 negative(s))
```

After the re-review (A6), the exact `cancelled_tasks == 2` case was replaced by a `swallowed`
metric, `t.cancelling() and not t.cancelled()` over every task the run creates, expected 0 in a
deadline scenario and in a failure scenario. It does not depend on how many tasks a correct
solution creates:

```
ok    exercise-py-asyncio-fetch-all  (9 cases, 8 negative(s))
```

Runtime note: `asyncio.run` does not work on Pyodide's default loop, and Pyodide registers its
browser loop as the running loop. The asyncio exercise defines `VirtualTimeLoop`, a subclass of
`asyncio.BaseEventLoop` whose selector advances a numeric clock to the next timer, and
`run_virtual`, which clears the running loop for the duration of the run and restores it in
`finally`. This relies on CPython internals, not documented API: `BaseEventLoop` calling
`self._selector.select()`, the hooks `_process_events` and `_write_to_self`, and the private
`asyncio.events._get_running_loop` / `_set_running_loop`. Re-run `npm run content:exercises` and
a browser check after every Pyodide upgrade.

Browser check, recorded from the independent reviewer (not run by the author): the reference
solution of `exercise-py-asyncio-fetch-all` submitted in the Code Lab of a production build
passed 7 of 7 cases in Edge 158 and in Firefox 159 (Python 3.14.2), with no console errors.
That run predates the eighth case added after the review. The reviewer also confirmed that
`asyncio.run` inside a submission fails in both browsers.

Browser check by the author, 2026-12-12, after the A6 fix: production build (`vite build` into
the scratchpad, `vite preview` on port 4181), Playwright library, a throwaway script outside
`tests/`. The reference solution submitted in the Code Lab:

| Browser | Result | Console errors |
| --- | --- | --- |
| Edge 158 (msedge channel, headless) | All cases: 9 of 9 passed, "Solved on the first submit" | none |
| Firefox 159 (headless) | All cases: 9 of 9 passed, "Solved on the first submit" | none |

Safari/WebKit was not checked.
