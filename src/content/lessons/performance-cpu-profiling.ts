import { defineLessons } from '../define'

export default defineLessons([
  {
    id: 'performance-cpu-profiling',
    title: 'CPU profiling: samples, self and total time, flame graphs',
    objectives: [
      { concept: 'cpu-profiling', objective: 'cp-sampling' },
      { concept: 'cpu-profiling', objective: 'cp-read' },
      { concept: 'cpu-profiling', objective: 'cp-off-cpu' },
    ],
    level: 3,
    prerequisites: ['jvm-memory-areas'],
    minutes: 30,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['jvm-memory-areas'],
      },
      {
        id: 'how-sampling-works',
        type: 'explanation',
        title: 'How a sampling profiler sees a program',
        depths: {
          refresher: [
            '- A **sampling profiler** records the call stacks of running threads at intervals; sample shares estimate CPU time.',
            '- **Self time**: the method was on top of the stack. **Total (inclusive) time**: it was anywhere on the stack.',
            '- In a **flame graph**, width is total time and the exposed top edge is self time; the x-axis is not time. Start at your own entry points and follow the wide frames towards the leaves (upwards in a flame graph, downwards in a call tree).',
            '- A CPU profile does **not** show time spent waiting (locks, I/O, pools). Use blocking events, wall-clock profiles or thread dumps for that.',
            '- Profile a realistic, warmed-up workload; re-record after every change.',
          ].join('\n'),
          foundational: [
            'When code is slow, the first question is where the time goes. Guessing is unreliable, and timing every method call (instrumentation) is expensive enough to change the program it measures. A **sampling profiler** takes another approach: at regular intervals it records the call stacks of running threads (JFR samples a few threads per interval). A method that is running in 30% of the samples is, to a good approximation, where 30% of the CPU time went. The overhead depends mainly on the sampling rate and stack depth, not on how many calls the program makes, which is why JDK Flight Recorder (JFR) can record continuously in production.',
            '',
            'Every sample is a whole stack, so there are two ways to count:',
            '',
            '- **Self time** counts a sample for the method on top of the stack, the code the CPU was executing. Self time is often spread thinly over library internals.',
            '- **Total (inclusive) time** counts a sample for every method on the stack. A method has high total time if it, or anything it calls, is expensive. Totals add up to more than 100% because nested methods share samples.',
            '',
            'The useful question is usually: which call path that **I** own leads to the expensive work? Start with total time at your own entry points and follow the callees (upwards in a flame graph). A **flame graph** draws exactly this: each box is a method in a stack, boxes are stacked by caller, and the width of a box is its total time. Wide boxes near your code are the paths to investigate; the top edges are self time.',
            '',
            'Three limits matter in practice:',
            '',
            '- **Waiting is invisible.** An execution sampler sees threads that are running. A request that spends a second waiting for a lock, a database connection or a socket barely appears. If latency is high and CPU is low, use JFR blocking events (`jdk.JavaMonitorEnter`, `jdk.ThreadPark`, `jdk.SocketRead`; the default settings keep waits of 20 ms or more, the profile settings 10 ms or more), a wall-clock profile or a series of thread dumps instead.',
            '- **Sample counts are estimates.** A few hundred samples give rough shares. Record long enough, and compare like with like.',
            '- **Safepoint bias.** Profilers that can only look at threads at JVM safepoints attribute time to the nearest safepoint poll rather than the hot code. JFR\'s method sampler and async-profiler avoid this, which is one reason to prefer them. For precise attribution inside inlined code, async-profiler recommends `-XX:+UnlockDiagnosticVMOptions -XX:+DebugNonSafepoints`.',
            '',
            '**Common misconceptions.** "Optimise the method with the most self time": that is often a library leaf; the fix is in the caller. "The profiler shows call counts": sampling estimates time, not counts. "If the profile looks normal, the code is fine": the time may be spent waiting.',
          ].join('\n'),
        },
        simplifications: [
          'Allocation profiling (jdk.ObjectAllocationSample) and native frames are mentioned only in passing.',
          'Python profilers (cProfile is deterministic, py-spy samples) follow the same ideas but are not shown.',
        ],
      },
      {
        id: 'profile-table',
        type: 'diagram',
        title: 'One recording, read two ways',
        purpose:
          'Compare the two columns. Self time is spread over regex internals; total time shows that two thirds of all samples are inside Pattern.compile, called from the application\u2019s own parseSlow.',
        exhibit: {
          id: 'profile',
          kind: 'table',
          title: 'JFR execution samples of a parsing job (516 samples, JDK 21, synthetic workload)',
          columns: ['Method', 'Total samples', 'Self samples'],
          rows: [
            ['OrderReport.main (entry point)', '516 (100%)', '0'],
            ['OrderReport.totals', '516 (100%)', '4 (0.8%)'],
            ['OrderReport.parseSlow', '427 (82.8%)', '0'],
            ['java.util.regex.Pattern.compile(String)', '342 (66.3%)', '38 (7.4%)'],
            ['java.util.regex.Pattern.atom', '121 (23.4%)', '88 (17.1%)'],
            ['java.util.HashMap.merge', '85 (16.5%)', '29 (5.6%)'],
          ],
          caption:
            'Recorded with -XX:StartFlightRecording (settings=profile) and summarised from jfr print --json --stack-depth 64; script and full output in docs/verification/part7/cpu-profiling.md.',
        },
        alt: 'A table of six methods with total and self samples out of 516. The application methods main and totals are on the stack in every sample and parseSlow in 427, but they have almost no self samples. Pattern.compile(String) has 342 total samples, 66 percent, and 38 self samples. Pattern.atom has 88 self samples, the highest self count. HashMap.merge has 85 total and 29 self samples.',
      },
      {
        id: 'worked-profile',
        type: 'worked-example',
        title: 'Worked example: from a profile to one change',
        problem:
          'The parsing job above takes about 60 ms per round after warm-up and should be faster. Use the profile to choose a change, and check the result.',
        assumptions: [
          'The workload is the same in every run: 50,000 synthetic order lines, 150 rounds, the first half discarded as warm-up.',
          'Measurements come from one machine; they show direction and size, not a benchmark result.',
        ],
        steps: [
          {
            text: 'Record with JFR over a run long enough that steady state dominates: `java -XX:StartFlightRecording=filename=slow.jfr,settings=profile ...`. Here start-up is about 3% of the 10-second recording; for a longer warm-up, add `delay=` or start the recording later with `jcmd <pid> JFR.start`.',
            why: 'The profile must describe the steady state you want to improve; start-up and JIT compilation look different.',
            code: { language: 'bash', code: 'java -XX:StartFlightRecording=filename=slow.jfr,settings=profile OrderReport slow 150\njfr view hot-methods slow.jfr' },
          },
          {
            text: 'Read total time from the application\'s entry points down: `totals` calls `parseSlow`, and `Pattern.compile` below it is on the stack in 66% of samples.',
            why: 'Self time alone points at `Pattern.atom`, an internal of the regex compiler that the team cannot change. Total time points at the call the team owns.',
            learnerCompletes: true,
          },
          {
            text: 'Form a hypothesis and make one change: the pattern is a constant, so compile it once into a `static final Pattern` and reuse it.',
            why: 'One change at a time keeps the cause of any improvement clear. A `Pattern` is immutable and safe to share between threads.',
            code: {
              language: 'java',
              code: 'private static final Pattern LINE =\n    Pattern.compile("order=(\\\\d+);customer=(c\\\\d+);amount=(\\\\d+)\\\\.(\\\\d{2})");',
            },
          },
          {
            text: 'Measure again with the same workload and record again. The median round dropped from 59 ms to 21 ms; `Pattern.compile` left the top of the profile, and GC pause lines in the log went from 43 to 15 in this run, because the regex compiler\'s `int[]` and `Pattern$Slice` allocations disappeared (the pause count depends on heap sizing and varies between runs).',
            why: 'The profile after the change shows what remains (matching and the map); whether any of it is avoidable needs a new hypothesis.',
          },
        ],
        result:
          'One change removed most of the wasted CPU time. What remains is matching and aggregation. Any further gain needs a new hypothesis (for example reusing one `Matcher`, whose allocation now leads the profile) and a new measurement against the target.',
        incorrectApproach: {
          approach: 'Optimise the method with the highest self time, `Pattern.atom`, or rewrite the map because `HashMap` appears in both columns.',
          whyItFails:
            'The top self entry is a library internal, and the map is about a sixth of the samples. Neither addresses why the regex compiler runs 50,000 times per round, which only the total-time view reveals.',
        },
      },
      {
        id: 'recall-sampling',
        type: 'recall',
        title: 'Recall: what sampling can and cannot tell you',
        item: { kind: 'question', id: 'java-gc-017' },
      },
      {
        id: 'apply-profile',
        type: 'application',
        title: 'Application: choosing the first change',
        item: { kind: 'question', id: 'java-gc-015' },
      },
      {
        id: 'transfer-off-cpu',
        type: 'transfer',
        title: 'Transfer: a slow endpoint with a healthy CPU profile',
        item: { kind: 'question', id: 'java-gc-016' },
        shift:
          'The problem is now latency rather than CPU cost, and the CPU profile looks normal: decide what evidence can show where the time goes.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Sampling estimates where CPU time goes at low, predictable overhead; it gives no call counts.',
          'Read total time from your own entry points towards the callees; self time shows the leaf, often a library internal.',
          'A flame graph\u2019s width is total time; its exposed top edges are self time.',
          'Waiting does not appear in a CPU profile: use blocking events, wall-clock profiles or thread dumps.',
          'Change one thing, re-measure with the same workload, and record again.',
        ],
      },
    ],
    completion: { attempt: ['recall-sampling', 'apply-profile', 'transfer-off-cpu'] },
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['claims', 'references', 'versions', 'executed', 'output'],
      limitations: 'The reviewer re-ran jfr and summarise.py on the recordings and re-ran the workload; every cited count matched. Claims checked against the JDK 21 jfr man page, JDK 21 JFR sources and settings, async-profiler docs and Brendan Gregg. Corrections applied and re-checked. No human expert review.',
      fingerprint: 'd978a7ad334e7ba1',
    },
  },
])
