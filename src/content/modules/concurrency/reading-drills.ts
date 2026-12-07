import { code, defineQuestions } from '@/content/define'

const lockDrills = defineQuestions('concurrency', 'locks-atomics', [
  {
    id: 'concurrency-locks-010',
    tags: ['diagnostics-reading', 'thread-dump', 'deadlock', 'reentrantlock', 'synchronized', 'lock-ordering'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'multi',
    title: 'A deadlock report that mixes a monitor and a ReentrantLock',
    prompt:
      'A ledger service on JDK 21 stops posting entries. Two request threads and a scheduled flusher are involved; the rest of the service is idle. The exhibit is an excerpt of `jcmd <pid> Thread.print -l`, ending with the deadlock report. `AccountBook.post` is a `synchronized` method; `PostingBatch` guards its buffer with a `ReentrantLock`.\n\nWhich statements does the dump support? Select all that apply.',
    exhibits: [
      {
        id: 'dump',
        kind: 'code',
        language: 'plaintext',
        title: 'jcmd <pid> Thread.print -l (excerpt, JDK frames abbreviated)',
        code: code`
          "http-nio-8080-exec-3" #47 [28411] daemon prio=5 os_prio=0 cpu=1822.41ms elapsed=3912.50s tid=0x00007f1c4c0a3000 nid=28411 waiting on condition  [0x00007f1bf1ffa000]
             java.lang.Thread.State: WAITING (parking)
          	at jdk.internal.misc.Unsafe.park(java.base@21.0.5/Native Method)
          	- parking to wait for  <0x00000000e2a41b18> (a java.util.concurrent.locks.ReentrantLock$NonfairSync)
          	...
          	at java.util.concurrent.locks.ReentrantLock.lock(java.base@21.0.5/ReentrantLock.java:322)
          	at com.example.ledger.PostingBatch.append(PostingBatch.java:57)
          	at com.example.ledger.AccountBook.post(AccountBook.java:88)
          	- locked <0x00000000e2a39f40> (a com.example.ledger.AccountBook)
          	at com.example.ledger.PostingService.post(PostingService.java:51)

          "http-nio-8080-exec-7" #51 [28415] daemon prio=5 os_prio=0 cpu=96.30ms elapsed=3912.49s tid=0x00007f1c4c0b1800 nid=28415 waiting for monitor entry  [0x00007f1bf0dfa000]
             java.lang.Thread.State: BLOCKED (on object monitor)
          	at com.example.ledger.AccountBook.post(AccountBook.java:86)
          	- waiting to lock <0x00000000e2a39f40> (a com.example.ledger.AccountBook)
          	at com.example.ledger.PostingService.post(PostingService.java:51)

          "ledger-flush-1" #52 [28420] prio=5 os_prio=0 cpu=240.77ms elapsed=3912.40s tid=0x00007f1c4c0c9000 nid=28420 waiting for monitor entry  [0x00007f1bf09f9000]
             java.lang.Thread.State: BLOCKED (on object monitor)
          	at com.example.ledger.AccountBook.snapshot(AccountBook.java:131)
          	- waiting to lock <0x00000000e2a39f40> (a com.example.ledger.AccountBook)
          	at com.example.ledger.PostingBatch.flush(PostingBatch.java:74)
          	at com.example.ledger.FlushScheduler.lambda$start$0(FlushScheduler.java:29)
          	...
             Locked ownable synchronizers:
          	- <0x00000000e2a41b18> (a java.util.concurrent.locks.ReentrantLock$NonfairSync)

          Found one Java-level deadlock:
          =============================
          "http-nio-8080-exec-3":
            waiting for ownable synchronizer 0x00000000e2a41b18, (a java.util.concurrent.locks.ReentrantLock$NonfairSync),
            which is held by "ledger-flush-1"

          "ledger-flush-1":
            waiting to lock monitor 0x00007f1b9c004a80 (object 0x00000000e2a39f40, a com.example.ledger.AccountBook),
            which is held by "http-nio-8080-exec-3"

          Found 1 deadlock.
        `,
      },
    ],
    options: [
      {
        id: 'two-thread-cycle',
        text: 'The cycle consists of `exec-3` and `ledger-flush-1`; `exec-7` is stuck behind it but is not part of it.',
        rationale:
          'Correct. The report lists only those two threads, each waiting for something the other holds. `exec-7` waits for the `AccountBook` monitor that `exec-3` holds, so it will never proceed, but nothing it holds is wanted by the cycle.',
      },
      {
        id: 'inverted-order',
        text: 'The two code paths take the two locks in opposite orders: `post` takes the monitor and then the batch lock, while `flush` holds the batch lock and then needs the monitor.',
        rationale:
          'Correct. `exec-3` has `- locked ...AccountBook` and waits for the `ReentrantLock` at `PostingBatch.append`; `ledger-flush-1` lists that `ReentrantLock` under "Locked ownable synchronizers" and waits for the monitor at `AccountBook.snapshot`.',
      },
      {
        id: 'fixed-order',
        text: 'Taking the two locks in one global order in every code path, including `flush`, removes the cycle.',
        rationale:
          'Correct. For example the monitor first and then the batch lock, so `flush` would take the monitor before the batch lock. A cycle needs one thread to hold A and wait for B while another holds B and wait for A. If every path acquires A before B, no thread can hold B and wait for A. The alternative is to avoid holding one lock while acquiring the other.',
      },
      {
        id: 'exec-7-in-cycle',
        text: '`exec-7` is the third member of the deadlock, because it is blocked on the same monitor that `exec-3` holds.',
        rationale:
          'Being blocked on a lock in a deadlock is not the same as being in the cycle. The deadlock report names the participants and does not list `exec-7`. It is a victim, and every further request that needs `AccountBook` will become one too.',
      },
      {
        id: 'reentrantlock-invisible',
        text: 'The JVM detects deadlocks only between `synchronized` monitors, so a `ReentrantLock` in the picture means this is slow contention and not a true deadlock.',
        rationale:
          'The thread dump deadlock detection covers owned monitors and ownable synchronizers such as `ReentrantLock`. The report shows both kinds: "waiting for ownable synchronizer ..." and "waiting to lock monitor ...".',
      },
      {
        id: 'fair-lock',
        text: 'Creating the `ReentrantLock` with `fair = true` removes the deadlock, because waiters then acquire it in arrival order.',
        rationale:
          'Fairness orders the waiters of a single lock. It does not break a cycle across two locks: `exec-3` still holds the monitor and waits for a lock that `ledger-flush-1` holds while waiting for that monitor.',
      },
    ],
    answer: ['two-thread-cycle', 'inverted-order', 'fixed-order'],
    explanation:
      'Start with the deadlock report. It names two threads and four facts: `exec-3` waits for an ownable synchronizer (a `ReentrantLock`) held by `ledger-flush-1`, and `ledger-flush-1` waits for a monitor held by `exec-3`. The thread sections give the code locations: `exec-3` took the `AccountBook` monitor in `post` and then called `PostingBatch.append`, which needs the lock. `ledger-flush-1` took the lock in `flush` and then called `AccountBook.snapshot`, which needs the monitor. That is lock-order inversion between two different kinds of lock.\n\nA monitor shows up in a thread\'s stack as `- locked <address>` once acquired. A `ReentrantLock` does not appear in the stack frames at all. With the `-l` option it appears under "Locked ownable synchronizers" for the holder, and it appears as "parking to wait for ... ReentrantLock$NonfairSync" for the waiter. `jcmd` (and `jstack`) include both kinds in deadlock detection, which is why this cycle is reported.\n\n`exec-7` is a bystander. It is `BLOCKED` on the same monitor and will stay blocked, so the damage spreads: each new request that reaches `AccountBook` joins it. That is why a deadlock between two threads can look like the whole service hanging.\n\nThe cure is structural: take the locks in a single global order, merge them, or restructure `flush` so that it does not call into `AccountBook` while holding the batch lock (for example by copying the buffer under the lock and processing it afterwards). `tryLock` with a timeout converts a hang into a failure that must be handled, which is a mitigation and not a design.',
    productionImplications:
      'A deadlock never resolves itself, and the only recovery is a restart, so capture a dump first. Use `jcmd <pid> Thread.print -l`: without `-l` the dump does not list the locked ownable synchronizers, so a `ReentrantLock` holder is hard to identify (the deadlock report itself is printed either way). Mixed `synchronized` and `java.util.concurrent` locks are a common source of inversions, because only one of them is visible in the source as a block. Document the lock order, keep critical sections free of calls into other components, and consider exposing `ThreadMXBean.findDeadlockedThreads()` through a health check or a metric, so that a deadlock raises an alert before users notice.',
    misconceptions: [
      {
        claim: 'Every thread that is blocked in a deadlocked service is part of the deadlock.',
        correction:
          'Only the threads in the cycle are. Others are blocked behind them. The report lists the cycle, and the rest must be read from the thread states.',
      },
      {
        claim: 'Thread dumps only show `synchronized` locks.',
        correction:
          '`java.util.concurrent` locks appear as "parking to wait for" for the waiter and under "Locked ownable synchronizers" for the holder, and deadlock detection includes them.',
      },
    ],
    modelAnswer:
      'The report names exec-3 and ledger-flush-1. Exec-3 holds the AccountBook monitor and waits for the ReentrantLock; the flusher holds that ReentrantLock, which shows under locked ownable synchronizers, and waits for the monitor. So it is a lock-order inversion between a monitor and a ReentrantLock. Exec-7 is only stuck behind them, it is not in the cycle. I would fix it by using one order everywhere, or by not calling into AccountBook while holding the batch lock, for instance by swapping the buffer under the lock and processing it outside. Fairness or more threads would not help.',
    followUps: [
      {
        prompt: 'The deadlock only happens under load and you cannot change the lock structure this week. What mitigations are available, and what do they cost?',
        difficulty: 'advanced',
        keyPoints: [
          '`tryLock` with a timeout on the second lock, with back-off and a retry or an error: replaces a hang with failures to handle',
          'Narrowing the critical section of the flusher so that it copies the buffer under the lock and calls `AccountBook` afterwards',
          'A watchdog on `ThreadMXBean.findDeadlockedThreads()` that alerts or restarts the instance, to limit the outage',
        ],
      },
      {
        prompt: 'How can the process detect this situation by itself, without anyone running `jcmd`, and what does the API cover?',
        difficulty: 'advanced',
        keyPoints: [
          '`ThreadMXBean.findDeadlockedThreads()` reports cycles over both monitors and ownable synchronizers such as `ReentrantLock`',
          '`findMonitorDeadlockedThreads()` covers monitors only and would miss this cycle',
          'Run it from a scheduled task or health endpoint, and export the result as a metric or alert',
        ],
      },
    ],
    prerequisites: ['Monitors and ReentrantLock', 'Lock ordering', 'Reading a thread dump'],
    versions: [
      {
        tech: 'Java',
        range: '21',
        note: 'JDK 21 thread dump headers include the native thread id in brackets (`#47 [28411]`). Deadlock detection for ownable synchronizers is part of the standard report; the "Locked ownable synchronizers" sections appear only with `-l`.',
      },
    ],
    references: [
      {
        title: 'The jcmd command (Java SE 21): Thread.print',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html',
        kind: 'official',
      },
      {
        title: 'ThreadMXBean.findDeadlockedThreads (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.management/java/lang/management/ThreadMXBean.html',
        kind: 'official',
      },
    ],
    hints: ['Read the deadlock report first, then find each thread in the dump to see where it holds and waits.'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: '24be7f4bd546b35f', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against the exhibit (thread dump), which supports each changed option directly.' },
  },
])

const executorDrills = defineQuestions('concurrency', 'executors-async', [
  {
    id: 'concurrency-executors-009',
    tags: ['diagnostics-reading', 'thread-dump', 'forkjoin', 'common-pool', 'completablefuture', 'blocking-io'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'multi',
    title: 'Two endpoints that stop answering while the CPUs are idle',
    prompt:
      'A quoting service on JDK 21 runs in a container with 4 CPUs and no `ForkJoinPool` system properties. `QuoteService.quoteAll` and `ReportService.export` both fan out database reads with `CompletableFuture.supplyAsync(...)` calls that have no executor argument (`QuoteRepository.loadPrice` and `ReportRepository.loadRows`) and then `join()` the results. The service has stopped answering both endpoints; CPU is near zero and the database reports few active queries. The first exhibit shows one thread of each kind, the second counts all of them.\n\nWhich statements does the evidence support? Select all that apply.',
    exhibits: [
      {
        id: 'dump',
        kind: 'code',
        language: 'plaintext',
        title: 'jcmd <pid> Thread.print (excerpt, JDK frames abbreviated)',
        code: code`
          "ForkJoinPool.commonPool-worker-1" #58 [30411] daemon prio=5 os_prio=0 cpu=96.12ms elapsed=1840.77s tid=0x00007f6a4c0c3800 nid=30411 runnable  [0x00007f6a2d7fa000]
             java.lang.Thread.State: RUNNABLE
          	at sun.nio.ch.Net.poll(java.base@21.0.5/Native Method)
          	at sun.nio.ch.NioSocketImpl.park(java.base@21.0.5/NioSocketImpl.java:191)
          	at sun.nio.ch.NioSocketImpl.implRead(java.base@21.0.5/NioSocketImpl.java:309)
          	...
          	at org.postgresql.core.PGStream.receiveChar(PGStream.java:467)
          	...
          	at org.postgresql.jdbc.PgPreparedStatement.executeQuery(PgPreparedStatement.java:136)
          	at com.example.quotes.QuoteRepository.loadPrice(QuoteRepository.java:48)
          	at com.example.quotes.QuoteService.lambda$quoteAll$0(QuoteService.java:33)
          	at java.util.concurrent.CompletableFuture$AsyncSupply.run(java.base@21.0.5/CompletableFuture.java:1768)
          	...
          	at java.util.concurrent.ForkJoinWorkerThread.run(java.base@21.0.5/ForkJoinWorkerThread.java:188)

          "http-nio-8080-exec-17" #74 [30427] daemon prio=5 os_prio=0 cpu=41.88ms elapsed=1840.60s tid=0x00007f6a4c1f2000 nid=30427 waiting on condition  [0x00007f6a2c3f8000]
             java.lang.Thread.State: WAITING (parking)
          	at jdk.internal.misc.Unsafe.park(java.base@21.0.5/Native Method)
          	- parking to wait for  <0x00000000f2d51c60> (a java.util.concurrent.CompletableFuture$Signaller)
          	...
          	at java.util.concurrent.CompletableFuture.join(java.base@21.0.5/CompletableFuture.java:2117)
          	at com.example.quotes.QuoteService.quoteAll(QuoteService.java:36)
          	at com.example.quotes.QuoteController.quotes(QuoteController.java:29)

          "http-nio-8080-exec-88" #145 [30498] daemon prio=5 os_prio=0 cpu=37.20ms elapsed=1840.55s tid=0x00007f6a4c2a7800 nid=30498 waiting on condition  [0x00007f6a1d7fa000]
             java.lang.Thread.State: WAITING (parking)
          	at jdk.internal.misc.Unsafe.park(java.base@21.0.5/Native Method)
          	- parking to wait for  <0x00000000f2d69a10> (a java.util.concurrent.CompletableFuture$Signaller)
          	...
          	at java.util.concurrent.CompletableFuture.join(java.base@21.0.5/CompletableFuture.java:2117)
          	at com.example.reports.ReportService.export(ReportService.java:52)
          	at com.example.reports.ReportController.export(ReportController.java:31)
        `,
      },
      {
        id: 'counts',
        kind: 'table',
        title: 'All threads by group (same dump)',
        columns: ['Thread group', 'Threads', 'Where they are'],
        rows: [
          ['ForkJoinPool.commonPool-worker-*', 3, 'all 3 RUNNABLE in PGStream.receiveChar under QuoteRepository.loadPrice or ReportRepository.loadRows; cpu= between 90 and 140 ms each'],
          ['http-nio-8080-exec-*', 200, '152 in CompletableFuture.join from QuoteService.quoteAll; 41 in CompletableFuture.join from ReportService.export; 7 idle'],
        ],
      },
    ],
    options: [
      {
        id: 'common-pool-saturated',
        text: 'All three common-pool workers (4 CPUs minus 1) are inside blocking JDBC reads, so the other `supplyAsync` tasks wait in the pool queue.',
        rationale:
          'Correct. The request threads waiting in `join()` therefore cannot make progress. Without an executor argument, `supplyAsync` runs on `ForkJoinPool.commonPool()`, whose default parallelism is the processor count minus one: 3 here. All three workers are in `PGStream.receiveChar`, and 193 request threads wait for futures whose tasks are queued behind them.',
      },
      {
        id: 'shared-pool',
        text: 'The `/export` request threads are stuck for the same reason as the `/quote` ones, because both endpoints submit to the shared common pool.',
        rationale:
          'Correct. `exec-88` is in `ReportService.export`, and its futures are queued on the same three workers. A common pool has no per-feature isolation, so one slow query shape starves every feature that uses `supplyAsync` or a parallel stream.',
      },
      {
        id: 'dedicated-executor',
        text: 'Run the blocking reads on a dedicated, bounded executor passed to `supplyAsync`, and set a query timeout.',
        rationale:
          'Correct. The executor is sized for what the database can take; a virtual-thread executor with a concurrency limit is an alternative. Blocking I/O does not belong on the common pool, which is sized for CPU-bound work. A dedicated executor isolates the features from each other, and the limit and timeout keep a slow database from holding every caller.',
      },
      {
        id: 'raise-tomcat',
        text: 'The request pool is too small: raising `server.tomcat.threads.max` above its default of 200 adds request threads, which lets the queued tasks run in parallel.',
        rationale:
          '193 of the 200 request threads are already idle in `join()`. More of them would just wait for the same three workers.',
      },
      {
        id: 'cpu-saturation',
        text: 'The three workers are `RUNNABLE` and the common pool is sized to the 4 CPUs, so the service is CPU-bound: adding cores or optimising the Java code in `loadPrice` clears the backlog.',
        rationale:
          '`RUNNABLE` in `Net.poll` under `NioSocketImpl.park` is a thread waiting for socket data; the JVM reports it as runnable because it is in native code. The `cpu=` values of about 100 ms over 1,840 seconds confirm that it does no computing.',
      },
      {
        id: 'worker-deadlock',
        text: 'The workers are deadlocked: each pool task calls `join()` on a future whose task is queued behind it on the same pool.',
        rationale:
          'The workers are not waiting for futures. Each one is reading from a database socket, and the dump shows no `join` or `get` frames on worker threads and no deadlock report.',
      },
    ],
    answer: ['common-pool-saturated', 'shared-pool', 'dedicated-executor'],
    explanation:
      'Group the threads and see what each group waits for.\n\n- **The workers.** There are three `ForkJoinPool.commonPool-worker-*` threads, which matches the default common-pool parallelism for 4 CPUs (processors minus one). All three are in a blocking socket read inside the PostgreSQL driver. They are `RUNNABLE` only because the JVM treats a thread in native `poll` as runnable. The `cpu=` values show that they hardly compute.\n- **The callers.** The request threads are `WAITING (parking)` in `CompletableFuture.join`, parked on a `Signaller` for futures that have not completed. 152 are in `QuoteService.quoteAll` and 41 in `ReportService.export`, so two unrelated endpoints are stuck together.\n- **The link.** `supplyAsync(Supplier)` without an executor uses the common pool. Its tasks queue in front of the three busy workers, and each completes only when a worker is free. With slow queries, the queue grows faster than it drains, and nothing else on the same pool runs either.\n\nThe design error is blocking I/O on a pool meant for short CPU-bound tasks. The remedy is to pass an executor you own: a bounded pool sized for what the database tolerates, or virtual threads with a semaphore. Add a query timeout and expose the pool queue length as a metric. Raising `java.util.concurrent.ForkJoinPool.common.parallelism` would also raise concurrency, but it keeps one shared, unmonitored pool for unrelated features.',
    productionImplications:
      'Several things in the JDK use the common pool implicitly: parallel streams and the `CompletableFuture.*Async` methods without an executor argument. A blocking call in any of them can freeze all of them, and it hides behind an innocent-looking `supplyAsync`. Search the code base for `supplyAsync(`, `runAsync(` and `.parallel()` without an executor, ban blocking calls on the common pool in code review, and alert on the common pool queue length (`ForkJoinPool.commonPool().getQueuedSubmissionCount()`). In a container, the processor count (and so the pool size) follows the CPU limit, so the same code behaves differently on a laptop and in production.',
    misconceptions: [
      {
        claim: 'A RUNNABLE thread in a thread dump is using CPU.',
        correction:
          'A thread blocked in a native socket call is reported as `RUNNABLE`. Compare the `cpu=` field with `elapsed=`, or sample the stack several times, before concluding that a thread is busy.',
      },
      {
        claim: 'CompletableFuture runs asynchronous work on its own, unlimited set of threads.',
        correction:
          'The `*Async` methods without an executor use the common ForkJoinPool, which has a small, CPU-based number of threads shared by the whole JVM.',
      },
    ],
    modelAnswer:
      'I group the threads. Three common-pool workers, which is four CPUs minus one, all sit in a blocking JDBC read; they are RUNNABLE but their cpu time is about a hundred milliseconds, so they are waiting on the database. The 193 request threads are parked in CompletableFuture.join, and two unrelated endpoints are stuck, so they share a bottleneck. supplyAsync without an executor uses the common pool, so every task is queued behind three blocked workers. I would pass a dedicated, bounded executor or virtual threads for the database calls, add query timeouts and monitor the queue. More Tomcat threads or more CPUs would not help.',
    followUps: [
      {
        prompt: 'You pass a fixed pool of 32 threads to `supplyAsync` and the database allows 20 connections. What happens under load, and what would you change?',
        difficulty: 'advanced',
        keyPoints: [
          '32 threads compete for 20 connections, so up to 12 wait for the connection pool; the executor size should not exceed what the downstream can serve',
          'Use a bounded queue and a rejection policy, so that overload produces fast failures and not unbounded queues',
          'Per-feature executors or semaphores stop one endpoint from consuming the whole budget',
        ],
      },
      {
        prompt: 'Does moving the same code to virtual threads on JDK 21 remove the problem?',
        difficulty: 'expert',
        keyPoints: [
          'Only if the work really runs on virtual threads: `supplyAsync` without an executor still uses the common pool',
          'Virtual threads remove the limit on blocked threads, so the database and connection pool become the limit, and a semaphore must enforce it',
          'The PostgreSQL driver and any `synchronized` blocks can pin carriers on JDK 21, so verify with `jdk.VirtualThreadPinned` events',
        ],
      },
    ],
    prerequisites: ['CompletableFuture and its default executor', 'ForkJoinPool common pool', 'Reading a thread dump'],
    versions: [
      {
        tech: 'Java',
        range: '17 to 25',
        note: 'The default common-pool parallelism is the number of available processors minus one (at least one). In containers, the processor count follows the CPU limit.',
      },
    ],
    references: [
      {
        title: 'CompletableFuture.supplyAsync (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html',
        kind: 'official',
      },
      {
        title: 'ForkJoinPool.commonPool (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ForkJoinPool.html',
        kind: 'official',
      },
    ],
    hints: ['Count the common-pool worker threads and read what each is doing.', 'Which code path do the two kinds of request thread have in common?'],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: '281519446d25525f', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Java SE 21 CompletableFuture Javadoc (default executor), the JDK 21u ForkJoinPool source (common pool parallelism is availableProcessors minus one), and the exhibits.' },
  },
])

export default [...lockDrills, ...executorDrills]
