# Part 7B verification: thread-pool starvation (JDK 21)

Date: 2026-12-12. Package P7B.4 (Wave 1), gap `GAP-INCIDENT-THREAD-POOL-STARVATION`. Evidence behind the incident `incident-thread-pool-starvation` (`src/content/incidents/thread-pool-starvation.ts`).

## Environment

| Item      | Version                                                                                                                      |
| --------- | ---------------------------------------------------------------------------------------------------------------------------- |
| JDK       | Temurin 21.0.5+11-LTS (`C:\Program Files\Eclipse Adoptium\jdk-21.0.5.11-hotspot`); the default `java` is 17 and was not used |
| Libraries | HikariCP 7.1.0, H2 2.5.252 (in-memory), slf4j-api 2.0.17 without a provider (its three "no providers" warnings are dropped)  |
| Tools     | `jstack` and `jcmd` from the same JDK                                                                                        |
| OS        | Windows 11 Pro (10.0.22000), 6 logical CPUs                                                                                  |
| Python    | 3.11, only to drive the runs (`capture.py`) and for the consistency script                                                   |

`observed/java-version.txt` holds the `java -version` output of the JDK used.

## Program

`QuoteStarvation.java` is a bounded single-file program shaped like the incident's quote path:

- a quote prices 4 lines; each line is one tariff lookup that borrows a HikariCP connection (pool of 10) to an in-memory H2 database, runs one indexed `SELECT`, and holds the connection 15 ms more (a stand-in for network and database time);
- quotes run on `quote-worker-N` threads of a `ThreadPoolExecutor` with core = max = N and an unbounded `LinkedBlockingQueue` (the shape of `Executors.newFixedThreadPool`);
- the caller gives up after 2 s (`orTimeout`) and counts a 504;
- arrivals are Poisson with a fixed seed: the base rate from 0 to 8 s, the burst rate from 8 to 16 s, the base rate again until 30 s, then the program exits by itself. All threads are daemon threads.

Modes:

| Mode        | What the quote task does                                                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `same-pool` | submits the 4 lookups to the same pool with `CompletableFuture.supplyAsync(..., quotePool)` and calls `allOf(...).join()` (line 118) |
| `separate`  | submits the lookups to a separate `lookup-worker` pool of 10 threads (the HikariCP pool size) and joins them                         |
| `async`     | does not block: the lookups run on the quote pool and the quote is `allOf(...).thenApply(...)`, so no worker waits for another task  |

Every second it prints: arrivals, answers and 504s in that second; `getActiveCount()`, maximum size, queue size and `getCompletedTaskCount()` of the quote pool; lookups finished; p50 and p99 of the lookup timer measured from submission to result (queue wait included) and of the connection time (borrow request to return, query included); HikariCP `active`, `idle` and `threadsAwaitingConnection` from `HikariPoolMXBean`; and `OperatingSystemMXBean.getProcessCpuLoad()` (share of all host CPUs).

## Method

```
python docs/verification/part7b/incidents/thread-pool-starvation/capture.py docs/verification/part7b/incidents/thread-pool-starvation/observed
python docs/verification/part7b/incidents/incident-thread-pool-starvation-consistency.py
```

`capture.py` runs the seven configurations below one after another. For runs with dumps it takes them at fixed offsets after the program's `ready` line: dump 1 with `jstack -l <pid>`, dump 2 with `jcmd <pid> Thread.print -l`, dump 3 with `jstack -l <pid>`. Each dump is stored twice: untrimmed, exactly as the tool printed it (`<name>-dumpN-<tool>-raw.txt`), and trimmed to the header line and the `quote-worker-` thread blocks (`<name>-dumpN-<tool>.txt`); nothing inside a kept block is changed. Anything the trimmed copy leaves out, such as a `Found one Java-level deadlock` section at the end of a dump, is read from the untrimmed copy. The two runs with dumps were captured a second time on 2026-12-12 to keep the untrimmed dumps; the numbers below are from that capture. Each process exits by itself after 30 s and is killed in a `finally` block in any case. Afterwards `tasklist` showed no `java.exe`.

| Run (`observed/<name>-stdout.txt`) | Mode      | Quote threads | Base / burst per second | Dumps at        |
| ---------------------------------- | --------- | ------------- | ----------------------- | --------------- |
| `incident-same-pool-8-burst-80`    | same-pool | 8             | 4 / 80                  | 12, 18 and 24 s |
| `same-pool-8-burst-40`             | same-pool | 8             | 4 / 40                  | none            |
| `bigger-pool-32-burst-80`          | same-pool | 32            | 4 / 80                  | none            |
| `bigger-pool-32-burst-200`         | same-pool | 32            | 4 / 200                 | 20 s            |
| `separate-pools-burst-80`          | separate  | 8             | 4 / 80                  | none            |
| `separate-pools-burst-200`         | separate  | 8             | 4 / 200                 | none            |
| `async-burst-80`                   | async     | 8             | 4 / 80                  | none            |

## Observations

### Same pool, 8 threads, burst 80 per second (the incident run)

- 0 to 8 s: every quote answered, lookup timer p99 16.1 to 24.9 ms, connection time p99 15.9 to 22.4 ms, quote pool mostly idle.
- 9 s: `active=8/8`, queue 16. 10 s: queue 102, `completed=305`. From 10 s to 30 s `completed` stays at 305 and `active` at 8 of 8; the queue grows every second, to 633 at 30 s.
- After 10 s no lookup finishes (no timer samples), and from 12 s every request times out. When the burst ends at 16 s and arrivals fall back to about 4 per second, the pool stays stuck: answered 0 per second to the end of the run.
- In the last second with samples (10 s) the lookup timer shows p50 110.8 ms and p99 160.7 ms, while connection time is p50 15.8 ms and p99 17.0 ms: the difference is queue wait.
- HikariCP throughout: `active + idle = 10`, `threadsAwaitingConnection = 0`; after 10 s, 0 active and 10 idle.
- Process CPU: 0.3 to 1.4% of the 6 host CPUs over the whole run.
- Totals: 670 arrivals = 61 answered + 596 timed out + 13 still inside their 2 s window when the run stopped.
- Dumps at 12, 18 and 24 s: all 8 `quote-worker` threads `WAITING (parking)` on a `CompletableFuture$Signaller`, frames `CompletableFuture.join` ← `QuoteStarvation.lambda$quote$3(QuoteStarvation.java:118)` ← `CompletableFuture$AsyncSupply.run` ← `ThreadPoolExecutor.runWorker`; each holds its `ThreadPoolExecutor$Worker`. `cpu=0.00ms` for every worker in every dump (Windows reports thread CPU in 15.625 ms steps). The three dumps are identical after removing `cpu=` and `elapsed=` (parked-on addresses included). None of the untrimmed dumps (`*-raw.txt`) has a `Found one Java-level deadlock` section; the consistency script reads them, not the trimmed copies.
- The stack passes through `ForkJoinPool.managedBlock` and `ForkJoinPool.unmanagedBlock` although no `ForkJoinPool` is involved: `CompletableFuture` waits through `managedBlock`, which outside a ForkJoinPool only blocks the calling thread (see the `ForkJoinPool` documentation under Primary sources).

### Same pool, 8 threads, burst 40 per second

All 383 requests answered, no 504. `active` reached 8 of 8 once (13 s) without the pool getting stuck. This one run does not establish a threshold; the onset depends on how quote tasks happen to line up in the queue.

### Same pool, 32 threads

- Burst 80 per second: 670 of 670 answered, queue 0 throughout, `active` at most 10 of 32, HikariCP never waiting.
- Burst 200 per second: from 9 s `active=32/32`, `completed` frozen at 1,035 from 11 s, queue 1,440 at 30 s; 207 answered, 1,334 timed out. At 9 s HikariCP shows 10 active, 0 idle and 6 threads waiting: with 32 threads and 10 connections, lookups queue for connections at the start of the burst. The dump at 20 s shows all 32 workers `WAITING` in `CompletableFuture.join` at line 118.

A larger pool absorbs the burst of 80 per second but wedges in the same way at 200 per second. That burst needs 800 lookups per second; 10 connections at about 16 ms serve about 625. Lookups queue, each quote holds its thread longer, and the pool fills with waiting quotes. Overload is not required: the 8-thread pool wedged at 80 per second, about 0.8 utilised (80 × 5 tasks × 16 ms / 8 threads).

### Separate pools

- Burst 80 per second: 670 of 670 answered, quote queue 0, HikariCP up to 10 active.
- Burst 200 per second: the 10 lookup threads and 10 connections become the limit (HikariCP 10 active); the quote queue grows to 316, ok-latency p99 reaches 2,000 ms, 43 requests time out, and the queue is 0 again at 19 s, 3 s after the burst. `completed` keeps rising throughout. This is saturation that drains, not a deadlock.

### Asynchronous composition, 8 threads

Burst 80 per second: 670 of 670 answered, queue at most 4.

## Primary sources

- `ThreadPoolExecutor` (Java SE 21), Queuing: "Using an unbounded queue (for example a LinkedBlockingQueue without a predefined capacity) will cause new tasks to wait in the queue when all corePoolSize threads are busy. Thus, no more than corePoolSize threads will ever be created." `getActiveCount()`: "Returns the approximate number of threads that are actively executing tasks." `getCompletedTaskCount()`: "Returns the approximate total number of tasks that have completed execution." https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html
- `Executors.newFixedThreadPool`: "Creates a thread pool that reuses a fixed number of threads operating off a shared unbounded queue. … If additional tasks are submitted when all threads are active, they will wait in the queue until a thread is available." https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Executors.html
- `ForkJoinPool`: "The pool attempts to maintain enough active (or available) threads by dynamically adding, suspending, or resuming internal worker threads, even if some tasks are stalled waiting to join others. However, no such adjustments are guaranteed in the face of blocked I/O or other unmanaged synchronization. The nested ForkJoinPool.ManagedBlocker interface enables extension of the kinds of synchronization accommodated." `managedBlock`: outside a ForkJoinPool it is behaviourally equivalent to looping on `isReleasable()` and `block()`. https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ForkJoinPool.html
- `ForkJoinPool.ManagedBlocker`: "Interface for extending managed parallelism for tasks running in ForkJoinPools." https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ForkJoinPool.ManagedBlocker.html
- `CompletableFuture`: "All async methods without an explicit Executor argument are performed using the ForkJoinPool.commonPool()"; `join()`: "Returns the result value when complete, or throws an (unchecked) exception if completed exceptionally." https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html
- `ExecutorService`: https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html
- Goetz et al., _Java Concurrency in Practice_, section 8.1.1, "Thread starvation deadlock" (tasks that wait for results of other tasks in the same bounded pool). Cited from the book; not fetched.
- `ThreadMXBean.findDeadlockedThreads` finds cycles of threads waiting for object monitors or ownable synchronizers: https://docs.oracle.com/en/java/javase/21/docs/api/java.management/java/lang/management/ThreadMXBean.html; `Thread.State`: https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Thread.State.html; see also `../../thread-dumps.md`.
- `CompletableFuture` in JDK 21: the task that `supplyAsync` queues does not call its supplier when its future is already complete (for example failed by `orTimeout`); read in the JDK 21.0.5 source, `CompletableFuture.AsyncSupply.run`.

The doc quotes were fetched on 2026-12-12. The `managedBlock` wording outside a pool was read from a summary of the page, not quoted line by line.

## How the incident uses this

| Exhibit                                                                | Label                                                                                       |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `lookup-latency`                                                       | observed (incident run, 1 to 10 s)                                                          |
| `traffic`                                                              | observed (incident run, 1 to 30 s)                                                          |
| `executor-metrics`                                                     | observed, except the 09:12:00 row, derived (queue + 4 per second)                           |
| `thread-dump`                                                          | observed (dump 1, `quote-worker-1` block; tabs shown as 4 spaces)                           |
| `dump-comparison`                                                      | observed (three dumps, counters one second later; deadlock column from the untrimmed dumps) |
| `db-pool`                                                              | observed                                                                                    |
| `bigger-pool-results`                                                  | observed (both 32-thread runs)                                                              |
| `separate-executor-results`                                            | observed (both separate-pool runs)                                                          |
| `after-restart`                                                        | derived (incident run shifted to 09:30, model before it)                                    |
| `service-overview`                                                     | derived (CPU from the observed host share × 6 / 2 cores); booking-service row synthetic     |
| `db-sessions`, `quote-code`, `deploy-history`, `app-log`, `pod-health` | synthetic but consistent                                                                    |

The incident clock maps run second _t_ to 09:00:_t_. `incident-thread-pool-starvation-consistency.py` reads the observed files, checks every observed exhibit value and dump line, derives the other numbers from one model, and asserts them; its output is in `incident-thread-pool-starvation-consistency.out.txt`.

## Limits

- One machine, one OS, one JDK build; Windows thread CPU granularity is 15.625 ms.
- H2 in memory, not PostgreSQL; database time is mostly a 15 ms sleep while holding the connection. The claim checked is about the executor, not database performance.
- The program has no web framework, so its CPU baseline is lower than a Spring Boot service's; "CPU low" holds, the exact percentages are those of the program.
- Arrivals are seeded but thread timing is not deterministic; the onset of the stuck state in other runs can differ by a second. One run per configuration.
- The scenario's six pods are assumed to behave like the observed process. The 09:12 projection, the restart timeline and the 09:30 resubmission are derived, not observed.
- Platform threads only. Virtual threads, which remove the fixed thread limit, were not run.
