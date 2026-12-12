import { defineQuestions } from '@/content/define'

/**
 * Part 7B thread-dump diagnosis questions. Every dump excerpt and counter is real JDK 21.0.5
 * output from docs/verification/part7b/thread-dumps/ (record: thread-dumps.md), labelled
 * "observed" or "trimmed from observed" in the exhibit title.
 */
export default [
  ...defineQuestions('concurrency', 'locks-atomics', [
    {
      id: 'concurrency-locks-050',
      tags: ['thread-dump', 'starvation', 'lock-contention', 'intrinsic-lock', 'successive-dumps'],
      difficulty: 'advanced',
      format: 'logs-metrics',
      interaction: 'single',
      title: 'Two dumps of a report cache that readers cannot get into',
      prompt:
        "Report pages time out while a nightly export runs. A reproduction (JDK 21) has one `batch-exporter` thread and two `report-reader` threads sharing a `ReportCache` guarded by `synchronized`. The exporter's work under the lock is simulated with a 100 ms sleep. You took two dumps 4 s apart and the program printed its own counters every 2 s.\n\nWhich reading of the evidence is correct?",
      exhibits: [
        {
          id: 'dump-1',
          kind: 'code',
          title: 'Dump 1 (trimmed from observed: jstack -l, JDK 21.0.5)',
          command: 'jstack -l <pid>',
          language: 'plaintext',
          code: '"batch-exporter" #25 [28092] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=3.28s tid=0x000001eec53abc10 nid=28092 waiting on condition  [0x00000033052ff000]\n   java.lang.Thread.State: TIMED_WAITING (sleeping)\n\tat java.lang.Thread.sleep0(java.base@21.0.5/Native Method)\n\tat java.lang.Thread.sleep(java.base@21.0.5/Thread.java:509)\n\tat Starvation.sleepQuietly(Starvation.java:40)\n\tat Starvation.exportForever(Starvation.java:23)\n\t- locked <0x00000006205f3ef0> (a Starvation$ReportCache)\n\tat Starvation$$Lambda/0x000001ee81140bf0.run(Unknown Source)\n\n"report-reader-1" #26 [28612] daemon prio=5 os_prio=0 cpu=15.62ms elapsed=3.22s tid=0x000001eec562a680 nid=28612 waiting for monitor entry  [0x00000033053ff000]\n   java.lang.Thread.State: BLOCKED (on object monitor)\n\tat Starvation.readForever(Starvation.java:32)\n\t- waiting to lock <0x00000006205f3ef0> (a Starvation$ReportCache)\n\tat Starvation$$Lambda/0x000001ee81141800.run(Unknown Source)',
        },
        {
          id: 'dump-2',
          kind: 'code',
          title: 'Dump 2, 4 s later (trimmed from observed: jcmd Thread.print -l)',
          command: 'jcmd <pid> Thread.print -l',
          language: 'plaintext',
          code: '"batch-exporter" #25 [28092] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=7.54s tid=0x000001eec53abc10 nid=28092 waiting on condition  [0x00000033052ff000]\n   java.lang.Thread.State: TIMED_WAITING (sleeping)\n\tat java.lang.Thread.sleep0(java.base@21.0.5/Native Method)\n\tat java.lang.Thread.sleep(java.base@21.0.5/Thread.java:509)\n\tat Starvation.sleepQuietly(Starvation.java:40)\n\tat Starvation.exportForever(Starvation.java:23)\n\t- locked <0x00000006205f3ef0> (a Starvation$ReportCache)\n\tat Starvation$$Lambda/0x000001ee81140bf0.run(Unknown Source)\n\n"report-reader-1" #26 [28612] daemon prio=5 os_prio=0 cpu=15.62ms elapsed=7.47s tid=0x000001eec562a680 nid=28612 waiting for monitor entry  [0x00000033053ff000]\n   java.lang.Thread.State: BLOCKED (on object monitor)\n\tat Starvation.readForever(Starvation.java:32)\n\t- waiting to lock <0x00000006205f3ef0> (a Starvation$ReportCache)\n\tat Starvation$$Lambda/0x000001ee81141800.run(Unknown Source)\n\n"report-reader-2" #27 [2456] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=7.47s tid=0x000001eec562ace0 nid=2456 waiting for monitor entry  [0x00000033054ff000]\n   java.lang.Thread.State: BLOCKED (on object monitor)\n\tat Starvation.readForever(Starvation.java:32)\n\t- waiting to lock <0x00000006205f3ef0> (a Starvation$ReportCache)\n\tat Starvation$$Lambda/0x000001ee81141800.run(Unknown Source)',
        },
        {
          id: 'counters',
          kind: 'code',
          title: 'Program counters with capture times (observed)',
          language: 'plaintext',
          code: '11:24:03 t=2s exporter turns=20 reader turns=0\n11:24:04 [capture] dump 1 taken with jstack -l\n11:24:05 t=4s exporter turns=38 reader turns=2\n11:24:07 t=6s exporter turns=57 reader turns=2\n11:24:08 [capture] dump 2 taken with jcmd Thread.print -l\n11:24:09 t=8s exporter turns=75 reader turns=4',
        },
      ],
      options: [
        {
          id: 'deadlock',
          text: 'A deadlock between the exporter and the readers: they wait on the same lock id in both dumps, so none of them can ever proceed.',
          rationale:
            'There is no cycle: the exporter waits for nothing (it sleeps while holding the lock), no "Found one Java-level deadlock" section is printed, and the reader counter does move (0, 2, 2, 4). A deadlock needs each thread to hold something another one waits for.',
        },
        {
          id: 'contention',
          text: 'Ordinary contention: three threads take turns on one lock, and the dumps happen to catch the exporter as the owner both times.',
          rationale:
            "The counters rule it out: the exporter got 75 turns in 8 s against 4 for both readers together, and the readers' CPU did not grow. Under contention every thread progresses and the owner usually changes between dumps. That is not taking turns.",
        },
        {
          id: 'starvation',
          text: 'Starvation: the exporter releases the lock and takes it back at once, and since intrinsic locks are not fair the readers almost never win it.',
          rationale:
            'Correct. Same owner in both dumps, the readers BLOCKED on its lock id in both, their CPU flat, and the counters lopsided (exporter 20, 38, 57, 75; readers 0, 2, 2, 4). The readers are not stuck forever, they lose nearly every race. Fix the critical section, not the pool.',
        },
        {
          id: 'io',
          text: 'Blocking I/O in the exporter: TIMED_WAITING (sleeping) means it is waiting on the network while it holds the lock.',
          rationale:
            'TIMED_WAITING (sleeping) is `Thread.sleep`, as the frames show. A thread blocked in a socket read would be RUNNABLE in native read frames. The sleep stands for slow work under the lock; whether that work is I/O or CPU, the problem is that it is done while holding the lock.',
        },
      ],
      answer: 'starvation',
      explanation:
        "**Reading the dumps.** In both dumps `batch-exporter` holds `<0x00000006205f3ef0>` (`- locked`) while it is inside `sleepQuietly`, and both readers are BLOCKED with `- waiting to lock <0x00000006205f3ef0>`. One dump of this could be contention that happened to catch the exporter. The second dump and the counters decide: the owner is the same thread, the readers' `cpu=` did not change (15.62 ms and 0.00 ms; Windows counts in 15.625 ms steps), and over 8 s the exporter took the lock 75 times while the two readers together took it 4 times.\n\n**Why it happens.** The exporter leaves the `synchronized` block and immediately enters it again. The JVM wakes a waiting reader, but the running exporter usually re-acquires the monitor before the reader is scheduled. Java intrinsic locks give no fairness guarantee, so this is allowed behaviour.\n\n**Fixes.** Do the slow work outside the lock (build the new report data, then swap it in under a short lock or through a `volatile` reference or a `ConcurrentHashMap`), or let readers read a snapshot that needs no lock. A fair `ReentrantLock(true)` grants the lock roughly in arrival order and ends the starvation, at a throughput cost; it does not shorten the 100 ms hold, so readers would still wait up to that long each time.",
      productionImplications:
        "Starvation shows up as a few requests that time out while the service looks healthy, CPU is low and the pool is not full. It is easy to misread as contention or as a slow database. Two dumps plus per-operation counters (or lock-wait time from JFR's Java Monitor Blocked events) separate it. The design rule that prevents it: never hold a lock across slow work, I/O or sleeps.",
      misconceptions: [
        {
          claim: 'Threads that are BLOCKED on the same lock in two dumps are deadlocked.',
          correction:
            'A deadlock needs a cycle of holders and waiters. Here the holder waits for nothing; the readers progress, just rarely. The JVM prints any monitor cycle it finds.',
        },
        {
          claim: 'A `synchronized` block hands the lock to the thread that has waited longest.',
          correction:
            'Intrinsic locks promise no ordering. A thread that releases and re-acquires at once can keep winning. Use a fair `ReentrantLock` if order matters, and shorten the hold either way.',
        },
      ],
      modelAnswer:
        "It is starvation, not a deadlock or plain contention. Both dumps show the exporter holding the cache lock while sleeping and both readers blocked on the same lock id; the owner never changes, the readers' CPU does not grow, and the counters show 75 exporter turns against 4 reader turns in 8 seconds. The exporter releases and immediately re-takes an unfair intrinsic lock. I would move the slow work out of the critical section and publish the result with a short swap; a fair lock would help ordering but not the 100 ms hold.",
      followUps: [
        {
          prompt:
            'Which JFR event would show this starvation in production without a reproduction, and what would you look for in it?',
          difficulty: 'advanced',
          keyPoints: [
            'jdk.JavaMonitorEnter (Java Monitor Blocked) records threads that waited to enter a monitor, with duration and the monitor class',
            'Look for long waits by reader threads on ReportCache, and for the exporter as the previous owner again and again',
            'Compare total blocked time per thread: starvation concentrates it on the readers',
          ],
        },
      ],
      prerequisites: ['Intrinsic locks', 'Thread states', 'Reading a thread dump'],
      versions: [{ tech: 'Java', range: '17 to 25', note: 'Dumps captured on JDK 21.0.5 (Temurin).' }],
      references: [
        {
          title: 'Java SE 21 API: Thread.State',
          url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Thread.State.html',
          kind: 'official',
        },
        {
          title: 'JDK 21 tools: jcmd (Thread.print)',
          url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html',
          kind: 'official',
        },
        {
          title: 'Java SE 21 API: ReentrantLock (fairness)',
          url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/ReentrantLock.html',
          kind: 'official',
        },
        {
          title: 'The Java Tutorials: Starvation and Livelock',
          url: 'https://docs.oracle.com/javase/tutorial/essential/concurrency/starvelive.html',
          kind: 'official',
        },
      ],
      estimatedSeconds: 240,
      review: {
        status: 'reviewed',
        method: 'docs',
        on: '2026-12-12',
        by: 'second-model',
        checks: ['claims', 'references'],
        limitations:
          'Checked by an independent model against the JDK 21 jstack, jcmd and Thread.State docs, the Spring Boot reference and Framework docs, Kleppmann (2016) and the Chubby paper; exhibits matched line by line to the recorded JDK 21.0.5 and Spring Boot 4.2.0 output. Findings applied and re-reviewed. No human expert review.',
        fingerprint: '56181bb965dd658b',
      },
    },
  ]),
  ...defineQuestions('concurrency', 'executors-async', [
    {
      id: 'concurrency-executors-050',
      tags: ['thread-dump', 'thread-starvation-deadlock', 'future-get', 'executor', 'successive-dumps'],
      difficulty: 'advanced',
      format: 'logs-metrics',
      interaction: 'single',
      title: 'An order pool whose workers all wait on futures',
      prompt:
        'An order-pricing service (JDK 21) runs `priceOrder` jobs on a fixed pool of 2 `order-worker` threads. Since a change last week it sometimes stops completing orders entirely; CPU is near zero. You took two dumps 5 s apart. Dump 2 is identical to dump 1 apart from `elapsed=`, and neither dump contains a "Found one Java-level deadlock" section. The executor counters were logged every 2 s.\n\nWhat is the state of the pool?',
      exhibits: [
        {
          id: 'dump-1',
          kind: 'code',
          title: 'Dump 1 (trimmed from observed: jstack -l, JDK 21.0.5)',
          command: 'jstack -l <pid>',
          language: 'plaintext',
          code: '"order-worker-1" #25 [20424] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=3.13s tid=0x000001c8148c5540 nid=20424 waiting on condition  [0x000000c2e11fe000]\n   java.lang.Thread.State: WAITING (parking)\n\tat jdk.internal.misc.Unsafe.park(java.base@21.0.5/Native Method)\n\t- parking to wait for  <0x00000006207f1ba0> (a java.util.concurrent.FutureTask)\n\tat java.util.concurrent.locks.LockSupport.park(java.base@21.0.5/LockSupport.java:221)\n\tat java.util.concurrent.FutureTask.awaitDone(java.base@21.0.5/FutureTask.java:500)\n\tat java.util.concurrent.FutureTask.get(java.base@21.0.5/FutureTask.java:190)\n\tat SamePoolWait.priceOrder(SamePoolWait.java:26)\n\tat SamePoolWait.lambda$main$2(SamePoolWait.java:39)\n\tat SamePoolWait$$Lambda/0x000001c7cf154410.call(Unknown Source)\n\tat java.util.concurrent.FutureTask.run(java.base@21.0.5/FutureTask.java:317)\n\tat java.util.concurrent.ThreadPoolExecutor.runWorker(java.base@21.0.5/ThreadPoolExecutor.java:1144)\n\tat java.util.concurrent.ThreadPoolExecutor$Worker.run(java.base@21.0.5/ThreadPoolExecutor.java:642)\n\n   Locked ownable synchronizers:\n\t- <0x00000006207998a0> (a java.util.concurrent.ThreadPoolExecutor$Worker)\n\n"order-worker-2" #26 [19688] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=3.13s tid=0x000001c814254390 nid=19688 waiting on condition  [0x000000c2e12fe000]\n   java.lang.Thread.State: WAITING (parking)\n\tat jdk.internal.misc.Unsafe.park(java.base@21.0.5/Native Method)\n\t- parking to wait for  <0x0000000620001dc0> (a java.util.concurrent.FutureTask)\n\tat java.util.concurrent.locks.LockSupport.park(java.base@21.0.5/LockSupport.java:221)\n\tat java.util.concurrent.FutureTask.awaitDone(java.base@21.0.5/FutureTask.java:500)\n\tat java.util.concurrent.FutureTask.get(java.base@21.0.5/FutureTask.java:190)\n\tat SamePoolWait.priceOrder(SamePoolWait.java:26)\n\tat SamePoolWait.lambda$main$2(SamePoolWait.java:39)\n\tat SamePoolWait$$Lambda/0x000001c7cf154410.call(Unknown Source)\n\tat java.util.concurrent.FutureTask.run(java.base@21.0.5/FutureTask.java:317)\n\tat java.util.concurrent.ThreadPoolExecutor.runWorker(java.base@21.0.5/ThreadPoolExecutor.java:1144)\n\tat java.util.concurrent.ThreadPoolExecutor$Worker.run(java.base@21.0.5/ThreadPoolExecutor.java:642)\n\n   Locked ownable synchronizers:\n\t- <0x000000062079a618> (a java.util.concurrent.ThreadPoolExecutor$Worker)',
        },
        {
          id: 'counters',
          kind: 'code',
          title: 'Executor counters with capture times (observed)',
          language: 'plaintext',
          code: '11:24:55 t=2s active=2 queued=2 completed=0\n11:24:56 [capture] dump 1 taken with jstack -l\n11:24:57 t=4s active=2 queued=2 completed=0\n11:24:59 t=6s active=2 queued=2 completed=0\n11:25:01 [capture] dump 2 taken with jcmd Thread.print -l\n11:25:01 t=8s active=2 queued=2 completed=0',
        },
      ],
      options: [
        {
          id: 'saturated',
          text: 'Saturated by a slow dependency: both workers are busy with long calls, and the 2 queued jobs will run as soon as the calls return.',
          rationale:
            'The workers are not in a call to anything; they are parked in `FutureTask.get` called from `priceOrder`. Nothing they wait for is outside the process, and `completed` stays 0 for 8 s.',
        },
        {
          id: 'queued',
          text: 'Queued work that is draining: callers wait on futures while the workers process earlier jobs, and the queue will empty.',
          rationale:
            'In queued work the workers are RUNNABLE in job code and the waiting threads are callers outside the pool. Here the waiting threads are the workers themselves and nothing runs; the queue length never changes.',
        },
        {
          id: 'same-pool',
          text: 'Each running job waits for a subtask it submitted to the same pool, and those subtasks are the 2 queued items no worker is free to run.',
          rationale:
            "Correct. Both workers are WAITING in `Future.get` inside `priceOrder`, which itself runs on this pool (`FutureTask.run` under `ThreadPoolExecutor.runWorker`). The queue holds the subtasks, `completed` is frozen, and the JVM does not report it because the cycle goes through the executor's queue.",
        },
        {
          id: 'monitor-deadlock',
          text: 'A lock deadlock between the two workers; the JVM missed it because the threads are WAITING rather than BLOCKED.',
          rationale:
            "The detector covers ownable synchronizers as well as monitors, and each worker's only owned synchronizer is its own `ThreadPoolExecutor$Worker`; neither waits for the other's. They wait for `FutureTask` objects that only a free worker could complete.",
        },
      ],
      answer: 'same-pool',
      explanation:
        '**The signature.** Every worker of one pool is parked in `FutureTask.get` (`- parking to wait for <0x...> (a java.util.concurrent.FutureTask)`), and below that frame the stack is `SamePoolWait.priceOrder` → `FutureTask.run` → `ThreadPoolExecutor.runWorker`: the waiting code is itself a task of this pool. The counters show `active=2 queued=2 completed=0` at every sample, and the two dumps are identical. The two queued items are the subtasks the jobs wait for; with both workers waiting, no thread can ever run them. This is a thread-starvation deadlock.\n\n**Why no deadlock report.** `jstack`/`jcmd Thread.print` report cycles of object monitors and ownable synchronizers. Here each worker owns only its own `ThreadPoolExecutor$Worker`, and the cycle runs through the queue, so nothing is reported.\n\n**Fixes.** Run subtasks on a different executor than the tasks that wait for them; or do not block inside the pool at all, composing with `CompletableFuture.thenCompose`/`thenApply`; or, if the subtask is cheap, call it directly. A larger pool only raises the number of concurrent jobs needed to reach the same state. A timeout on `get` turns the hang into errors, which is better than a silent stall but is not a fix.',
      productionImplications:
        'This failure appears only under load (enough concurrent outer jobs to occupy every worker), so it passes tests and hangs in production, often after a refactoring that moved a call onto a shared executor. Name pool threads so a dump shows which pool a waiting worker belongs to, alert on an executor whose completed count stops moving while active equals the pool size, and review any `get()` or `join()` called from code that runs on an executor.',
      misconceptions: [
        {
          claim: 'If the JVM prints no deadlock, the threads are not deadlocked.',
          correction:
            'The JVM only finds cycles of monitors and ownable synchronizers. Cycles through a task queue, a connection pool or a message reply are invisible to it.',
        },
        {
          claim: 'Doubling the pool size fixes a pool that waits on itself.',
          correction:
            'It postpones the hang to a higher load. The dependency of a task on a later task in the same bounded pool is the defect.',
        },
      ],
      modelAnswer:
        'Both workers of the order pool are parked in Future.get inside priceOrder, which is itself running on that pool, while the queue holds two items and completed stays at zero across identical dumps. Each job is waiting for a subtask it queued behind itself, and no worker is free to run it: a thread-starvation deadlock that the JVM does not report, because the cycle goes through the queue rather than through locks. I would move the subtask to its own executor or compose it asynchronously instead of blocking, and add a timeout as a safety net.',
      followUps: [
        {
          prompt:
            'The same code uses `CompletableFuture.supplyAsync(..)` with no executor and `join()` inside the outer task. Why can it still hang, and on which pool?',
          difficulty: 'advanced',
          keyPoints: [
            'Without an executor argument supplyAsync uses the common ForkJoinPool, shared with parallel streams',
            'Blocking join inside tasks on that pool can occupy all its workers in the same way',
            'Pass a dedicated executor for the inner stage, or chain with thenCompose instead of joining',
          ],
        },
      ],
      prerequisites: ['ThreadPoolExecutor', 'Future.get', 'Reading a thread dump'],
      versions: [{ tech: 'Java', range: '17 to 25', note: 'Dumps captured on JDK 21.0.5 (Temurin).' }],
      references: [
        {
          title: 'Java SE 21 API: ThreadPoolExecutor',
          url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html',
          kind: 'official',
        },
        {
          title: 'Java SE 21 API: ThreadMXBean.findDeadlockedThreads (monitors and ownable synchronizers)',
          url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.management/java/lang/management/ThreadMXBean.html',
          kind: 'official',
        },
        { title: 'Java Concurrency in Practice', kind: 'book', locator: 'Section 8.1.1, Thread starvation deadlock' },
      ],
      estimatedSeconds: 210,
      review: {
        status: 'reviewed',
        method: 'docs',
        on: '2026-12-12',
        by: 'second-model',
        checks: ['claims', 'references'],
        limitations:
          'Checked by an independent model against the JDK 21 jstack, jcmd and Thread.State docs, the Spring Boot reference and Framework docs, Kleppmann (2016) and the Chubby paper; exhibits matched line by line to the recorded JDK 21.0.5 and Spring Boot 4.2.0 output. Findings applied and re-reviewed. No human expert review.',
        fingerprint: '3fb2d0983844d991',
      },
    },
    {
      id: 'concurrency-executors-051',
      tags: ['thread-dump', 'incident-response', 'liveness-probe', 'connection-pool', 'thread-starvation-deadlock'],
      difficulty: 'expert',
      format: 'case-study',
      interaction: 'open',
      title: 'Capturing thread evidence before the platform restarts the pod',
      prompt:
        'A Spring Boot checkout service on Kubernetes (JDK 21) hangs a few times a week. Each time, its liveness probe fails and the pod is restarted within about 90 seconds, and by the time anyone looks the problem is gone. The service has three places where threads can wait: the servlet request pool (200 threads), a HikariCP pool of 10 connections, and a shared fixed executor of 16 threads used for a `CompletableFuture` fan-out to three pricing calls that the request thread then `join()`s.\n\n1. How would you make sure the next hang leaves usable thread evidence, and what exactly would you capture?\n2. For each of these hypotheses, say what the dumps and metrics would show, and what would rule it out: a lock deadlock, executor tasks waiting on tasks in the same executor, connection-pool exhaustion, a downstream call with no timeout, and lock contention.\n3. Which fix would you expect for each, and what would you change about the probe?',
      explanation:
        '**Capture.** The restart is what destroys the evidence, so the plan starts there: trigger capture automatically when health checks begin to fail (a script or sidecar that runs `jcmd <pid> Thread.print -l` three times about 5 s apart and stores the files off the pod), or relax the liveness probe so the window is long enough. Capture the Hikari metrics (active, idle, pending), the executor\'s active count, queue size and completed count, the Tomcat busy-thread count and the per-dependency client latency for the same minute. Then let the restart happen.\n\n**Hypotheses.**\n\n- *Lock deadlock*: a "Found one Java-level deadlock" section; identical dumps. Ruled out by its absence (for monitor and `java.util.concurrent` lock cycles).\n- *Same-executor wait*: every worker of the fan-out executor parked in `Future.get` or `join` inside a task of that executor; queue non-empty, completed frozen. Ruled out if the workers are RUNNABLE in pricing client code or idle in the queue\'s `take`.\n- *Pool exhaustion*: many request threads TIMED_WAITING in `HikariPool.getConnection`, Hikari active = 10 and pending > 0; the holders are threads elsewhere, often in a remote call inside a transaction. Ruled out if active is below the maximum.\n- *No timeout downstream*: threads RUNNABLE in socket-read frames with `cpu=` not growing across dumps, under the pricing client. Ruled out if those frames are absent or change.\n- *Contention*: one owner and many BLOCKED waiters on the same lock id, with the owner changing and CPU growing between dumps. Ruled out by a changing picture that is not a lock.\n\nThe states can chain: a pricing call without a timeout fills the executor, request threads `join()` and hold their connections, and the Hikari pool empties. Successive dumps show where the chain starts.\n\n**Fixes.** Lock order for a deadlock; a separate executor or non-blocking composition for the same-pool wait; releasing connections before remote calls and bounding transactions for exhaustion; connect and read timeouts plus a per-request deadline for downstream calls; shorter critical sections for contention. **Probe**: liveness should check that the process can make progress, not that downstreams are healthy; a dependency failure should fail readiness, not restart the pod, otherwise restarts loop and the evidence never survives.',
      productionImplications:
        'Most "it fixed itself after a restart" incidents are left unexplained because the restart came first. Automating evidence capture on probe failure costs little and turns the next occurrence into a diagnosis. Thread names per pool, executor and connection-pool metrics on the dashboard, and timeouts on every remote call make most of these states visible before a dump is needed.',
      misconceptions: [
        {
          claim: 'Restart first: the logs will show what happened.',
          correction:
            'Logs rarely show where threads were waiting. The thread dump is the evidence, and it exists only while the stuck process does.',
        },
        {
          claim: 'If the dump reports no deadlock, the service is not stuck.',
          correction:
            'Same-executor waits, pool exhaustion and missing timeouts all hang a service without any lock cycle.',
        },
      ],
      modelAnswer:
        'First I stop the restart from destroying the evidence: when health checks start failing, a hook runs jcmd Thread.print -l three times five seconds apart and ships the files, together with Hikari active and pending, executor active, queue and completed counts, and Tomcat busy threads for the same minute. Then I compare dumps. A printed cycle is a lock deadlock. All fan-out workers parked in join inside their own executor with a frozen completed count is a same-pool wait. Request threads in HikariPool.getConnection with active at 10 is exhaustion, and I look at what the holders are doing. Threads RUNNABLE in socket reads with flat CPU mean a missing timeout. One changing owner with many BLOCKED waiters is contention. Fixes follow each: lock order, separate executor or async composition, release connections before remote calls, timeouts and deadlines, shorter critical sections. And liveness must not depend on downstreams.',
      rubric: [
        {
          id: 'capture-first',
          text: 'Captures several dumps seconds apart (jcmd Thread.print -l or jstack -l) before the restart, automatically on probe failure or by widening the probe window, and stores them off the pod',
          weight: 3,
          level: 'must',
        },
        {
          id: 'metrics-with-dumps',
          text: 'Collects executor, connection-pool and request-pool metrics for the same moments, because a dump cannot show queues, rejections or connection holders',
          weight: 3,
          level: 'must',
        },
        {
          id: 'signatures',
          text: 'Gives a correct dump signature for at least four of the five hypotheses, including that the JVM does not report same-pool waits or pool exhaustion',
          weight: 3,
          level: 'must',
        },
        {
          id: 'compare-dumps',
          text: 'Uses changes between dumps (owner, cpu=, threads that vanish) to separate progress (contention) from a frozen state',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'fixes',
          text: 'Matches a design fix to each state (lock order, separate executor or composition, release connections before remote calls, timeouts and deadlines, shorter critical sections) rather than larger pools',
          weight: 2,
          level: 'senior',
        },
        {
          id: 'chain',
          text: 'Explains how the states can chain (slow call fills the executor, request threads hold connections, the pool empties) and how successive dumps locate the start',
          weight: 2,
          level: 'staff',
        },
        {
          id: 'probe-design',
          text: 'Separates liveness from readiness so a downstream failure does not trigger restart loops that also erase the evidence',
          weight: 2,
          level: 'staff',
        },
      ],
      redFlags: [
        'Restarts first and plans to read the logs afterwards',
        'Treats RUNNABLE as proof that a thread is using CPU',
        'Expects jstack to report a pool that waits on itself or an exhausted connection pool as a deadlock',
        'Proposes larger pools as the fix for every hypothesis',
        'Relies on a single dump',
      ],
      followUps: [
        {
          prompt:
            'The dumps show 150 request threads in `HikariPool.getConnection` and 10 threads inside `PricingClient.fetch` called from a `@Transactional` method. What do you conclude and change?',
          difficulty: 'advanced',
          keyPoints: [
            'The 10 threads in the pricing call hold the 10 connections because the transaction is open during the remote call',
            'The 150 waiters are a consequence, not the cause',
            'Move the remote call out of the transaction and give it a timeout; alert on pending connections',
          ],
          modelAnswer:
            'The ten threads in the pricing call are the connection holders: the @Transactional method opened a transaction, so it holds a connection, and then made a slow remote call inside it. The 150 waiters are the consequence. I would fetch prices before opening the transaction or split the method so the transaction covers only database work, give the pricing client a timeout, and alert on Hikari pending connections and connection usage time.',
        },
      ],
      prerequisites: ['Reading a thread dump', 'Executors and Future.get', 'Connection pools', 'Kubernetes probes'],
      versions: [
        { tech: 'Java', range: '17 to 25' },
        { tech: 'HikariCP', range: '5.x to 7.x' },
      ],
      references: [
        {
          title: 'JDK 21 tools: jcmd (Thread.print)',
          url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html',
          kind: 'official',
        },
        {
          title: 'JDK 21 tools: jstack',
          url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/jstack.html',
          kind: 'official',
        },
        {
          title: 'Java SE 21 API: Thread.State',
          url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Thread.State.html',
          kind: 'official',
        },
        {
          title: 'Kubernetes: Configure Liveness, Readiness and Startup Probes',
          url: 'https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/',
          kind: 'official',
        },
      ],
      estimatedSeconds: 900,
      review: {
        status: 'reviewed',
        method: 'docs',
        on: '2026-12-12',
        by: 'second-model',
        checks: ['claims', 'references'],
        limitations:
          'Checked by an independent model against the JDK 21 jstack, jcmd and Thread.State docs, the Spring Boot reference and Framework docs, Kleppmann (2016) and the Chubby paper; exhibits matched line by line to the recorded JDK 21.0.5 and Spring Boot 4.2.0 output. Findings applied and re-reviewed. No human expert review.',
        fingerprint: '9ba356562ca74e3c',
      },
    },
  ]),
]
