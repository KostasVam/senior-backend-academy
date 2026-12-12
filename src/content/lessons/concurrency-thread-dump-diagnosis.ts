import { defineLessons } from '../define'

/**
 * Reading thread dumps: eight states that look alike in one dump and differ across successive
 * dumps. Every dump excerpt and counter below is real output from JDK 21.0.5 programs in
 * docs/verification/part7b/thread-dumps/ (record: docs/verification/part7b/thread-dumps.md).
 * Excerpts are labelled "observed" (unchanged) or "trimmed from observed" (other threads and the
 * Thread.run frames removed, nothing inside a kept line changed).
 */
export default defineLessons([
  {
    id: 'concurrency-thread-dump-diagnosis',
    title: 'Reading thread dumps: from stuck threads to a diagnosis',
    objectives: [
      { concept: 'thread', objective: 'thread-dump-states' },
      { concept: 'deadlock', objective: 'dl-diagnose' },
      { concept: 'deadlock', objective: 'dl-dump-triage' },
      { concept: 'executors-thread-pools', objective: 'ex-saturation-starvation' },
    ],
    level: 3,
    prerequisites: ['thread', 'synchronization', 'executors-thread-pools'],
    minutes: 70,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['thread', 'synchronization', 'executors-thread-pools'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: reading one dump',
        items: [{ kind: 'question', id: 'java-gc-004' }],
      },
      {
        id: 'reading-explained',
        type: 'explanation',
        title: 'What a thread dump shows, and why one dump is not enough',
        depths: {
          refresher: [
            '- Take dumps with `jcmd <pid> Thread.print -l` or `jstack -l <pid>`. `-l` adds `java.util.concurrent` locks ("Locked ownable synchronizers").',
            '- Per thread: a header (name, `cpu=`, `elapsed=`), `java.lang.Thread.State`, the stack, and lock lines: `- locked <id>`, `- waiting to lock <id>`, `- parking to wait for <id>`.',
            '- **BLOCKED** waits for a monitor (`synchronized`). **WAITING / TIMED_WAITING** waits in `park`, `wait`, `join` or `sleep`. **RUNNABLE** includes threads waiting inside native I/O.',
            '- The JVM prints `Found one Java-level deadlock` only for cycles of monitors and ownable synchronizers. A pool that waits on itself, an exhausted connection pool and starvation are never reported.',
            '- **Take several dumps a few seconds apart and compare them** before you restart anything. What changed between dumps is the diagnosis.',
          ].join('\n'),
          foundational: [
            'A thread dump is a snapshot of every Java thread in a running JVM: what each one is doing at that instant, and which locks it holds or wants. When a service stops answering, it is the cheapest evidence there is: it takes a second, it does not stop the process, and it survives only until someone restarts the process.',
            '',
            'One dump answers "where is every thread right now?". It cannot answer "is anything moving?". Eight different problems produce dumps in which many threads sit still in the same frame:',
            '',
            '- **deadlock**: threads each hold a lock another one wants, forever;',
            '- **starvation**: a thread could proceed but keeps losing the lock to another;',
            '- **blocking I/O**: threads wait for a remote system that does not answer;',
            '- **lock contention**: many threads take turns on one lock, slowly but steadily;',
            '- **executor saturation**: every worker of a pool is busy and new work is rejected;',
            '- **queued work**: callers wait for jobs that sit in a queue behind other jobs;',
            '- **tasks waiting on tasks in the same pool**: every worker waits for a subtask that no free worker can run;',
            '- **connection-pool exhaustion**: threads wait for a database connection held by threads doing something else.',
            '',
            'They need different fixes, so the first job is to tell them apart. The method is to take **two or three dumps a few seconds apart**, plus the pool and executor metrics at the same moments, and compare: does the lock owner change, does CPU time grow, do waiting threads disappear and new ones appear? Restarting first makes the symptom go away and the evidence with it.',
          ].join('\n'),
          mechanism: [
            '**Thread states are JVM states** (Thread.State, Java SE 21): BLOCKED is "waiting for a monitor lock" to enter or re-enter `synchronized`; WAITING follows `Object.wait`, `Thread.join` or `LockSupport.park` without a timeout; TIMED_WAITING follows `Thread.sleep`, the timed forms, `parkNanos` or `parkUntil`; RUNNABLE "may be waiting for other resources from the operating system". The Javadoc says they "do not reflect any operating system thread states". So a thread reading a silent socket is RUNNABLE with `cpu=0.00ms`, and a thread waiting for a `ReentrantLock`, a `Future` or, in HikariCP (as observed), a pooled connection is WAITING or TIMED_WAITING (parking), not BLOCKED. A pool implemented with `synchronized` and `wait` would show its waiters differently (BLOCKED on entry, or WAITING on the monitor), so read the frames, not only the state.',
            '',
            '**Lock lines.** `- locked <0x...> (a Class)` is a monitor the frame holds. `- waiting to lock <0x...>` is a monitor it wants (BLOCKED). `- parking to wait for <0x...> (a Class)` names the object a parked thread waits on: a `FutureTask`, a lock\'s sync object, a `SynchronousQueue$Transferer`. With `-l`, "Locked ownable synchronizers" lists `java.util.concurrent` locks the thread owns; a pool worker running a task always owns its `ThreadPoolExecutor$Worker`. The same `<0x...>` id across threads is the link between holder and waiters; ids are object addresses; a moving collector such as G1 can relocate an object, so an id is not guaranteed to stay the same between dumps. Over a few seconds it usually does, but match threads across dumps by lock class and frame as well, not by id alone.',
            '',
            '**What the deadlock detector covers.** `jstack` and `jcmd Thread.print` end with a "Found one Java-level deadlock" section when threads form a cycle of object monitors or ownable synchronizers (the same cycles `ThreadMXBean.findDeadlockedThreads` finds). A cycle that runs through a task queue or a connection pool is not a lock cycle, so it is not reported. "No deadlock found" does not mean "not stuck".',
            '',
            "**What a dump cannot show.** Queue lengths, rejected tasks, which thread holds a pooled connection, and how far each thread got between dumps. Those come from the executor's and the pool's own metrics and from application counters, read at the same times as the dumps.",
            '',
            '**Comparing dumps.** Line up the same thread across dumps (name and `nid`). For each: same frame? `cpu=` grew? same lock id, same owner? Threads that vanished finished; new ones arrived. Owner changes and CPU growth mean progress; identical dumps with flat CPU mean nothing moves.',
          ].join('\n'),
          production: [
            '- **Capture, then mitigate.** Three dumps 5 to 10 seconds apart take under a minute. Script it (`for i in 1 2 3; do jcmd $PID Thread.print -l > dump-$i.txt; sleep 5; done`) and keep the executor and connection-pool metrics for the same minute. Then restart if you must.',
            '- **Do not let the platform destroy the evidence.** A liveness probe that restarts a stuck pod also erases its threads. Capture dumps automatically when health checks start failing, or keep liveness independent of downstream dependencies.',
            '- **Group before you read.** In a dump with 200 request threads, group by state and top application frame and count. "180 threads in `HikariPool.getConnection`" is the headline; the outliers are the clue.',
            '- **Name your threads.** `order-worker-3` says which pool a thread belongs to; `pool-7-thread-3` does not. Give every executor a `ThreadFactory` with a meaningful prefix.',
            '- **Virtual threads** are not listed by `Thread.print` the same way; JEP 444 documents `jcmd <pid> Thread.dump_to_file` for them (present in `jcmd <pid> help` on JDK 21.0.5).',
            '- In tests, the concurrency-testing-and-cancellation lesson recommends a timeout on every concurrent test and a dump on timeout: the same evidence, captured by CI.',
          ].join('\n'),
        },
        simplifications: [
          'The example programs isolate one state each; real services usually show two or three at once.',
          'Native frames for socket reads are platform-specific; the captures were made on Windows.',
          'Livelock, where threads stay RUNNABLE and change state without progress, is named but not shown.',
        ],
      },
      {
        id: 'states-table',
        type: 'diagram',
        title: 'Eight states: what the dumps show and what else you need',
        purpose:
          'Notice that the right-hand column is never empty except for a deadlock: a dump narrows the hypotheses, the comparison and the metrics decide.',
        exhibit: {
          id: 'dump-signatures',
          kind: 'table',
          title: 'Signatures observed in the JDK 21 runs (docs/verification/part7b/thread-dumps.md)',
          columns: ['State', 'Threads in one dump', 'Between two dumps', 'Needed beyond the dump'],
          rows: [
            [
              'Deadlock',
              'BLOCKED; each holds the lock the other waits for; "Found one Java-level deadlock"',
              'Nothing changes',
              'Nothing: the cycle is printed',
            ],
            [
              'Starvation',
              'Owner holds the lock while working; others BLOCKED on the same id',
              "Same owner, same waiters, waiters' CPU flat",
              'Per-thread progress counters',
            ],
            [
              'Blocking I/O',
              'RUNNABLE in a socket read, cpu=0.00ms',
              'Same frame, CPU stays 0',
              'Which remote; socket and request timeouts',
            ],
            [
              'Lock contention',
              'One RUNNABLE owner, the rest BLOCKED on the same id',
              "Owner changes, everyone's CPU grows",
              'Throughput, lock hold time',
            ],
            [
              'Executor saturation',
              'Every worker inside the slow call',
              'Frames look the same (tasks changed)',
              'Active count, queue depth, rejections',
            ],
            [
              'Queued work',
              'Callers WAITING on FutureTask; workers RUNNABLE',
              'Finished callers disappear',
              'Queue depth over time',
            ],
            [
              'Same-pool wait',
              'Every worker WAITING in Future.get inside a task of that pool; no deadlock reported',
              'Nothing changes',
              'Pool size and queue (confirms)',
            ],
            [
              'Connection-pool exhaustion',
              "Waiters TIMED_WAITING in the pool's getConnection; holders elsewhere, no lock line",
              'Nothing changes within the timeout',
              'Pool active, idle and awaiting counts',
            ],
          ],
          caption: 'Derived from the observed dumps and counters of the eight programs.',
        },
        alt: "A table of eight states. Deadlock: threads BLOCKED, each holding the lock the other waits for, and the JVM prints Found one Java-level deadlock; nothing changes between dumps; nothing else is needed. Starvation: the owner holds the lock while working and others are BLOCKED on the same id; between dumps the owner and waiters are the same and the waiters use no CPU; per-thread progress counters are needed. Blocking I/O: threads RUNNABLE in a socket read with zero CPU; nothing changes; you need to know the remote and the timeouts. Lock contention: one RUNNABLE owner and the rest BLOCKED on the same id; the owner changes and everyone's CPU grows; throughput and hold time are needed. Executor saturation: every worker inside the slow call; frames look the same; active count, queue depth and rejections are needed. Queued work: callers WAITING on FutureTask and workers RUNNABLE; finished callers disappear; queue depth over time is needed. Same-pool wait: every worker WAITING in Future.get inside a task of the same pool and no deadlock is reported; nothing changes; pool size and queue confirm. Connection-pool exhaustion: waiters TIMED_WAITING in getConnection and holders elsewhere with no lock line; nothing changes within the timeout; pool active, idle and awaiting counts are needed.",
      },
      {
        id: 'deadlock-report',
        type: 'diagram',
        title: 'The one state the JVM names for you: a lock-ordering deadlock',
        purpose:
          'Read the cycle: each thread is waiting to lock the object id the other one holds. When this section is present, start here.',
        exhibit: {
          id: 'deadlock-section',
          kind: 'code',
          title: 'Deadlock report, dump 1 (observed: jstack -l, JDK 21.0.5, Deadlock.java)',
          command: 'jstack -l <pid>',
          language: 'plaintext',
          code: 'Found one Java-level deadlock:\n=============================\n"transfer-worker":\n  waiting to lock monitor 0x000001c76b770050 (object 0x00000006205ebb20, a Deadlock$AuditLock),\n  which is held by "audit-worker"\n\n"audit-worker":\n  waiting to lock monitor 0x000001c76b771fd0 (object 0x00000006205eb8d0, a Deadlock$LedgerLock),\n  which is held by "transfer-worker"\n\nJava stack information for the threads listed above:\n===================================================\n"transfer-worker":\n\tat Deadlock.transfer(Deadlock.java:24)\n\t- waiting to lock <0x00000006205ebb20> (a Deadlock$AuditLock)\n\t- locked <0x00000006205eb8d0> (a Deadlock$LedgerLock)\n\tat Deadlock$$Lambda/0x000001c72b1445e8.run(Unknown Source)\n\tat java.lang.Thread.runWith(java.base@21.0.5/Thread.java:1596)\n\tat java.lang.Thread.run(java.base@21.0.5/Thread.java:1583)\n"audit-worker":\n\tat Deadlock.audit(Deadlock.java:34)\n\t- waiting to lock <0x00000006205eb8d0> (a Deadlock$LedgerLock)\n\t- locked <0x00000006205ebb20> (a Deadlock$AuditLock)\n\tat Deadlock$$Lambda/0x000001c72b145800.run(Unknown Source)\n\tat java.lang.Thread.runWith(java.base@21.0.5/Thread.java:1596)\n\tat java.lang.Thread.run(java.base@21.0.5/Thread.java:1583)\n\nFound 1 deadlock.',
        },
        alt: 'The end of a jstack dump. Found one Java-level deadlock: transfer-worker is waiting to lock monitor object 0x00000006205ebb20, a Deadlock$AuditLock, held by audit-worker; audit-worker is waiting to lock object 0x00000006205eb8d0, a Deadlock$LedgerLock, held by transfer-worker. The Java stack section shows transfer-worker at Deadlock.transfer line 24 waiting for the AuditLock and holding the LedgerLock, and audit-worker at Deadlock.audit line 34 waiting for the LedgerLock and holding the AuditLock. Found 1 deadlock.',
      },
      {
        id: 'worked-lock-states',
        type: 'worked-example',
        title: 'Worked example: deadlock, contention or starvation?',
        problem:
          "Three processes each show threads BLOCKED on one lock. For each, decide which state it is from two dumps taken 4 s apart (dump 1 with `jstack -l`, dump 2 with `jcmd Thread.print -l`) and the program's own counters. All excerpts are trimmed from observed output of JDK 21.0.5 (programs `Deadlock.java`, `Contention.java`, `Starvation.java`).",
        assumptions: [
          'Only application threads are shown; JVM threads and the `Thread.run` frames were trimmed.',
          'Windows reports thread CPU time in steps of 15.625 ms, so 0.00 ms and 15.62 ms both mean "almost none".',
          'The starvation program simulates 100 ms of work under the lock with a sleep.',
        ],
        steps: [
          {
            text: 'Process 1, dump 1 (trimmed from observed). Both threads are BLOCKED, the dump ends with the deadlock report shown above, and dump 2 has the same frames, the same ids and `cpu=0.00ms`.',
            why: 'A printed cycle plus no change between dumps is a deadlock: nothing will ever release either lock. The fix is a single global lock order (or `tryLock` with a timeout), and recovery needs a restart, which is safe now that the evidence is saved.',
            code: {
              language: 'plaintext',
              code: '"transfer-worker" #25 [19868] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=3.19s tid=0x000001c76b16a9d0 nid=19868 waiting for monitor entry  [0x0000003b26eff000]\n   java.lang.Thread.State: BLOCKED (on object monitor)\n\tat Deadlock.transfer(Deadlock.java:24)\n\t- waiting to lock <0x00000006205ebb20> (a Deadlock$AuditLock)\n\t- locked <0x00000006205eb8d0> (a Deadlock$LedgerLock)\n\tat Deadlock$$Lambda/0x000001c72b1445e8.run(Unknown Source)',
            },
            state: 'Deadlock: cycle printed by the JVM; identical dumps.',
          },
          {
            text: 'Process 2, dump 1 then dump 2 (trimmed from observed: two of six `pricing` threads each), and the counters printed at 4 s and 8 s (observed).',
            why: "Same lock id `0x000000062067e6a0` in both dumps, but the owner changed from `pricing-5` to `pricing-4`, every thread's `cpu=` grew, and every quote counter grew. That is contention: the lock is a bottleneck, not a trap. The fix is to shorten or split the critical section, not to restart.",
            code: {
              language: 'plaintext',
              code: '# dump 1\n"pricing-5" #29 [28400] daemon prio=5 os_prio=0 cpu=578.12ms elapsed=3.13s tid=0x000002017340a370 nid=28400 runnable  [0x000000dc1d5fe000]\n   java.lang.Thread.State: RUNNABLE\n\tat Contention.spin(Contention.java:23)\n\tat Contention.quoteForever(Contention.java:30)\n\t- locked <0x000000062067e6a0> (a Contention$RateTable)\n\tat Contention.lambda$main$0(Contention.java:40)\n\tat Contention$$Lambda/0x000002012e14c3f0.run(Unknown Source)\n\n"pricing-1" #25 [11056] daemon prio=5 os_prio=0 cpu=296.88ms elapsed=3.13s tid=0x0000020172ef8830 nid=11056 waiting for monitor entry  [0x000000dc1d1ff000]\n   java.lang.Thread.State: BLOCKED (on object monitor)\n\tat Contention.quoteForever(Contention.java:30)\n\t- waiting to lock <0x000000062067e6a0> (a Contention$RateTable)\n\tat Contention.lambda$main$0(Contention.java:40)\n\tat Contention$$Lambda/0x000002012e14c3f0.run(Unknown Source)\n\n# dump 2\n"pricing-4" #28 [28332] daemon prio=5 os_prio=0 cpu=1531.25ms elapsed=7.31s tid=0x0000020172bd6870 nid=28332 runnable  [0x000000dc1d4fe000]\n   java.lang.Thread.State: RUNNABLE\n\tat Contention.spin(Contention.java:23)\n\tat Contention.quoteForever(Contention.java:30)\n\t- locked <0x000000062067e6a0> (a Contention$RateTable)\n\tat Contention.lambda$main$0(Contention.java:40)\n\tat Contention$$Lambda/0x000002012e14c3f0.run(Unknown Source)\n\n"pricing-5" #29 [28400] daemon prio=5 os_prio=0 cpu=1437.50ms elapsed=7.31s tid=0x000002017340a370 nid=28400 waiting for monitor entry  [0x000000dc1d5ff000]\n   java.lang.Thread.State: BLOCKED (on object monitor)\n\tat Contention.quoteForever(Contention.java:30)\n\t- waiting to lock <0x000000062067e6a0> (a Contention$RateTable)\n\tat Contention.lambda$main$0(Contention.java:40)\n\tat Contention$$Lambda/0x000002012e14c3f0.run(Unknown Source)\n\n# counters\n11:24:26 t=4s quotes per thread: 192 188 394 384 409 374\n11:24:30 t=8s quotes per thread: 389 386 790 780 804 769',
            },
            state: 'Contention: owner changes, everyone progresses (quotes per thread 192 to 389, 394 to 790, ...).',
          },
          {
            text: 'Process 3, dump 1 then dump 2 (trimmed from observed) and its counters (observed). The owner sleeps inside `synchronized` and both readers are BLOCKED on its lock in both dumps. Is this a deadlock, contention, or something else, and what fix follows?',
            why: 'The same picture in one dump could be contention. Only the comparison and the counters separate them.',
            learnerCompletes: true,
            code: {
              language: 'plaintext',
              code: '# dump 1\n"batch-exporter" #25 [28092] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=3.28s tid=0x000001eec53abc10 nid=28092 waiting on condition  [0x00000033052ff000]\n   java.lang.Thread.State: TIMED_WAITING (sleeping)\n\tat java.lang.Thread.sleep0(java.base@21.0.5/Native Method)\n\tat java.lang.Thread.sleep(java.base@21.0.5/Thread.java:509)\n\tat Starvation.sleepQuietly(Starvation.java:40)\n\tat Starvation.exportForever(Starvation.java:23)\n\t- locked <0x00000006205f3ef0> (a Starvation$ReportCache)\n\tat Starvation$$Lambda/0x000001ee81140bf0.run(Unknown Source)\n\n"report-reader-1" #26 [28612] daemon prio=5 os_prio=0 cpu=15.62ms elapsed=3.22s tid=0x000001eec562a680 nid=28612 waiting for monitor entry  [0x00000033053ff000]\n   java.lang.Thread.State: BLOCKED (on object monitor)\n\tat Starvation.readForever(Starvation.java:32)\n\t- waiting to lock <0x00000006205f3ef0> (a Starvation$ReportCache)\n\tat Starvation$$Lambda/0x000001ee81141800.run(Unknown Source)\n\n# dump 2\n"batch-exporter" #25 [28092] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=7.54s tid=0x000001eec53abc10 nid=28092 waiting on condition  [0x00000033052ff000]\n   java.lang.Thread.State: TIMED_WAITING (sleeping)\n\tat java.lang.Thread.sleep0(java.base@21.0.5/Native Method)\n\tat java.lang.Thread.sleep(java.base@21.0.5/Thread.java:509)\n\tat Starvation.sleepQuietly(Starvation.java:40)\n\tat Starvation.exportForever(Starvation.java:23)\n\t- locked <0x00000006205f3ef0> (a Starvation$ReportCache)\n\tat Starvation$$Lambda/0x000001ee81140bf0.run(Unknown Source)\n\n"report-reader-1" #26 [28612] daemon prio=5 os_prio=0 cpu=15.62ms elapsed=7.47s tid=0x000001eec562a680 nid=28612 waiting for monitor entry  [0x00000033053ff000]\n   java.lang.Thread.State: BLOCKED (on object monitor)\n\tat Starvation.readForever(Starvation.java:32)\n\t- waiting to lock <0x00000006205f3ef0> (a Starvation$ReportCache)\n\tat Starvation$$Lambda/0x000001ee81141800.run(Unknown Source)\n\n"report-reader-2" #27 [2456] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=7.47s tid=0x000001eec562ace0 nid=2456 waiting for monitor entry  [0x00000033054ff000]\n   java.lang.Thread.State: BLOCKED (on object monitor)\n\tat Starvation.readForever(Starvation.java:32)\n\t- waiting to lock <0x00000006205f3ef0> (a Starvation$ReportCache)\n\tat Starvation$$Lambda/0x000001ee81141800.run(Unknown Source)\n\n# counters\n11:24:03 t=2s exporter turns=20 reader turns=0\n11:24:04 [capture] dump 1 taken with jstack -l\n11:24:05 t=4s exporter turns=38 reader turns=2\n11:24:07 t=6s exporter turns=57 reader turns=2\n11:24:08 [capture] dump 2 taken with jcmd Thread.print -l\n11:24:09 t=8s exporter turns=75 reader turns=4',
            },
            state:
              "Starvation. Not a deadlock: no cycle is reported and the readers do get the lock now and then (reader turns 0, 2, 2, 4 at 2, 4, 6, 8 s). Not ordinary contention: the owner is the same thread in both dumps and the readers' CPU is flat while the exporter took 75 turns. The exporter releases the lock and takes it straight back, and intrinsic locks promise no fairness. Fix: do the slow work outside the lock (copy, then publish), or give the exporter a pause; a fair `ReentrantLock(true)` also works but costs throughput.",
          },
        ],
        result:
          'All three show BLOCKED threads on one lock id. The printed cycle and frozen dumps identify the deadlock; a changing owner and growing CPU identify contention; a fixed owner, flat waiters and lopsided progress counters identify starvation. None of these could be told apart from a single dump without the deadlock section.',
        incorrectApproach: {
          approach:
            'Restart the service as soon as a dump shows BLOCKED threads, and add a bigger thread pool so requests have somewhere to run.',
          whyItFails:
            'The restart erases the only evidence and the problem returns: the deadlock with the next unlucky interleaving, the starvation and the contention at the next load peak. More threads add more waiters on the same lock and make contention and starvation worse.',
        },
      },
      {
        id: 'worked-io-and-saturation',
        type: 'worked-example',
        title: 'Worked example: RUNNABLE but waiting, and a pool that is full',
        problem:
          'Two processes have threads that do not progress, and none of them is BLOCKED. Interpret each from dumps and counters trimmed from observed output of `BlockingIo.java` and `Saturation.java` (JDK 21.0.5).',
        assumptions: [
          'The partner server in the I/O program accepts connections and never answers; the clients set no read timeout.',
          'The saturation program sends 20 tasks per second to a pool of 4 with a queue of 8; each task takes 2 s, simulated with a sleep.',
        ],
        steps: [
          {
            text: 'Process 1, dump 1 (trimmed from observed). Dump 2 has the same frames; its header line is `"inventory-client-1" #26 [1028] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=7.33s tid=0x000001e76d59cf90 nid=1028 runnable  [0x00000062a5cff000]`.',
            why: 'RUNNABLE with `cpu=0.00ms` in both dumps, deep in a native socket read: the thread is waiting on the network, which Thread.State counts as RUNNABLE. A CPU-bound thread would show growing `cpu=`. The question is now "which remote, and why no timeout?", not "which lock?".',
            code: {
              language: 'plaintext',
              code: '"inventory-client-1" #26 [1028] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=3.14s tid=0x000001e76d59cf90 nid=1028 runnable  [0x00000062a5cff000]\n   java.lang.Thread.State: RUNNABLE\n\tat sun.nio.ch.SocketDispatcher.read0(java.base@21.0.5/Native Method)\n\tat sun.nio.ch.SocketDispatcher.read(java.base@21.0.5/SocketDispatcher.java:46)\n\tat sun.nio.ch.NioSocketImpl.tryRead(java.base@21.0.5/NioSocketImpl.java:256)\n\tat sun.nio.ch.NioSocketImpl.implRead(java.base@21.0.5/NioSocketImpl.java:307)\n\tat sun.nio.ch.NioSocketImpl.read(java.base@21.0.5/NioSocketImpl.java:346)\n\tat sun.nio.ch.NioSocketImpl$1.read(java.base@21.0.5/NioSocketImpl.java:796)\n\tat java.net.Socket$SocketInputStream.read(java.base@21.0.5/Socket.java:1099)\n\tat java.net.Socket$SocketInputStream.read(java.base@21.0.5/Socket.java:1093)\n\tat BlockingIo.fetchStock(BlockingIo.java:36)\n\tat BlockingIo.lambda$main$1(BlockingIo.java:49)\n\tat BlockingIo$$Lambda/0x000001e701154410.run(Unknown Source)',
            },
            state:
              'Blocking I/O: RUNNABLE, no CPU, same frame in both dumps. Fix: connect and read timeouts on the client, then a deadline per request.',
          },
          {
            text: 'Process 2, dump 1 (trimmed from observed: two of the four workers; the other two are identical), and the executor counters (observed).',
            why: "Every worker is inside the slow call, each owning its `ThreadPoolExecutor$Worker`. The dump alone cannot show the queue; the counters show it full (7 to 8 of 8) and rejections climbing by about 14 per second, while completions advance by about 2 per second, the pool's whole capacity (4 workers / 2 s).",
            code: {
              language: 'plaintext',
              code: '"export-worker-1" #26 [25716] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=3.13s tid=0x000001b49dee62e0 nid=25716 waiting on condition  [0x00000071169ff000]\n   java.lang.Thread.State: TIMED_WAITING (sleeping)\n\tat java.lang.Thread.sleep0(java.base@21.0.5/Native Method)\n\tat java.lang.Thread.sleep(java.base@21.0.5/Thread.java:509)\n\tat Saturation.callSlowPartner(Saturation.java:23)\n\tat Saturation$$Lambda/0x000001b459155800.run(Unknown Source)\n\tat java.util.concurrent.ThreadPoolExecutor.runWorker(java.base@21.0.5/ThreadPoolExecutor.java:1144)\n\tat java.util.concurrent.ThreadPoolExecutor$Worker.run(java.base@21.0.5/ThreadPoolExecutor.java:642)\n\n   Locked ownable synchronizers:\n\t- <0x00000006200018a0> (a java.util.concurrent.ThreadPoolExecutor$Worker)\n\n"export-worker-4" #29 [2192] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=2.94s tid=0x000001b49d4261f0 nid=2192 waiting on condition  [0x0000007116cfe000]\n   java.lang.Thread.State: TIMED_WAITING (sleeping)\n\tat java.lang.Thread.sleep0(java.base@21.0.5/Native Method)\n\tat java.lang.Thread.sleep(java.base@21.0.5/Thread.java:509)\n\tat Saturation.callSlowPartner(Saturation.java:23)\n\tat Saturation$$Lambda/0x000001b459155800.run(Unknown Source)\n\tat java.util.concurrent.ThreadPoolExecutor.runWorker(java.base@21.0.5/ThreadPoolExecutor.java:1144)\n\tat java.util.concurrent.ThreadPoolExecutor$Worker.run(java.base@21.0.5/ThreadPoolExecutor.java:642)\n\n   Locked ownable synchronizers:\n\t- <0x0000000620002b10> (a java.util.concurrent.ThreadPoolExecutor$Worker)\n\n# executor counters\n11:24:34 t=2s active=3 poolSize=4 queued=7 completed=1 rejected=21\n11:24:35 [capture] dump 1 taken with jstack -l\n11:24:36 t=4s active=4 poolSize=4 queued=8 completed=4 rejected=49\n11:24:38 t=6s active=4 poolSize=4 queued=7 completed=9 rejected=78\n11:24:40 [capture] dump 2 taken with jcmd Thread.print -l\n11:24:40 t=8s active=4 poolSize=4 queued=7 completed=13 rejected=106',
            },
            state: 'Executor saturation: all workers busy, queue full, rejections rising, completions at capacity.',
          },
          {
            text: 'Both processes would look "stuck" to a caller. Which numbers would you put on a dashboard so that each is recognised without a dump next time?',
            why: 'A dump is the evidence of last resort; the steady-state signals should point at the state first.',
            learnerCompletes: true,
            state:
              'For blocking I/O: client call latency and timeouts per remote, and in-flight calls per remote. For saturation: executor active count against pool size, queue depth, rejected count and task wait time (time from submit to start). Both together explain most "the service is hanging" pages.',
          },
        ],
        result:
          'A RUNNABLE thread with flat CPU in a socket read waits on I/O; the fix is timeouts. A pool whose workers are all in the same slow call, with a full queue and rejections, is saturated; the fix is to make the call faster or bounded, isolate it in its own pool, and shed load early, not to grow the queue. The thread-pool-saturation visualizer lets you vary arrival rate, service time, pool size and queue bound and watch the same counters.',
        incorrectApproach: {
          approach:
            'Treat every RUNNABLE thread as busy and every TIMED_WAITING thread as idle, and conclude that the I/O program is CPU-bound and the saturated pool has spare capacity.',
          whyItFails:
            'Thread states are JVM states, not CPU use. The I/O threads use no CPU, and the saturated workers are "sleeping" only because the slow dependency is simulated with sleep; in a real service they would sit in that client\'s frames. Read `cpu=` across dumps and the executor metrics, not the state name alone.',
        },
      },
      {
        id: 'worked-futures',
        type: 'worked-example',
        title: 'Worked example: callers waiting on futures, draining or deadlocked?',
        problem:
          "In two processes, threads are parked in `FutureTask.get`. In one, request threads wait for jobs on a pool of 2 (`QueuedWork.java`); in the other, the pool's own workers wait for subtasks they submitted to the same pool (`SamePoolWait.java`). Excerpts are trimmed from observed JDK 21.0.5 output.",
        assumptions: [
          'Both pools are fixed pools of 2 with an unbounded queue, from `Executors.newFixedThreadPool(2, factory)`.',
          'The report jobs take about 3 s of CPU each; six callers submit one job each.',
        ],
        steps: [
          {
            text: 'Queued work, dump 1 (trimmed from observed: one of four waiting callers and one of two workers). Dump 2 lists only these threads (observed header lines), and the program printed the counters below (observed).',
            why: 'Callers wait on different FutureTask ids while both workers are RUNNABLE in `buildReport` with CPU growing (about 2.7 s to 6.6 s). Between the dumps `request-3` and `request-4` disappeared: their jobs finished. The queue is draining. Latency for the last caller is queue time plus run time, about 9 s here.',
            code: {
              language: 'plaintext',
              code: '# dump 1\n"request-3" #27 [15588] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=3.14s tid=0x0000022ffcef8a90 nid=15588 waiting on condition  [0x00000095e97ff000]\n   java.lang.Thread.State: WAITING (parking)\n\tat jdk.internal.misc.Unsafe.park(java.base@21.0.5/Native Method)\n\t- parking to wait for  <0x00000006200a6c60> (a java.util.concurrent.FutureTask)\n\tat java.util.concurrent.locks.LockSupport.park(java.base@21.0.5/LockSupport.java:221)\n\tat java.util.concurrent.FutureTask.awaitDone(java.base@21.0.5/FutureTask.java:500)\n\tat java.util.concurrent.FutureTask.get(java.base@21.0.5/FutureTask.java:190)\n\tat QueuedWork.lambda$main$2(QueuedWork.java:40)\n\tat QueuedWork$$Lambda/0x0000022f81150c10.run(Unknown Source)\n\n"report-worker-1" #31 [2216] daemon prio=5 os_prio=0 cpu=2687.50ms elapsed=3.14s tid=0x0000022ffcf1a5a0 nid=2216 runnable  [0x00000095e9bfe000]\n   java.lang.Thread.State: RUNNABLE\n\tat QueuedWork.buildReport(QueuedWork.java:22)\n\tat QueuedWork.lambda$main$1(QueuedWork.java:39)\n\tat QueuedWork$$Lambda/0x0000022f81158800.call(Unknown Source)\n\tat java.util.concurrent.FutureTask.run(java.base@21.0.5/FutureTask.java:317)\n\tat java.util.concurrent.ThreadPoolExecutor.runWorker(java.base@21.0.5/ThreadPoolExecutor.java:1144)\n\tat java.util.concurrent.ThreadPoolExecutor$Worker.run(java.base@21.0.5/ThreadPoolExecutor.java:642)\n\n   Locked ownable synchronizers:\n\t- <0x0000000620064e50> (a java.util.concurrent.ThreadPoolExecutor$Worker)\n\n# dump 2: thread header lines\n"request-5" #29 [12832] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=7.31s tid=0x0000022ffd9b4590 nid=12832 waiting on condition  [0x00000095e99ff000]\n"request-6" #30 [5064] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=7.31s tid=0x0000022ffcf19730 nid=5064 waiting on condition  [0x00000095e9aff000]\n"report-worker-1" #31 [2216] daemon prio=5 os_prio=0 cpu=6640.62ms elapsed=7.31s tid=0x0000022ffcf1a5a0 nid=2216 runnable  [0x00000095e9bfe000]\n"report-worker-2" #32 [19720] daemon prio=5 os_prio=0 cpu=6546.88ms elapsed=7.31s tid=0x0000022ffc7fe540 nid=19720 runnable  [0x00000095e9cfe000]\n\n# counters\n11:24:45 t=2s active=2 queued=4 finished=0\n11:24:46 request-1 got report 8\n11:24:46 request-2 got report 169\n11:24:46 [capture] dump 1 taken with jstack -l\n11:24:47 t=4s active=2 queued=2 finished=2\n11:24:49 request-3 got report 210\n11:24:49 request-4 got report 200\n11:24:49 t=6s active=2 queued=0 finished=4\n11:24:50 [capture] dump 2 taken with jcmd Thread.print -l\n11:24:51 t=8s active=2 queued=0 finished=4\n11:24:52 request-5 got report 147\n11:24:52 request-6 got report 19',
            },
            state: 'Queued work: progress visible as vanishing callers and falling queue depth (4, 2, 0).',
          },
          {
            text: 'Same-pool wait, dump 1 (trimmed from observed). Dump 2 is identical apart from `elapsed=`; neither dump has a deadlock section; the counters never change (observed).',
            why: 'Both workers of the pool are parked in `Future.get` inside `priceOrder`, a task running on that same pool (`FutureTask.run` and `ThreadPoolExecutor.runWorker` below it). The subtasks they wait for are the 2 queued items, and no worker is free to run them. It is a deadlock through the queue, which the JVM does not detect.',
            code: {
              language: 'plaintext',
              code: '"order-worker-1" #25 [20424] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=3.13s tid=0x000001c8148c5540 nid=20424 waiting on condition  [0x000000c2e11fe000]\n   java.lang.Thread.State: WAITING (parking)\n\tat jdk.internal.misc.Unsafe.park(java.base@21.0.5/Native Method)\n\t- parking to wait for  <0x00000006207f1ba0> (a java.util.concurrent.FutureTask)\n\tat java.util.concurrent.locks.LockSupport.park(java.base@21.0.5/LockSupport.java:221)\n\tat java.util.concurrent.FutureTask.awaitDone(java.base@21.0.5/FutureTask.java:500)\n\tat java.util.concurrent.FutureTask.get(java.base@21.0.5/FutureTask.java:190)\n\tat SamePoolWait.priceOrder(SamePoolWait.java:26)\n\tat SamePoolWait.lambda$main$2(SamePoolWait.java:39)\n\tat SamePoolWait$$Lambda/0x000001c7cf154410.call(Unknown Source)\n\tat java.util.concurrent.FutureTask.run(java.base@21.0.5/FutureTask.java:317)\n\tat java.util.concurrent.ThreadPoolExecutor.runWorker(java.base@21.0.5/ThreadPoolExecutor.java:1144)\n\tat java.util.concurrent.ThreadPoolExecutor$Worker.run(java.base@21.0.5/ThreadPoolExecutor.java:642)\n\n   Locked ownable synchronizers:\n\t- <0x00000006207998a0> (a java.util.concurrent.ThreadPoolExecutor$Worker)\n\n"order-worker-2" #26 [19688] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=3.13s tid=0x000001c814254390 nid=19688 waiting on condition  [0x000000c2e12fe000]\n   java.lang.Thread.State: WAITING (parking)\n\tat jdk.internal.misc.Unsafe.park(java.base@21.0.5/Native Method)\n\t- parking to wait for  <0x0000000620001dc0> (a java.util.concurrent.FutureTask)\n\tat java.util.concurrent.locks.LockSupport.park(java.base@21.0.5/LockSupport.java:221)\n\tat java.util.concurrent.FutureTask.awaitDone(java.base@21.0.5/FutureTask.java:500)\n\tat java.util.concurrent.FutureTask.get(java.base@21.0.5/FutureTask.java:190)\n\tat SamePoolWait.priceOrder(SamePoolWait.java:26)\n\tat SamePoolWait.lambda$main$2(SamePoolWait.java:39)\n\tat SamePoolWait$$Lambda/0x000001c7cf154410.call(Unknown Source)\n\tat java.util.concurrent.FutureTask.run(java.base@21.0.5/FutureTask.java:317)\n\tat java.util.concurrent.ThreadPoolExecutor.runWorker(java.base@21.0.5/ThreadPoolExecutor.java:1144)\n\tat java.util.concurrent.ThreadPoolExecutor$Worker.run(java.base@21.0.5/ThreadPoolExecutor.java:642)\n\n   Locked ownable synchronizers:\n\t- <0x000000062079a618> (a java.util.concurrent.ThreadPoolExecutor$Worker)\n\n# counters\n11:24:55 t=2s active=2 queued=2 completed=0\n11:24:56 [capture] dump 1 taken with jstack -l\n11:24:57 t=4s active=2 queued=2 completed=0\n11:24:59 t=6s active=2 queued=2 completed=0\n11:25:01 [capture] dump 2 taken with jcmd Thread.print -l\n11:25:01 t=8s active=2 queued=2 completed=0',
            },
            state:
              'Same-pool wait (thread-starvation deadlock): every worker waits on work queued behind it; completed stays 0.',
          },
          {
            text: 'Name two fixes for the same-pool wait and say why "make the pool bigger" is not one of them.',
            why: 'The fix must remove the dependency of a task on a queue position in its own pool.',
            learnerCompletes: true,
            state:
              'Run the subtasks on a separate executor, or do not block inside the pool: compose with `thenCompose`/`thenApply` so no worker waits, or call `loadTaxRate` directly when it is cheap. A bigger pool only raises the number of concurrent outer tasks needed to fill every worker; under load the same state returns.',
          },
        ],
        result:
          'Parked callers plus busy workers plus shrinking waiters is queued work, a capacity problem. Parked workers of one pool waiting on futures from that pool, identical dumps and a frozen completed count is a same-pool deadlock, a design problem. The JVM reports neither.',
        incorrectApproach: {
          approach:
            'Conclude that there is no deadlock because the dump does not contain "Found one Java-level deadlock", and wait for the queue to drain.',
          whyItFails:
            "The detector only sees monitors and ownable synchronizers. In the same-pool case the cycle runs through the executor's queue, so it is never reported and never drains; only the frames (workers waiting inside tasks of their own pool) and the frozen counters show it.",
        },
      },
      {
        id: 'worked-connection-pool',
        type: 'worked-example',
        title: 'Worked example: threads waiting for a database connection',
        problem:
          "Three `checkout` threads are stuck and two `order-sync` threads are sleeping. The application uses HikariCP 7.1.0 with `maximumPoolSize` 2 and `connectionTimeout` 30 s. Interpret the dump (trimmed from observed: `PoolExhaustion.java`, JDK 21.0.5) and the pool's own counters (observed).",
        assumptions: [
          'The `order-sync` threads borrowed their connections in a try-with-resources block before calling the slow remote service (simulated with a 60 s sleep).',
          'Dump 2, 4 s later, shows the same frames for all five threads.',
        ],
        steps: [
          {
            text: 'Read a waiter (trimmed from observed). Dump 2 shows all three `checkout` threads in exactly this frame, parked on the same `SynchronousQueue$Transferer` id.',
            why: 'TIMED_WAITING (parking) under `ConcurrentBag.borrow` and `HikariPool.getConnection`: the thread is waiting for a connection, with a deadline (the connection timeout). Not BLOCKED, and no lock id points at a holder.',
            code: {
              language: 'plaintext',
              code: '"checkout-1" #29 [23732] daemon prio=5 os_prio=0 cpu=0.00ms elapsed=3.13s tid=0x000002191c3125f0 nid=23732 waiting on condition  [0x00000097101fe000]\n   java.lang.Thread.State: TIMED_WAITING (parking)\n\tat jdk.internal.misc.Unsafe.park(java.base@21.0.5/Native Method)\n\t- parking to wait for  <0x0000000620b432b0> (a java.util.concurrent.SynchronousQueue$Transferer)\n\tat java.util.concurrent.locks.LockSupport.parkNanos(java.base@21.0.5/LockSupport.java:410)\n\tat java.util.concurrent.LinkedTransferQueue$DualNode.await(java.base@21.0.5/LinkedTransferQueue.java:452)\n\tat java.util.concurrent.LinkedTransferQueue.xfer(java.base@21.0.5/LinkedTransferQueue.java:613)\n\tat java.util.concurrent.SynchronousQueue.xfer(java.base@21.0.5/SynchronousQueue.java:235)\n\tat java.util.concurrent.SynchronousQueue.poll(java.base@21.0.5/SynchronousQueue.java:338)\n\tat com.zaxxer.hikari.util.ConcurrentBag.borrow(ConcurrentBag.java:192)\n\tat com.zaxxer.hikari.pool.HikariPool.getConnection(HikariPool.java:160)\n\tat com.zaxxer.hikari.pool.HikariPool.getConnection(HikariPool.java:142)\n\tat com.zaxxer.hikari.HikariDataSource.getConnection(HikariDataSource.java:99)\n\tat PoolExhaustion.checkout(PoolExhaustion.java:33)\n\tat PoolExhaustion$$Lambda/0x00000218d814c408.run(Unknown Source)',
            },
          },
          {
            text: 'Read a suspected holder (trimmed from observed) and the pool counters (observed).',
            why: 'The pool reports 2 active, 0 idle, 3 awaiting at every sample: exhausted. The dump cannot say who holds the connections, because a pooled connection is neither a monitor nor an ownable synchronizer. The holders are found by reading the code at their frames: `syncOrders` line 25 is inside the `try (Connection c = ...)` block.',
            code: {
              language: 'plaintext',
              code: '"order-sync-1" #26 [5572] daemon prio=5 os_prio=0 cpu=15.62ms elapsed=3.63s tid=0x000002191d50b490 nid=5572 waiting on condition  [0x00000097108ff000]\n   java.lang.Thread.State: TIMED_WAITING (sleeping)\n\tat java.lang.Thread.sleep0(java.base@21.0.5/Native Method)\n\tat java.lang.Thread.sleep(java.base@21.0.5/Thread.java:509)\n\tat PoolExhaustion.slowRemoteCall(PoolExhaustion.java:19)\n\tat PoolExhaustion.syncOrders(PoolExhaustion.java:25)\n\tat PoolExhaustion$$Lambda/0x00000218d814c1f8.run(Unknown Source)\n\n# HikariPoolMXBean counters\n11:25:07 t=2s active=2 idle=0 total=2 awaiting=3\n11:25:08 [capture] dump 1 taken with jstack -l\n11:25:09 t=4s active=2 idle=0 total=2 awaiting=3\n11:25:11 t=6s active=2 idle=0 total=2 awaiting=3\n11:25:12 [capture] dump 2 taken with jcmd Thread.print -l\n11:25:13 t=8s active=2 idle=0 total=2 awaiting=3',
            },
            state:
              'Connection-pool exhaustion: waiters in getConnection, holders doing slow non-database work while holding a connection.',
          },
          {
            text: 'What would you change, and what would raising `maximumPoolSize` to 20 do?',
            why: 'The cause is what holders do while they hold a connection, not the pool size.',
            learnerCompletes: true,
            state:
              "Release the connection before the remote call (finish the database work, close, then call out), give the remote call a timeout, and alert on awaiting threads and on connection usage time. A bigger pool only lets 20 threads hold connections during slow calls, and moves the pressure to the database's connection limit.",
          },
        ],
        result:
          "Threads parked in the pool's `getConnection` plus pool metrics at maximum with waiters is exhaustion. The dump shows who waits; the code at the other threads' frames, or the pool's leak detection, shows who holds. The usual cause is a connection held across slow non-database work or a long transaction.",
        incorrectApproach: {
          approach:
            'Look for a `- locked` line naming the connection, find none, and conclude that the database is down because threads are "waiting for the database".',
          whyItFails:
            "The pool holds no lock on behalf of a borrower, so no lock line exists. The threads wait for the pool, not for the database: they are parked in `HikariPool.getConnection`, not in a JDBC call. Pool metrics and the holders' frames separate the two.",
        },
      },
      {
        id: 'apply-starvation',
        type: 'application',
        title: 'Application: a lock that is never free for long',
        item: { kind: 'question', id: 'concurrency-locks-050' },
      },
      {
        id: 'apply-same-pool',
        type: 'application',
        title: 'Application: an order pool that stopped completing',
        item: { kind: 'question', id: 'concurrency-executors-050' },
      },
      {
        id: 'transfer-capture-plan',
        type: 'transfer',
        title: 'Transfer: capture before the restart, in a service with three pools',
        item: { kind: 'question', id: 'concurrency-executors-051' },
        shift:
          'From reading dumps someone else captured to planning the capture yourself under a liveness-probe deadline, in a service where a request pool, a connection pool and a shared executor interact.',
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Take two or three dumps seconds apart (`jcmd <pid> Thread.print -l`), with pool and executor metrics, before restarting.',
          'Compare: owner changes and growing CPU mean progress (contention, queued work); identical dumps and flat CPU mean nothing moves (deadlock, same-pool wait, exhaustion within its timeout, blocking I/O).',
          'Thread states are JVM states: RUNNABLE can be a thread waiting on a socket; pools, futures and j.u.c locks show WAITING or TIMED_WAITING (parking), not BLOCKED.',
          'The JVM reports only monitor and ownable-synchronizer cycles. A pool waiting on itself and an exhausted connection pool are never reported.',
          'Starvation looks like contention in one dump: same owner, flat waiters and lopsided progress counters give it away.',
          'Most fixes are design fixes: lock order, shorter critical sections, timeouts, separate executors, releasing connections before slow calls. A bigger pool rarely is one.',
        ],
      },
    ],
    completion: { attempt: ['quick-check', 'apply-starvation', 'apply-same-pool', 'transfer-capture-plan'] },
    resources: [
      { kind: 'visualizer', id: 'thread-pool-saturation' },
      { kind: 'lesson', id: 'concurrency-testing-and-cancellation' },
      { kind: 'lesson', id: 'concurrency-synchronization-and-thread-pools' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked by an independent model against the JDK 21 jstack, jcmd and Thread.State docs, the Spring Boot reference and Framework docs, Kleppmann (2016) and the Chubby paper; exhibits matched line by line to the recorded JDK 21.0.5 and Spring Boot 4.2.0 output. Findings applied and re-reviewed. No human expert review.',
      fingerprint: '88f82d5f48be8a3e',
    },
  },
])
