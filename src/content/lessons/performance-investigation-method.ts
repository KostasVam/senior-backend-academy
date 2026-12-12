import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'performance-investigation-method',
    title: 'Performance investigation: a method, and benchmarks you can trust',
    objectives: [
      { concept: 'performance-investigation', objective: 'pi-method' },
      { concept: 'performance-investigation', objective: 'pi-benchmark' },
    ],
    level: 3,
    prerequisites: ['java-compilation-and-class-loading', 'latency-throughput'],
    minutes: 60,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['java-compilation-and-class-loading', 'latency-throughput'],
      },
      {
        id: 'the-method',
        type: 'explanation',
        title: 'The method: from a goal to a verified change',
        depths: {
          refresher: [
            '1. **Goal**: a number for a workload, such as "p99 below 250 ms at 600 req/s for checkout".',
            '2. **Workload**: what is sent, how fast, with which data; open (fixed arrival rate) or closed (fixed number of users).',
            '3. **Baseline**: measure the current system with that workload before changing anything.',
            '4. **Find the limit**: for every resource, utilization, saturation and errors (the USE method); a queue that grows marks the limit.',
            '5. **Hypothesis, one change, re-measure** with the same workload. Report percentiles, not means, with their spread.',
            '6. **Expect the bottleneck to move.** Removing one limit exposes the next; start again from step 4.',
          ].join('\n'),
          foundational: [
            'Performance work goes wrong in a predictable way: someone has an idea, makes several changes at once, runs a quick test and declares victory. The result cannot be reproduced and nobody knows which change mattered. A method prevents that. It is the scientific method applied to a system.',
            '',
            '**Start with a goal and a workload.** "Make it faster" cannot be finished. "p99 below 250 ms at 600 requests per second for checkout, with production-like data" can. The workload is part of the goal: the same service can meet the target at 400 req/s and fail it at 600, or pass with one cached product and fail with a realistic catalogue. Say whether the load is **open** (requests arrive at a fixed rate whatever the response time, like real users) or **closed** (a fixed number of users who each wait for a response before sending again). Closed tests slow down when the system slows down, so they hide the problem they should reveal.',
            '',
            '**Measure distributions.** Latency is a distribution with a long tail. A mean of 100 ms is compatible with 1 percent of requests taking 5 seconds, and when a page needs many backend calls, the tail of each backend becomes the typical experience of the page. Report percentiles such as p50, p99 and p99.9 from histograms, and never average percentiles across machines or intervals.',
            '',
            '**Find the limit before changing anything.** For each resource (CPU, memory, disk, network, but also thread pools, connection pools and locks) look at **utilization** (how busy it is), **saturation** (work waiting that it cannot serve yet, usually a queue) and **errors**: Brendan Gregg\'s USE method. Saturation is the strongest signal: a resource can be 70 percent utilized and fine, but a growing queue in front of it means it is the limit. Latency often rises before utilization reaches 100 percent.',
            '',
            '**Change one variable, then re-measure** with exactly the same workload. If two things change, the result cannot be attributed. Re-measuring also catches the most common surprise: the **bottleneck moves**. Fixing the connection pool lets more requests reach the database, and now the database CPU is the limit. The gain is smaller than the first limit suggested, and the next step needs a new hypothesis.',
            '',
            '**Know which kind of measurement you are making.**',
            '',
            '- A **micro-benchmark** times a small piece of code in isolation (on the JVM, with JMH). It answers "is this code faster?" and is very sensitive to the traps below.',
            '- An **integration** measurement runs a component with its real dependencies, such as a service with its database in a test environment.',
            '- A **load test** drives the whole system with a workload model to find where it saturates.',
            '- **Production measurement** (metrics, traces, profiles, canary comparisons) is the only one with real traffic, and the only one that answers whether users noticed.',
            '',
            'A micro-benchmark gain does not promise a production gain: the improved code may be 2 percent of a request.',
          ].join('\n'),
          production: [
            'In a team, the method is also a communication tool. A performance claim should be written so that someone else could repeat it:',
            '',
            '- the goal and the workload (rate, mix, data, open or closed model, duration, warm-up excluded);',
            '- the environment (hardware, versions, configuration);',
            '- the baseline and the result as percentiles, with the spread over repeated runs;',
            '- the one thing that changed, and what the limiting resource was before and after.',
            '',
            'Keep load tests and benchmarks in the repository and run them against a stored baseline, so that regressions, which usually arrive in small steps, are found by comparison rather than by users. Before a launch, step the load upward until latency bends, name the resource that runs out, and state the headroom.',
          ].join('\n'),
        },
        simplifications: [
          'Capacity planning, queueing models and statistical tests are only touched here.',
          'The USE method is applied informally; Brendan Gregg\'s checklist lists the resources and metrics per operating system.',
        ],
      },
      {
        id: 'bottleneck-shift',
        type: 'worked-example',
        title: 'Worked example: fixing one limit exposes the next',
        problem:
          'A fictional checkout service must reach p99 below 250 ms at 600 req/s. In a stepped, open-model load test, completed requests flatten at 400 req/s although 500 req/s are offered, and p99 climbs into seconds. Each request holds a database connection for about 25 ms and uses about 6 ms of database CPU; the database has 4 cores.',
        assumptions: [
          'All numbers are from a fictional load test, chosen to be consistent; the arithmetic is checked in docs/verification/part7d/exhibit_checks.py.',
          'The workload, data and environment are identical in every run; only the named setting changes.',
        ],
        steps: [
          {
            text: 'Apply USE to each resource at the plateau. Application CPU is at 45 percent and database CPU at 60 percent (400 × 6 ms = 2.4 of 4 cores). The connection pool has 10 connections, and by Little\'s law 400 req/s × 0.025 s = 10 connections in use: all of them, with a growing number of requests waiting for one.',
            why: 'CPU utilization alone would point nowhere: no CPU is near 100 percent. The pool is at 100 percent utilization with requests waiting for it, which is saturation, and Little\'s law confirms that 10 connections can carry at most 400 req/s at 25 ms each.',
            state: 'Hypothesis: the pool of 10 connections limits throughput to 400 req/s.',
          },
          {
            text: 'Change one variable: raise the pool from 10 to 20 connections, and nothing else. Predict the new ceiling before running.',
            why: 'A prediction turns the run into a test of the hypothesis. Changing thread counts or timeouts at the same time would make the result impossible to attribute.',
            learnerCompletes: true,
            state: 'The pool alone would now allow 20 / 0.025 = 800 req/s, but 6 ms of database CPU per request on 4 cores caps throughput at about 4 / 0.006 ≈ 667 req/s, and long before that queueing inside the database will lengthen every query.',
          },
          {
            text: 'Re-measure with the same workload. Throughput now flattens at 610 req/s. Database CPU is at 91.5 percent (610 × 6 ms = 3.66 cores), connections are held for 31 ms instead of 25, and 610 × 0.031 ≈ 18.9 of the 20 connections are in use. At 600 req/s, p99 is 410 ms.',
            why: 'The throughput target is met with almost no margin, but the latency target is not, and the limit has moved: the longer hold time is queueing in a database whose CPU is nearly saturated.',
          },
          {
            text: 'Form the next hypothesis for the new limit: reduce database CPU per request, for example by fixing the plan of the most expensive query, and measure again.',
            why: 'Adding connections now would put more concurrent queries on a saturated CPU, lengthening every query and the p99 with it.',
          },
        ],
        result:
          'Raising the pool lifted throughput from 400 to 610 req/s, not to the 800 the pool alone suggested, because the bottleneck moved to database CPU. The next change has to reduce work per request in the database.',
        incorrectApproach: {
          approach: 'Raise the pool to 100 connections and double the request threads at the same time, "to remove all the limits at once".',
          whyItFails:
            'The database CPU caps throughput near 667 req/s whatever the pool size, so the extra concurrency only queues inside the database and raises latency. With two settings changed at once, the result could not be attributed either.',
        },
      },
      {
        id: 'benchmark-traps',
        type: 'explanation',
        title: 'Why a benchmark lies, and how to make it honest',
        depths: {
          refresher: [
            '- **Warm-up and JIT**: the first runs are interpreted and being compiled; discard them. Code shared between variants is compiled for whichever runs first.',
            '- **Forks**: run each variant in fresh JVMs; JIT profiles from one variant shape the code of another. Variance between JVM launches is real.',
            '- **Dead code and constant folding**: consume every result and read inputs the compiler cannot treat as constants.',
            '- **Noise and repetition**: repeat, interleave variants, compare with an A/A run, report the spread or an interval.',
            '- **Percentiles and coordinated omission**: measure the percentile that matters; in load tests, measure from the intended send time at a fixed arrival rate.',
          ].join('\n'),
          foundational: [
            'A benchmark is an experiment, and on the JVM the system under test changes while you measure it.',
            '',
            '**Warm-up and the JIT.** HotSpot starts by interpreting bytecode and compiles methods that become hot, first quickly and then with heavier optimisation (tiered compilation). The first calls also pay for class loading. A measurement that includes this phase times the JVM getting ready, not your code. Worse, code shared between two variants is compiled while the first one runs, so the second looks faster. Discard warm-up iterations, and run each variant in its own JVM: the JMH samples show that profiles gathered for one variant can make the code compiled for another worse. JMH runs forks by default for this reason.',
            '',
            '**Dead code and constant folding.** The JIT removes computations whose results are never used, and precomputes results whose inputs it can prove constant. A benchmark that ignores the result of the call, or always passes the same literal, can end up measuring almost nothing. Return the result from the benchmark method (JMH then consumes it) or pass it to a Blackhole, and read inputs from non-final fields of state objects.',
            '',
            '**GC and noise.** A benchmark that allocates triggers garbage collections in some iterations and not others, and the operating system, other processes and CPU frequency add their own noise. Run long enough to include the GC cycles the real code would see, repeat, and look at the distribution: medians and percentiles resist a single slow iteration better than means.',
            '',
            '**Repetition and uncertainty.** Two runs of the same code differ. An **A/A comparison** (the same code measured twice) shows how big a difference noise alone produces. Variance between JVM launches is often larger than within one run, so more forks help more than more iterations. Report the difference with its spread or an interval, and say "not distinguishable" when the interval includes zero.',
            '',
            '**The right percentile, measured correctly.** A goal stated as p99 cannot be checked with a mean. In load tests, a closed-loop generator stops sending while the system stalls, so the slow requests are never issued: Gil Tene calls this **coordinated omission**. His wrk2 README shows a 1.4 s stall reported as a p99 of about 6 ms when latency is measured the way a closed-loop tool measures it, and about 1.27 s when latency is measured from when each request should have been sent. Use a fixed arrival rate and measure from the intended send time.',
            '',
            '**Common misconceptions.** "A long loop makes warm-up negligible": the first variant still leaves compiled shared code behind. "Averaging runs removes noise": it only shrinks it, in proportion to the square root of the number of runs. "The fastest run is the true one": it is the luckiest one.',
          ].join('\n'),
        },
        simplifications: [
          'JMH annotations and profilers are described, not taught; the OpenJDK JMH samples cover them one by one.',
          'The statistics are limited to spread, standard error and a rough interval.',
        ],
      },
      {
        id: 'warmup-table',
        type: 'diagram',
        title: 'A fake improvement, measured five ways',
        purpose:
          'Compare the A/B column across rows. The naive single-run comparison says B is 1.35 to 1.67 times faster when A runs first, and slower when B runs first. Warmed up and repeated, B is about 4 to 5 percent faster. An exact copy of A differs from A by at most 0.5 percent within one JVM, but identical code varies by several percent between JVM launches.',
        exhibit: {
          id: 'warmup-results',
          kind: 'table',
          title: 'Variant A (size() in the loop condition) against B (size() hoisted), JDK 21.0.5, one desktop machine',
          columns: ['Measurement', 'A (ms)', 'B or C (ms)', 'Ratio', 'JVMs'],
          rows: [
            ['Naive: A once, then B once, fresh JVM', '9.11 to 9.85', 'B: 5.90 to 7.11', 'A/B 1.35 to 1.67', '5'],
            ['Naive: B once, then A once, fresh JVM', '7.07 to 7.49', 'B: 8.03 to 8.28', 'A/B 0.88 to 0.90', '5'],
            ['Interpreter only (-Xint), both orders', '179.7 to 198.0', 'B: 171.9 to 210.0', 'A/B 0.92 to 1.05', '4'],
            ['Warmed up (200 rounds), median of 60 rotating rounds', '2.433 to 2.511', 'B: 2.301 to 2.382', 'A/B 1.052 to 1.057', '5'],
            ['Same runs: A against C, an exact copy of A', '2.433 to 2.511', 'C: 2.445 to 2.513', 'A/C 0.995 to 0.999', '5'],
            ['One variant alone per JVM, warmed up, median of 60 rounds', '2.371 to 2.543', 'B: 2.277 to 2.361; C: 2.377 to 2.499', '(A and C) / B 1.048', '5 per variant'],
          ],
          caption:
            'Ranges over separate JVM launches. Program, environment, commands and full output in docs/verification/part7d/benchmark-warmup.md.',
        },
        alt: 'A table of five measurements comparing variant A with variant B, or with C, an exact copy of A. Naive, with A first, in five JVMs: A took 9.11 to 9.85 ms, B 5.90 to 7.11 ms, A/B 1.35 to 1.67. Naive with B first: A 7.07 to 7.49 ms, B 8.03 to 8.28 ms, A/B 0.88 to 0.90. Interpreter only, four JVMs: A 179.7 to 198.0 ms, B 171.9 to 210.0 ms, A/B 0.92 to 1.05. Warmed up, medians of 60 rotating rounds in five JVMs: A 2.433 to 2.511 ms, B 2.301 to 2.382 ms, A/B 1.052 to 1.057. In the same runs C took 2.445 to 2.513 ms, A/C 0.995 to 0.999. With one variant alone per JVM, five JVMs each: A 2.371 to 2.543 ms, B 2.277 to 2.361 ms, C 2.377 to 2.499 ms; the mean of A and C over the mean of B is 1.048.',
      },
      {
        id: 'fake-improvement',
        type: 'worked-example',
        title: 'Worked example: a speed-up that was mostly warm-up',
        problem:
          'A reviewer claims that hoisting `xs.size()` out of a loop over 200,000 strings made it 1.5 times faster, and shows a single run: A 9.2 ms, B 6.0 ms. Decide what the change is really worth.',
        assumptions: [
          'The runs are real: JDK 21.0.5 (Temurin) on an Intel i5-8600K desktop under Windows 11, default JVM settings, recorded in docs/verification/part7d/benchmark-warmup.md.',
          'Both variants add every result to a printed checksum, so the JIT cannot discard the work.',
          'One machine and one JDK: the numbers show direction and size, not a portable result.',
        ],
        steps: [
          {
            text: 'Repeat the naive run in five fresh JVMs, A first: B looks 1.35 to 1.67 times faster every time.',
            why: 'Repetition shows the result is stable, but stable is not the same as correct: every run has the same flaw.',
          },
          {
            text: 'Reverse the order: B first, then A. Now A looks faster, A/B 0.88 to 0.90 in five JVMs.',
            why: 'Swapping the order is a cheap control. When the conclusion flips with the order, the measurement is measuring the order.',
          },
          {
            text: 'Explain the order effect before going further.',
            why: 'A fix for a measurement problem has to follow from its cause.',
            learnerCompletes: true,
            state: 'The first call pays for class loading, interpretation and JIT compilation of code both variants share (the digit loop, `ArrayList.get`, `String.charAt`); the second call reuses it. With the JIT disabled (`-Xint`) there is no consistent order effect: A/B 0.92 to 1.05.',
          },
          {
            text: 'Measure properly: 200 discarded warm-up rounds of each variant, then 60 measured rounds with the order rotated every round, in five JVM launches (all three variants share each JVM). Add C, an exact copy of A, as an A/A control.',
            why: 'Warm-up removes the start-up cost, rotation stops either variant from always running second, repeated launches show whether the result is stable, and the A/A pair shows how large a difference noise inside one JVM produces.',
            state: 'Every variant now takes about 2.3 to 2.5 ms per call, roughly a quarter to two fifths of the naive single-call times. Median A/B is 1.052 to 1.057 in all five JVMs; median A/C is 0.995 to 0.999.',
          },
          {
            text: 'Isolate the variants: run each one alone in its own JVM, with the same warm-up and 60 measured rounds, five launches per variant, interleaved.',
            why: 'Variants sharing a JVM share compiled code and profiles, and the A/C comparison only measures noise inside one launch. A claim has to beat the variation between launches, which only separate JVMs show.',
            state: 'Medians: A 2.371 to 2.543 ms, C (identical code) 2.377 to 2.499 ms, B 2.277 to 2.361 ms. Identical code varies by up to about 7 percent between launches, yet every B launch is faster than every A or C launch; on average B is about 4.6 percent faster.',
          },
          {
            text: 'Report with the uncertainty: on this JDK and machine, B is about 4 to 5 percent faster (A/B 1.052 to 1.057 with the variants sharing each JVM, 1.048 with one variant per JVM). The A/A difference stayed under 0.5 percent only within one JVM; between launches identical code varied by several percent, so the claim rests on B being faster in every launch, not on a 0.5 percent noise floor. Report medians: in one launch a single round of B and one of C took about 12.4 ms, which inflated their means and standard deviations but not their medians.',
            why: 'The honest claim is smaller and narrower than the first one, and it says what was not checked: why B is faster was not investigated (no generated code was inspected), so it should not be generalised to other loops or JVMs.',
          },
        ],
        result:
          'The claimed 1.5 times speed-up was mostly warm-up: its sign depended on which variant ran first. Controlled for warm-up, order and noise, a real but small difference of about 4 to 5 percent remains on this machine. Whether 4 to 5 percent of one loop matters for the service is a separate question, answered by a profile of the service.',
        incorrectApproach: {
          approach: 'Run the naive comparison ten more times and average the ratios to "remove the noise".',
          whyItFails:
            'Repetition reduces random noise, not bias. Every naive run has A first, so the average reproduces the order effect precisely, about 1.5, and looks even more convincing.',
        },
      },
      {
        id: 'recall-benchmark-review',
        type: 'recall',
        title: 'Recall: what is wrong with a hand-written benchmark',
        item: { kind: 'question', id: 'testing-async-008' },
      },
      {
        id: 'apply-noise',
        type: 'application',
        title: 'Application: is a 5 percent regression real?',
        item: { kind: 'question', id: 'java-runtime-019' },
      },
      {
        id: 'apply-bottleneck',
        type: 'application',
        title: 'Application: where a load test stops scaling',
        item: { kind: 'question', id: 'sysdesign-scaling-001' },
      },
      {
        id: 'apply-benchmark-design',
        type: 'application',
        title: 'Application: reviewing the evidence for a faster encoder',
        item: { kind: 'question', id: 'java-runtime-020' },
      },
      {
        id: 'transfer-gc-spikes',
        type: 'transfer',
        title: 'Transfer: latency spikes blamed on the garbage collector',
        item: { kind: 'question', id: 'java-gc-008' },
        shift:
          'The method now runs in production on intermittent tail-latency spikes, where the tempting cause, the garbage collector, has to be tested against throttling, safepoints and waits.',
      },
      {
        id: 'transfer-load-test',
        type: 'transfer',
        title: 'Transfer: judging a load test before a launch',
        item: { kind: 'question', id: 'testing-async-002' },
        shift:
          'The measurement is now a system load test rather than a micro-benchmark, and its flaw comes from the load model rather than from the JIT.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Start from a goal with a workload: a percentile at a rate, with realistic data and an open or closed model stated.',
          'Baseline first; find the limit with utilization, saturation and errors; change one variable; re-measure with the same workload.',
          'Expect the bottleneck to move: the gain of removing one limit is capped by the next.',
          'Report percentiles from histograms, never means alone, and never average percentiles.',
          'On the JVM, discard warm-up, fork each variant, consume results and avoid constant inputs.',
          'Repeat, interleave and compare with an A/A run; report the difference with its spread, and say "not distinguishable" when it is.',
          'In load tests, use a fixed arrival rate and measure from the intended send time to avoid coordinated omission.',
        ],
      },
    ],
    completion: { attempt: ['recall-benchmark-review', 'apply-noise', 'apply-bottleneck', 'apply-benchmark-design', 'transfer-gc-spikes', 'transfer-load-test'] },
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references', 'versions'],
      limitations: 'An independent model reviewed it against the JMH samples, wrk2 and Gil Tene on coordinated omission, the USE method and the SRE book, re-ran the warm-up benchmark on JDK 21 and the exhibit script; its findings were applied and a re-review approved them. One machine, no JMH run. No human expert review.',
      fingerprint: '12e753116cfa014c',
    },
  },
])
