# Part 7B verification: thread dumps of eight thread states (JDK 21)

Date: 2026-12-12. Package P7B.1, gap `GAP-CONC-DEADLOCK-DIAGNOSIS-PRACTICE`. Evidence behind the lesson `concurrency-thread-dump-diagnosis` and the questions `concurrency-locks-050`, `concurrency-executors-050` and `concurrency-executors-051`.

## Environment

| Item       | Version                                                                                                                      |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------- |
| JDK        | Temurin 21.0.5+11-LTS (`C:\Program Files\Eclipse Adoptium\jdk-21.0.5.11-hotspot`); the default `java` is 17 and was not used |
| Dump tools | `jstack` and `jcmd` from the same JDK                                                                                        |
| HikariCP   | 7.1.0, with H2 2.5.252 and slf4j-api 2.0.17 (same versions as the Spring Boot 4.2.0 BOM used by `projects/rest-api`)         |
| OS         | Windows 11 Pro (10.0.22000), 6 logical CPUs                                                                                  |
| Python     | used only to drive the runs (`capture.py`) and trim the dumps (`trim.py`)                                                    |

## Method

Each program in `thread-dumps/` is a bounded JDK 21 single-file program. It starts its threads, prints `ready pid=N`, and exits by itself after 40 seconds; all threads it starts are daemon threads.

`capture.py` runs every program, waits 3 s after `ready`, takes the first dump with `jstack -l <pid>`, waits 4 s, takes the second with `jcmd <pid> Thread.print -l`, then kills the process. So every state has two successive dumps of the same process about 4 s apart, one from each tool. The program's own counters (printed every 2 s) are kept with capture timestamps in `observed/<name>-stdout.txt`.

```
python docs/verification/part7b/thread-dumps/capture.py <raw-dir>
python docs/verification/part7b/thread-dumps/trim.py <raw-dir> docs/verification/part7b/thread-dumps/observed
```

`trim.py` keeps the dump's header line, the application threads (by thread-name prefix) and the "Found one Java-level deadlock" section. It drops JVM-internal threads (GC, compiler, reference handler, attach listener) and the SMR address list. Nothing inside a kept thread block is changed: frames, states, lock ids, `cpu=` and `elapsed=` are as observed. The trimmed dumps are in `observed/`. No user names or paths occur in them. All processes were stopped; `tasklist` showed no `java.exe` afterwards.

Primary sources:

- `jstack`: https://docs.oracle.com/en/java/javase/21/docs/specs/man/jstack.html ("prints Java stack traces of Java threads for a specified Java process"; `-l` "prints additional information about locks"; the page marks the command "experimental and unsupported").
- `jcmd` `Thread.print [-l] [-e]`: https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html ("Prints all threads with stacktraces"; `-l` "Prints java.util.concurrent locks").
- `Thread.State`: https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Thread.State.html (RUNNABLE "may be waiting for other resources from the operating system"; BLOCKED waits for a monitor lock; WAITING after `Object.wait`, `Thread.join` or `LockSupport.park` without timeout; TIMED_WAITING after `Thread.sleep`, timed `wait`/`join`, `parkNanos`, `parkUntil`; "virtual machine states which do not reflect any operating system thread states").
- `ThreadMXBean.findDeadlockedThreads`: https://docs.oracle.com/en/java/javase/21/docs/api/java.management/java/lang/management/ThreadMXBean.html (finds cycles of threads waiting for object monitors or ownable synchronizers; a cycle through a task queue is neither).
- JEP 444 (virtual threads and `jcmd <pid> Thread.dump_to_file`): https://openjdk.org/jeps/444. Confirmed on this JDK: `jcmd <pid> help` against a running `Deadlock.java` (`jcmd <pid> VM.version`: "OpenJDK 64-Bit Server VM version 21.0.5+11-LTS", "JDK 21.0.5") lists `Thread.dump_to_file` and `Thread.print` among its commands; the process was then killed.

## Observations per state

Line references are to the trimmed files in `observed/`.

### 1. Deadlock (`Deadlock.java`)

Two threads take `LedgerLock` and `AuditLock` in opposite orders; a latch makes the deadlock certain.

- Both dumps: `transfer-worker` is `BLOCKED (on object monitor)` at `Deadlock.transfer(Deadlock.java:24)`, `waiting to lock <0x00000006205ebb20> (a Deadlock$AuditLock)` and `locked <0x00000006205eb8d0> (a Deadlock$LedgerLock)`. `audit-worker` is the mirror image: waiting for `...eb8d0`, holding `...ebb20`.
- Both tools print the section `Found one Java-level deadlock:` naming the two threads and the monitors, ending with `Found 1 deadlock.`
- `cpu=0.00ms` in both dumps for both threads; the frames and lock ids are identical in dump 1 and dump 2.

### 2. Starvation (`Starvation.java`)

`batch-exporter` holds an intrinsic lock for 100 ms at a time and asks for it again immediately; two `report-reader` threads want it briefly every 10 ms.

- Both dumps: `batch-exporter` is `TIMED_WAITING (sleeping)` in `Starvation.sleepQuietly` with `- locked <0x00000006205f3ef0> (a Starvation$ReportCache)`; both readers are `BLOCKED` with `- waiting to lock <0x00000006205f3ef0>`. The owner is the same thread in both dumps; the readers' `cpu=` is unchanged (15.62 ms and 0.00 ms; Windows reports CPU time in 15.625 ms steps).
- Program counters at 2, 4, 6, 8 s: exporter turns 20, 38, 57, 75; reader turns (both readers together) 0, 2, 2, 4. In a trial run before the capture: 131 exporter turns against 6 reader turns in 14 s. The readers are not deadlocked (they do get the lock, rarely); they are starved. JVM intrinsic locks make no fairness promise.
- **No dump alone shows this as starvation.** A single dump looks like contention on a lock held by a sleeping thread; it takes successive dumps (same owner, same waiters, no CPU progress) plus the progress counters to see it.

### 3. Blocking I/O (`BlockingIo.java`)

Two clients read from a local server that accepts and never answers; no socket timeout.

- Both dumps: `inventory-client-1` and `-2` are `java.lang.Thread.State: RUNNABLE`, top frames `sun.nio.ch.SocketDispatcher.read0(Native Method)` ... `java.net.Socket$SocketInputStream.read` ... `BlockingIo.fetchStock(BlockingIo.java:36)`; `cpu=0.00ms` in both dumps.
- So a thread waiting on the network shows as RUNNABLE with no CPU used, as `Thread.State` documents. The top native frames are platform-specific; this capture was made on Windows, where a read with no timeout blocks in `SocketDispatcher.read0`. Other platforms can show other frames (not captured here).

### 4. Lock contention (`Contention.java`)

Six threads each do about 2 ms of CPU work inside one intrinsic lock and 0.2 ms outside.

- Dump 1: `pricing-5` is `RUNNABLE` in `Contention.spin` with `- locked <0x000000062067e6a0> (a Contention$RateTable)`; the other five are `BLOCKED`, `- waiting to lock <0x000000062067e6a0>`.
- Dump 2: the owner is now `pricing-4`; the other five are `BLOCKED` on the same id.
- `cpu=` grows for every thread between the dumps (for example `pricing-1` 296.88 ms → 781.25 ms, `pricing-3` 750.00 → 1640.62 ms). Program counters: every thread's quote count grows every 2 s (for example at 4 s: 192 188 394 384 409 374; at 8 s: 389 386 790 780 804 769).
- Same lock, changing owner, everyone progressing: contention, not deadlock. The uneven counts also show that the lock is not fair.

### 5. Executor saturation (`Saturation.java`)

Pool of 4 with a bounded queue of 8 and `AbortPolicy`; 20 submissions per second of 2 s tasks.

- Both dumps: all four `export-worker-N` are `TIMED_WAITING (sleeping)` in `Saturation.callSlowPartner(Saturation.java:23)` under `ThreadPoolExecutor.runWorker`; each lists its own `ThreadPoolExecutor$Worker` under "Locked ownable synchronizers" (the `-l` output).
- Executor counters (not in the dump): at 4 s `active=4 poolSize=4 queued=8 completed=4 rejected=49`; at 8 s `active=4 queued=7 completed=13 rejected=106`.
- The dump shows only that every worker is inside the slow call. Queue depth and rejections come only from the executor's own metrics. The sleep stands in for a slow dependency; with a real client the workers would show that client's frames.

### 6. Queued work (`QueuedWork.java`)

Pool of 2, unbounded queue, six callers each submit one 3 s CPU job and wait on `Future.get()`.

- Dump 1 (just after `request-1` and `-2` got their results): `request-3` to `-6` are `WAITING (parking)`, `- parking to wait for <0x...> (a java.util.concurrent.FutureTask)` in `FutureTask.awaitDone` ← `FutureTask.get` ← `QueuedWork.lambda$main$2(QueuedWork.java:40)`; each waits on a different `FutureTask` id. Both `report-worker` threads are `RUNNABLE` in `QueuedWork.buildReport`.
- Dump 2: `request-3` and `-4` are gone (they finished); `request-5` and `-6` still wait on the same FutureTask ids as in dump 1. Worker `cpu=` grew from about 2.6 s to about 6.6 s each.
- Counters: `queued=4 finished=0` at 2 s, `queued=2 finished=2` at 4 s, `queued=0 finished=4` at 6 s.
- Callers parked on futures while workers burn CPU and the set of waiting callers shrinks: queued work that is draining.

### 7. Tasks waiting on tasks in the same pool (`SamePoolWait.java`)

Pool of 2; each of 2 jobs submits a subtask to the same pool and calls `get()` on it.

- Both dumps: `order-worker-1` and `-2` are `WAITING (parking)` on a `FutureTask`, in `FutureTask.get` ← `SamePoolWait.priceOrder(SamePoolWait.java:26)` ← `FutureTask.run` ← `ThreadPoolExecutor.runWorker`. Each holds its `ThreadPoolExecutor$Worker` (ownable synchronizer).
- No `Found one Java-level deadlock` section in either dump: the JVM's deadlock detection covers monitors and ownable synchronizers, and this cycle runs through a queue.
- Dump 1 and dump 2 are identical apart from `elapsed=` (checked with `diff` after removing the `cpu=`/`elapsed=` part of the header lines). Counters: `active=2 queued=2 completed=0` at 2, 4, 6 and 8 s.
- The signature: every worker of one pool parked in `Future.get` inside a task of that same pool, queue non-empty, completed count frozen.

### 8. Connection-pool exhaustion (`PoolExhaustion.java`)

HikariCP pool of 2 to in-memory H2; two threads keep a connection while sleeping 60 s; three more ask for one (connectionTimeout 30 s).

- Both dumps: `order-sync-1` and `-2` are `TIMED_WAITING (sleeping)` in `PoolExhaustion.slowRemoteCall` ← `PoolExhaustion.syncOrders(PoolExhaustion.java:25)`. **No line in the dump says they hold a connection**: a pooled connection is not a monitor or an ownable synchronizer, so the holder is found by reading code (the call is inside the `try (Connection c = ...)` block).
- `checkout-1` to `-3` are `TIMED_WAITING (parking)`, all `- parking to wait for <0x0000000620b432b0> (a java.util.concurrent.SynchronousQueue$Transferer)`, in `SynchronousQueue.poll` ← `com.zaxxer.hikari.util.ConcurrentBag.borrow(ConcurrentBag.java:192)` ← `HikariPool.getConnection(HikariPool.java:160)` ← `HikariDataSource.getConnection` ← `PoolExhaustion.checkout(PoolExhaustion.java:33)`.
- Hikari's own MXBean at 2, 4, 6, 8 s: `active=2 idle=0 total=2 awaiting=3`.
- The process was stopped at about 9 s, before the 30 s connection timeout, so the timeout exception was not captured.

## What the dumps do and do not show (used in the lesson)

| State                      | Thread states seen                                      | Changes between the two dumps        | Needed beyond the dump                   |
| -------------------------- | ------------------------------------------------------- | ------------------------------------ | ---------------------------------------- |
| Deadlock                   | BLOCKED, each holds what the other wants                | nothing                              | nothing: the JVM prints the cycle        |
| Starvation                 | owner TIMED_WAITING holding the lock; others BLOCKED    | nothing; waiters' CPU flat           | progress counters per thread             |
| Blocking I/O               | RUNNABLE in socket read, cpu 0                          | nothing; cpu stays 0                 | which remote; socket timeouts            |
| Lock contention            | one RUNNABLE owner, others BLOCKED on same id           | owner changes; everyone's CPU grows  | throughput and lock hold time            |
| Executor saturation        | all workers inside the slow call                        | (tasks change, frames look the same) | queue depth, rejections, completed count |
| Queued work                | callers WAITING on FutureTask; workers RUNNABLE         | finished callers disappear           | queue depth over time                    |
| Same-pool wait             | all workers WAITING in Future.get inside a task         | nothing; no deadlock reported        | pool size and queue (confirms)           |
| Connection-pool exhaustion | waiters TIMED_WAITING in pool borrow; holders elsewhere | nothing within the timeout           | pool metrics (active, idle, awaiting)    |

## Limits

- One machine, one OS (Windows), one JDK build. Top native frames for socket I/O differ by platform.
- Programs are small and synthetic: they isolate one state each. Real services mix states; the lesson says so.
- Platform threads only. Virtual threads are not shown by `jstack` in the same way (`jcmd <pid> Thread.dump_to_file` is the documented route for them) and are not covered here.
- Two dumps 4 s apart are enough for these programs; for real incidents the lesson recommends three or more over a longer window.
