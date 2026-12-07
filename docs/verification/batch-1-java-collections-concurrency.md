# Batch 1: Core Java, collections and concurrency

Date: 2026-12-07. Items: 12 primers, 7 open questions. Reviewer: second model.

All local runs used JDK 21.0.5 (Eclipse Adoptium) on Windows with 6 processors, in a scratch folder outside the repository. Probe programs: `Probe`, `Probe2`, `Probe3`, `Probe4`, `Dead`, `VT`, `Sleep`, `Deopt`, `me1`/`me2` (all compiled with `javac` and run with `java`; the `HashMap` probe also used `--add-opens java.base/java.util=ALL-UNNAMED`). Compile-error probes `E1` to `E7` were expected to fail and did.

## Sources

| # | Source | Section | Version |
|---|---|---|---|
| S1 | JLS ch. 17 (https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html) | 17.3 sleep and yield, 17.4.3, 17.4.5 happens-before and data race, 17.5 final fields, 17.7 long/double | Java SE 21 |
| S2 | JLS ch. 5, 8, 11, 12, 14 | 5.1.7 boxing, 8.10 records, 11.1.1 checked classes, 12.4.1 and 12.7, 14.20.2 and 14.20.3 | Java SE 21 |
| S3 | JVMS ch. 2 and 5 (https://docs.oracle.com/javase/specs/jvms/se21/html/) | 2.5.2 stacks, 5.4 linking, 5.5 initialization lock | Java SE 21 |
| S4 | HashMap and ConcurrentHashMap API and OpenJDK source (jdk21u `HashMap.java`, `ConcurrentHashMap.java`, `ArrayList.java`) | class description; implementation notes, `TREEIFY_THRESHOLD`, `MIN_TREEIFY_CAPACITY`, bin locking comment | JDK 21 |
| S5 | `Collectors`, `Stream`, `java.util.stream` package, `Optional`, `Map`, `List`, `Collections`, `TreeSet`, `LinkedHashMap`, `ArrayList`, `LinkedList`, `CopyOnWriteArrayList`, `ArrayDeque`, `Arrays` API pages | class descriptions and method docs (`Collectors.toMap`, `groupingBy`, `partitioningBy`, `Stream.toList`, `Stream.count` API note, `Stream` closing paragraph) | Java SE 21 |
| S6 | `ThreadPoolExecutor`, `Executors`, `CompletableFuture`, `ForkJoinPool`, `BlockingQueue`, `Semaphore`, `CountDownLatch`, `ReentrantLock`, `ReentrantReadWriteLock`, `LongAdder`, `AtomicStampedReference`, `ThreadLocal`, `Thread.State`, `ThreadMXBean`, `java.util.concurrent` package API pages | queuing and rejection sections; memory consistency properties | Java SE 21 |
| S7 | JEP 444 Virtual Threads (https://openjdk.org/jeps/444) | Pinning, Observing virtual threads, Do not pool virtual threads, Thread-local variables | Java 21 |
| S8 | JEP 491 Synchronize Virtual Threads without Pinning | Description, Diagnosing remaining cases | Java 24 |
| S9 | JEP 506 Scoped Values, JEP 439 Generational ZGC, JEP 474, JEP 490, JEP 248 G1 default, JEP 122 PermGen removal, JEP 396 strong encapsulation, JEP 395 records, JEP 409 sealed classes, JEP 441 pattern switch, JEP 310 AppCDS, JEP 374 biased locking | summaries and release fields | as stated per JEP |
| S10 | `java` command man page, `jcmd` and `jstack` man pages (https://docs.oracle.com/en/java/javase/21/docs/specs/man/) | `-Xss`, `-XX:MaxMetaspaceSize`, `-XX:MaxGCPauseMillis`, `-XX:UseCountedLoopSafepoints`, `-XX:LoopStripMiningIter`, `-XX:+AlwaysPreTouch`, `-Xlog`; `Thread.print`, `GC.heap_dump`, JFR commands | Java SE 21 |
| S11 | Java SE 21 HotSpot GC Tuning Guide: G1 and G1 tuning pages, Available Collectors | heap layout, young, mixed, humongous, evacuation failure, pause-time goal | Java SE 21 |
| S12 | Java SE 21 Troubleshooting Guide (memory leaks, diagnostic tools) and HotSpot performance enhancements page | OutOfMemoryError messages, live set after full GC, heap dumps, JFR overhead, tiered compilation, escape analysis | Java SE 21 |
| S13 | Kubernetes docs: Resource management for Pods and containers; Liveness, readiness and startup probes; kubelet configuration (`cpuCFSQuotaPeriod`) | limits enforcement; probe semantics; default 100 ms | current docs |
| S14 | Linux kernel docs: CFS Bandwidth Control (https://docs.kernel.org/scheduler/sched-bwc.html) | quota, period, `nr_throttled`, `throttled_time` | current docs |
| S15 | Spring Data JPA reference (query methods, streaming results) and `JpaQueryExecution.java` at tags 3.2.0, 3.5.0, 4.0.0 | Streaming query results; `StreamExecution` | 3.2, 3.5, 4.0 |
| S16 | Spring Framework reference: rolling back a declarative transaction | default rollback rule | current docs |
| S17 | PostgreSQL JDBC driver docs (getting results based on a cursor); PostgreSQL docs 13.2.2 Repeatable Read, 24.1 routine vacuuming, 14.4.2 Use COPY | cursor conditions; snapshot timing; dead row versions; COPY | current docs |
| S18 | HikariCP source (`ConcurrentBag.java`, `HikariPoolMXBean.java`) | `borrow` polls a `SynchronousQueue` with timeout; pool getters | dev branch |
| S19 | RFC 9457 and RFC 9110 | RFC 9457 abstract; 9110 sections 15.5.10, 15.5.21, 15.6.4 | RFC |
| S20 | "Double-Checked Locking is Broken" declaration (https://www.cs.umd.edu/~pugh/java/memoryModel/DoubleCheckedLocking.html) | fix using volatile (JDK 5 and later) | JDK 5+ |
| S21 | Eclipse MAT help: Dominator Tree; JMH sample `JMHSample_08_DeadCode` | concept definitions | current |
| S22 | Oracle Database error help ORA-01555 | undo retention remedy | current |

## Items

### primer:collections-streams/map-internals
- Claims checked: load factor and rehash rule, `null` permitted, no synchronization, iteration order unspecified — Documented, S4 (HashMap API) — confirmed.
- Treeification threshold — Executed and Documented, S4 source, `Probe`: with a table of 64 and `Comparable` colliding keys the bin was `Node` for 8 entries and `TreeNode` at 9; with default capacity 16 the table went 16, 32, 64 (entries 9 and 10) and treeified at 11 — **corrected**: the primer said "reaches 8 entries".
- Capacity power of two — Documented in source only (S4 `tableSizeFor`); the API does not say so — reworded as an OpenJDK detail.
- ConcurrentHashMap locking — Documented, S4 source comment (CAS for first node of an empty bin, lock on first node otherwise); API says only that retrievals do not block — reworded as OpenJDK implementation.
- `size()` estimate — Documented, S4 (CHM API: `mappingCount` is an estimate, `size` reflects transient states) — **corrected** wording.
- `computeIfAbsent` recursion — Executed (`Probe`, recursive Fibonacci threw `IllegalStateException`) and Documented, S4 — **corrected**: "throw or deadlock" became "throw `IllegalStateException` or never complete".
- Removed "under Java 8 and later the infinite-loop symptom is gone": no primary source states it.
- `LinkedHashMap` access order and `removeEldestEntry`, `TreeMap` log(n), `HashSet` backed by `HashMap`, `TreeSet` equality by comparator — Documented, S5 — confirmed. LRU behaviour also executed.
- Judgement and guidance reviewed: denial-of-service remark, memory per entry, and interview angle were read for balance.
- Code: none in the primer; probes `Probe` (reflection on `HashMap.table`).
- Changes: see above.
- Not verified: none left.
- Review record: reviewed, checks `claims`, `versions`.

### primer:collections-streams/collection-choice
- `ArrayList` amortized O(1) append — Documented, S5. Growth by 1.5x — Executed (`Probe3`: capacities 10, 15, 22, 33, 49, 73, 109, 163, 244) and read in source (`oldCapacity >> 1`), but the API leaves the growth policy open — **corrected** to say so.
- `LinkedList` index traversal — Documented, S5. Node layout wording — **corrected**: the node holds element, next and previous references.
- `ArrayDeque` preferred over `Stack` and `LinkedList` — Documented, S5.
- Comparator contract violations — Documented, S5 (`Arrays.sort` may throw `IllegalArgumentException` when it detects a violation); Executed (`Probe`: sorting 1000 random ints with `(x, y) -> x - y` threw nothing and left the list unsorted) — **corrected**: "makes sort throw" became "may throw".
- Fail-fast iterators, best effort — Documented, S4 and S5. Removal inside for-each: Executed (`Probe`: removing the second-to-last element threw nothing and skipped the last element for sizes 2, 3, 4; removing the first element threw `ConcurrentModificationException` for sizes 3 and 4) — confirmed.
- Weakly consistent iterators, copy-on-write snapshot — Documented, S4, S5. `List.of` rejects `null`, unmodifiable view — Documented and Executed.
- `List.sort` stable — Documented, S5.
- Judgement reviewed: cache-locality statement is hardware reasoning, not measured here.
- Review record: reviewed, checks `claims`, `versions`.

### primer:collections-streams/stream-mechanics
- Laziness, single traversal, stateful `sorted`, short-circuiting, non-interference, side effects, reduction versus mutable reduction — Documented, S5 (`java.util.stream` package summary) — confirmed.
- Vertical processing — Executed (`Probe`: `fa ma ea fb mb eb`; with `sorted()` all `peek` calls precede every consumer call).
- Stream reuse — Documented (the API says an implementation *may* throw `IllegalStateException`) and Executed — **corrected** "throws" to "typically throws".
- `count()` can skip `peek` — Documented (`Stream.count` API note) and Executed (`List.of(1,2,3).stream().peek(...).count()` printed no peek output) — added to the pitfall.
- Parallel streams use the common pool — Documented, S7 (JEP 444, scheduler paragraph). Suitability for splittable sources is judgement.
- `Optional` — Documented, S5 (API note: designed as a return type) — **corrected**: "not meant for fields, parameters" became "discouraged style"; fixed "collections elements".
- Review record: reviewed, checks `claims`, `versions`.

### primer:collections-streams/aggregation
- `groupingBy` and downstream collectors, map factory, `partitioningBy` always two keys, `toMap` duplicates and merge forms, `Collectors.toList` unspecified type, `Stream.toList` unmodifiable since 16 — Documented, S5; `partitioningBy` and `toMap` also Executed (`Probe`).
- Null handling: `toMap` with a `null` value threw `NullPointerException` in both forms; `groupingBy` with a `null` key threw it; `Map.merge` with a `null` value threw it; a `merge` function returning `null` removed the entry; `toMap` with a `null` key and one element threw nothing — Executed. The `Collectors` docs do not specify these for `toMap` and `groupingBy`, so the primer now says "in the JDK".
- Default map type — Executed (`HashMap` for `groupingBy` and `toMap`); the docs give no guarantee — **corrected** wording.
- `distinct()` — Documented as `equals`; the hash-set implementation note is behavioural — reworded.
- Judgement: BigDecimal for money and SQL versus memory are guidance.
- Review record: reviewed, checks `claims`, `versions`.

### primer:concurrency/memory-model
- Happens-before edges (program order, unlock then lock, volatile write then read, `start`, `join`) — Documented, S1 §17.4.5 and S6 package summary — confirmed.
- Atomic `volatile long` and `double`, non-volatile may tear — Documented, S1 §17.7 — confirmed.
- Data race definition and consequences — Documented, S1 §17.4.5, §17.4.3 — **corrected**: "racy code has no reliable meaning" became the JLS statement that such programs can show non-sequentially-consistent results while race-free programs appear sequentially consistent.
- Final fields and `this` escape — Documented, S1 §17.5 — **corrected**: the guarantee is for final fields; a plain "immutable object published through a race" is not covered unless its fields are final.
- Concurrent collection hand-off — Documented, S6 (`java.util.concurrent` package, memory consistency properties).
- Double-checked locking needs `volatile` — Documented, S20 (the declaration) and derived from S1 §17.4.5; the JLS itself does not name the idiom.
- Plain boolean flag — Documented, S1 §17.3 (compiler may read a non-volatile field once in a sleep loop) — wording changed from "JIT may hoist" to the JLS statement.
- Review record: reviewed, checks `claims`, `versions`.

### primer:concurrency/locks-atomics
- `synchronized` reentrancy, release on abrupt exit, happens-before edge — Documented, S1 §17.4.5 and S2 §14.19 (executed behaviour not run separately).
- `ReentrantLock` features, fair-lock throughput warning, `unlock` in `finally` — Documented, S6 — confirmed; the pitfall now cites the documented throughput warning.
- Read/write lock: no upgrade, downgrade allowed — Documented, S6 (`ReentrantReadWriteLock`) and Executed (`Probe2`: `writeLock().tryLock()` while holding the read lock returned `false`; read lock acquired while holding the write lock). `StampedLock` optimistic reads — Documented, S6.
- `LongAdder` — Documented, S6 (`sum()` is not an atomic snapshot) — **corrected**: previous wording implied the cause was exact "instantaneous value".
- CAS loop — **corrected**: the claim that `incrementAndGet` "loops until its CAS succeeds" was removed; the JDK may implement it with a hardware fetch-and-add. Now describes a typical read, compute and `compareAndSet` loop.
- Deadlock — **corrected**: the four-conditions sentence (not checked against a primary source here) was replaced by the cycle definition in S6 (`ThreadMXBean`) plus `tryLock` timeout (S6) and global lock ordering (judgement).
- Synchronizing on literals and boxed values — Documented, S2 §3.10.5 (literals interned), §5.1.7 (boxing identity not guaranteed) and S6 `ValueBased` doc.
- Review record: reviewed, checks `claims`, `versions`.

### primer:concurrency/executors-async
- Core, queue, maximum rule; unbounded queue makes maximum irrelevant; rejection policies and the default `AbortPolicy` — Documented, S6, and Executed (`Probe2`: core 2, max 4, queue 2 accepted 6 tasks with pool 1, 2, 2, 2, 3, 4 threads and rejected the seventh; unbounded queue stayed at 2 threads with 18 queued; `CallerRunsPolicy` ran the overflow task on `main`).
- `newFixedThreadPool` unbounded `LinkedBlockingQueue` and `newCachedThreadPool` with `SynchronousQueue`, max `Integer.MAX_VALUE`, keep-alive 60 s — Documented and Executed (`Probe2`).
- Sizing rule of thumb — Judgement; the primer now says so.
- `CompletableFuture` default executor — Documented, S6 — **corrected**: added "or a new thread per task if parallelism is below two". `join` throws `CompletionException`, `get` throws `ExecutionException`, dependent stage wraps — Executed (`Probe2`).
- `submit` stores exceptions in the `Future` — Executed.
- Non-daemon pool threads keep the JVM alive — Executed (`Probe4`: the program stayed alive after `main` ended until killed by `timeout 8`; `Probe2` printed `daemon: false`) — **corrected** pitfall wording.
- Thread-pool starvation deadlock — Executed (`Probe4`: a single-thread pool whose task waited for a second task timed out after 2 s).
- Review record: reviewed, checks `claims`, `versions`.

### primer:concurrency/coordination-virtual-threads
- `Semaphore` permits not owned by a thread — Documented, S6 and Executed (`Probe2`). `CountDownLatch` one-shot — Documented and Executed. `CyclicBarrier` reuse — Documented, S6.
- `ThreadLocal` lifetime and `InheritableThreadLocal` — Documented, S6 and Executed (`Probe2`: child saw `tl=null itl=p`). Removed the claim that thread locals "can retain classloaders": no primary source checked.
- Virtual threads: carriers, parking unmounts, not for CPU-bound work, do not pool, use semaphores — Documented, S7 — confirmed; "only as many running threads as cores" reworded to the JEP's statement.
- Pinning: Java 21 `synchronized` and native or foreign calls — Documented, S7; Java 24 removes the `synchronized` case — Documented, S8 — **corrected**: native frames, class loading and class initialization can still pin.
- Virtual thread facts: `isDaemon` true, `setPriority` ignored, `setDaemon(false)` throws `IllegalArgumentException` — Executed (`Probe2`).
- Scoped values — Documented, S9 (JEP 506 final in 25; JEP 446 preview in 21) — **corrected**: replaced "check which release" with the facts.
- Review record: reviewed, checks `claims`, `versions`.

### primer:java-jvm/language-types
- Erasure consequences, generic array creation, `instanceof List<String>`, PECS — Executed (`ce/E1` to `E4` failed to compile with the expected errors; `OK1` printed `true` when comparing the classes of a `List<String>` and a `List<Integer>` and a `ClassCastException` at the use site). Array covariance and `ArrayStoreException` — Executed (`Probe4`) — added.
- Records (Java 16), final, shallow immutability — Documented, S9 (JEP 395), S2 §8.10; Executed (`Probe`: a list component mutated through the source list; `OK1`: record is `final`).
- Sealed (17), pattern switch final (21), exhaustiveness — Documented, S9; Executed (`E7`: "the switch expression does not cover all possible input values").
- Lambdas — effectively final captures: Executed (`E5`); `invokedynamic`: Executed (`javap -c -p OK1.class` showed `invokedynamic` with no extra class file) — **corrected**: it is `javac` behaviour, not a JLS requirement; "no new `this`" reworded.
- Strong encapsulation — Documented, S9 (JEP 396, Java 16) and Executed (`Probe4`: `setAccessible` on `HashMap.table` threw `InaccessibleObjectException`; worked with `--add-opens`) — wording **corrected**.
- `Integer` cache — Documented, S2 §5.1.7 (guaranteed for -128 to 127) and Executed (`Probe`) — **corrected** "by default".
- Overload with `null` — Executed (`Probe`: picked `String`).
- Review record: reviewed, checks `claims`, `versions`.

### primer:java-jvm/object-contracts
- `equals` and `hashCode` contracts — Documented, S5 (`Object` API) — confirmed.
- Mutating key fields — Documented, S5 (`Map` note on mutable keys) — reworded to say the behaviour is unspecified.
- Immutability and final-field guarantee — Documented, S1 §17.5. Design advice (final class, defensive copies) is judgement.
- Checked exceptions — Documented, S2 §11.1.1 — **corrected**: "extend `Exception` but not `RuntimeException`" became the JLS definition, which includes `Throwable` itself and excludes `Error`.
- try-with-resources order and suppressed exceptions; `finally` overriding — Documented, S2 §14.20.2, §14.20.3, and Executed (`Probe`, `Probe2`).
- `TreeSet` collapsing equal-comparing elements — Documented, S5 and Executed (`Probe`).
- Review record: reviewed, checks `claims`, `versions`.

### primer:java-jvm/jvm-runtime
- Thread stacks, `-Xss`, `StackOverflowError`, heap — Documented, S3 §2.5.2 and S10.
- Metaspace replaced PermGen in 8 — Documented, S9 (JEP 122); unlimited by default — Documented, S10 and Executed (`-XX:+PrintFlagsFinal`: `MaxMetaspaceSize` 18446744073709551615). Classloader unloading — Documented, S2 §12.7.
- Delegation chain — Documented, S5 (`ClassLoader` API); linking steps and initialization lock — Documented, S3 §5.4, §5.5 — "lazy" **corrected** to "on demand in practice; the specifications allow eager or lazy".
- Tiered JIT, C1 then C2, escape analysis — Documented, S12 (HotSpot performance page). Removed "deoptimization falls back when an assumption fails" and "ahead-of-time options": not verified.
- CDS and AppCDS — Documented, S10 and S9 (JEP 310). Off-heap memory (direct buffers via `-XX:MaxDirectMemorySize`, code cache) — Documented, S10. Container kills — Documented, S13.
- `Error`s not to be caught — Documented, S5 (`Error` API). Dead-code elimination in microbenchmarks — Documented, S21 (JMH sample).
- Removed `unable to create native thread` from the interview angle: not found in the Java SE 21 troubleshooting pages; replaced with `GC overhead limit exceeded`, which is documented in S12.
- Review record: reviewed, checks `claims`, `versions`.

### primer:java-jvm/gc-diagnostics
- G1 default since Java 9 — Documented, S9 (JEP 248); "most hardware" and Serial on small machines — Documented, S11 (Available Collectors) — **corrected**. Executed: `UseG1GC` true (ergonomic), `MaxGCPauseMillis` 200 on this machine.
- G1 young stop-the-world, concurrent marking, mixed, pause goal soft — Documented, S11, S10.
- ZGC generational — Documented, S9: JEP 439 (Java 21 option; executed `ZGenerational = false` on 21), JEP 474 (default in 23), JEP 490 (only mode in 24) — **corrected**: "only mode in later releases" was imprecise.
- Memory leak definition and live set after full GC — Documented, S12.
- Heap dump and thread dump commands, `HeapDumpOnOutOfMemoryError` — Documented, S10, S12; `jcmd help` Executed. Dominator tree is an Eclipse MAT feature — Documented, S21 — reworded.
- JFR low overhead — Documented, S12.
- Review record: reviewed, checks `claims`, `versions`.

### collections-aggregation-008
- Claims checked: collector semantics, `groupingByConcurrent` unordered, `teeing` Java 12, `filtering` and `flatMapping` Java 9 (the `Since` fields), `Files.lines` closing, `ConcurrentHashMap` atomic compute methods and weakly consistent iteration — Documented, S4, S5 — confirmed. Null rules and default `HashMap` — Executed (`Probe`) — wording **corrected** to say they are JDK behaviour that `Collectors` does not specify.
- Per-entry memory — Executed (`Probe3`: about 90 bytes for a presized map of 2,000,000 `Long` to `Long` entries) — consistent with "50 to 100 bytes".
- Judgement reviewed: choice per scenario and team guidance read for balance. Removed named sketch algorithms (HyperLogLog, count-min): the papers could not be fetched as text, so the claim now says "probabilistic sketches" only.
- Changes: explanation sharp-edges paragraph, key points, model answer, references (added `Map`; book locator shortened to "Chapter 10, Batch Processing").
- Not verified: the DDIA locator.
- Review record: reviewed, checks `explanation`, `rubric`, `claims`, `references`, `versions`.

### collections-stream-007
- Claims checked: streams over I/O must be closed in try-with-resources, terminal operations do not close — Documented, S5 (`Stream` class description) and Executed (`Probe4`: `onClose` handler did not run after `forEach`, ran in try-with-resources) — attribution **corrected** from `BaseStream` to `Stream`; reference replaced.
- Spring Data: stream must be closed — Documented, S15; the streaming query needs a surrounding transaction — read in source at 3.2.0, 3.5.0 and 4.0.0 (`StreamExecution`, `InvalidDataAccessApiUsageException`) — added. Rollback on `RuntimeException` and `Error` by default — Documented, S16 — **corrected** the follow-up key point (a checked `IOException` would not trigger rollback).
- `Files.lines` and `UncheckedIOException` in the terminal operation — Executed (`Probe4`: malformed input caused `UncheckedIOException` with cause `MalformedInputException` inside `forEach`).
- Fetch size — Documented, S17 (PostgreSQL driver reads all rows by default; cursor needs positive fetch size, auto-commit off, forward-only) — added with the driver named.
- Snapshot read — Documented, S17 (snapshot at first non-transaction-control statement), vacuum — Documented, S17; Oracle snapshot too old — Documented, S22 — follow-up wording **corrected**.
- Code: the explanation contains a Java sketch (Spring repository, entity manager and `filter(...)` are placeholders). It is now labelled "Sketch, not a complete program" and was not compiled.
- Not verified: that the described symptom ("already closed") is the exact error in a given stack; the explanation now says "most likely".
- Review record: reviewed, checks `explanation`, `rubric`, `claims`, `references`, `versions`.

### concurrency-coordination-009
- Claims checked: `jcmd Thread.print` and `jstack -l` (locks) — Documented, S10; `Thread.dump_to_file -format=json` — Documented, S7 and Executed (`jcmd help Thread.dump_to_file`; a virtual thread named `vt-marker` appeared once in the JSON dump and zero times in `Thread.print`).
- "Found one Java-level deadlock" and the detector scope — Executed (`Dead`: `jcmd Thread.print` printed the section) and Documented, S6 (`ThreadMXBean`: cycles of monitors or ownable synchronizers).
- Thread states — Documented, S6 (`Thread.State`); a thread in a native socket read is `RUNNABLE` — Executed (`Probe3`) — **corrected** the frame names: on JDK 21 they are `sun.nio.ch.SocketDispatcher.read0` under `NioSocketImpl.read`, not `SocketInputStream.read`.
- Pool wait state — Documented, S18 (`ConcurrentBag.borrow` polls with a timeout) and Executed (`TIMED_WAITING` for `SynchronousQueue.poll(timeout)`); metrics names — S18 (`HikariPoolMXBean`).
- JFR events `jdk.JavaMonitorEnter`, `jdk.ThreadPark`, `jdk.SocketRead`, `jdk.VirtualThreadPinned` — Executed (`jfr metadata` lists them).
- Liveness restarts, readiness controls traffic — Documented, S13. Virtual-thread pinning on 21 to 23 and removal in 24 — Documented, S7, S8.
- Judgement reviewed: diagnostic strategy, automation design and liveness advice read for balance.
- Review record: reviewed, checks `explanation`, `rubric`, `claims`, `references`, `versions`.

### concurrency-executors-008
- Claims checked: arithmetic 50,000,000 / 200 = 250,000 s = 69.4 h, Little's law 200 x 0.08 = 16, 32 / 0.08 = 400 — recomputed. Blocking-queue backpressure — Documented, S6. `COPY` is cheaper than a series of `INSERT`s — Documented, S17. Virtual threads and semaphores — Documented, S7.
- `parallelStream` pool size — Executed (`Probe3`: 6 processors, common pool parallelism 5) — **corrected** "sized to the number of cores".
- Judgement reviewed: pipeline design, poison pills, retry and rate-limit options, restartability.
- Not verified: JCIP section locators (5.3, 7.2.3) were not checked.
- Review record: reviewed, checks `explanation`, `rubric`, `claims`, `references`, `versions`.

### java-gc-008
- Claims checked: unified logging tags and `-Xlog:safepoint` format — Executed (`Sleep` with `-Xlog:safepoint`: `PrintThreads` after `jcmd Thread.print`, `G1CollectFull` after `GC.run`, "Reaching safepoint: N ns" reported separately). JFR safepoint events exist — Executed (`jfr metadata`: `jdk.SafepointBegin`, `jdk.SafepointStateSynchronization`, `jdk.SafepointEnd`).
- G1 default pause goal 200 ms — Documented, S10 and Executed — **corrected**: "tens of milliseconds" replaced by the documented default goal.
- Counted-loop polls — Documented, S10 (`UseCountedLoopSafepoints`, `LoopStripMiningIter`) — **corrected**: removed "deoptimisation", "biased-lock revocation", "some JVMTI operations" and "large array copies" as safepoint causes (not found in the docs read); `-XX:+SafepointTimeout` flag exists (Executed `PrintFlagsFinal`) but its output was not exercised.
- CPU limit, CFS period 100 ms, throttling counters — Documented, S13, S14.
- Humongous objects, evacuation failure, Full GC causes — Documented, S11. `AlwaysPreTouch`, THP — Documented, S10, S11. ZGC allocation stalls and extra CPU — Documented, S9 (JEP 439 goals).
- `versions` narrowed to Java 21: only that release was checked.
- Judgement reviewed: diagnosis plan, trade-offs and follow-ups.
- Review record: reviewed, checks `explanation`, `rubric`, `claims`, `references`, `versions`.

### java-lang-009
- Claims checked: sealed final in 17, pattern switch final in 21, records — Documented, S9. Exhaustive switch without `default` — Executed (`E7`). Adding a permitted subtype and running an unrecompiled consumer — Executed (`me1`, `me2`: `java.lang.MatchException` at `Use.f`) — confirms the productionImplications sentence.
- Judgement reviewed: expression-problem trade-off, layering and serialisation guidance read for balance.
- Code: none to compile.
- Not verified: Gamma et al. locator (Visitor in chapter 5).
- Review record: reviewed, checks `explanation`, `rubric`, `claims`, `references`, `versions`.

### java-contracts-009
- Claims checked: RFC 9457 problem details (obsoletes RFC 7807, media type `application/problem+json`) and 9110 status meanings (409, 422, 503) — Documented, S19; reference added. Java Tutorials page exists and is on unchecked exceptions.
- Judgement and guidance reviewed: classification of failures, checked versus unchecked position, log-once rule, retry and idempotency guidance, rollout plan. Reasoning is balanced and states alternatives (result types versus exceptions).
- Code: none.
- Not verified: Effective Java item numbers.
- Review record: reviewed, checks `explanation`, `rubric`, `claims`, `references`, `versions`. Mostly guidance.

## Unverified
- Book locators: Effective Java chapter 10 and items 69 to 77, Java Concurrency in Practice 5.3 and 7.2.3, Designing Data-Intensive Applications chapter 10, Design Patterns chapter 5.
- Safepoint timeout output and the effect of CPU throttling on pause times were not reproduced.
- The exact error text for a stream consumed after the transaction ended was not reproduced (no Spring stack was built).
- Java 17, 24 and 25 behaviour was verified only through the JEPs, not by running those JDKs.
- Whether `ConcurrentHashMap`, `HashMap` and treeification details hold on JDKs other than 21 was not checked.

## Coordinator check

The coordinating reviewer fetched these sources again and compared them with this record:

- **JEP 491 (openjdk.org, Release 24).** It confirms both points the record relies on:
  - `synchronized` no longer pins a virtual thread from Java 24.
  - Pinning remains when there is a native frame on the stack: native methods and foreign calls that call back into blocking Java code, blocking while loading a class, blocking inside a class initializer, and waiting for another thread to initialize a class.

  The concurrency primer's wording ("blocking inside native frames can still pin") agrees with it.
- **Language-types primer.** The text attributes strong encapsulation by default to JEP 396 (Java 16). That matches the JEP's release.

The other corrections were accepted on the evidence and the execution logs recorded above. They were not re-run.
