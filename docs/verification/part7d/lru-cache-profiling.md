# lru-cache profiling experiment (Part 7D, P7D.1c)

Closes `GAP-PROJECT-PROFILING` with the optional experiment `profile-recency` in the `metrics`
stage of `src/content/projects/lru-cache.ts`. Workload:
[`ProfileWorkload.java`](../../../projects/lru-cache/reference/src/test/java/academy/lru/ProfileWorkload.java)
(identical in the starter and the reference). Teaching of sampling and self versus inclusive
counts stays in the lesson `performance-cpu-profiling`, which the stage links.

## Question

Where does a 1,000,000-entry LRU cache spend its time and its collections, and does one change
chosen from the recording move the number it targets by more than the spread between runs?

## Workload

- `LruCache` of capacity 1,000,000, filled with keys 0 to 999,999; keys drawn uniformly from
  2,000,000 pre-boxed `Integer`s (`SplittableRandom`, seed 42); every fourth operation a `put`,
  the rest `get`. Hit rate 0.50.
- Warm-up of 6,000,000 operations (not timed), then 30,000,000 timed operations. The program
  prints ns per timed operation and the count and time of collections from the
  `GarbageCollectorMXBean`s during the timed phase.
- Bounded: a fixed operation count, one process, no service. A run took about 12 to 20 seconds.

## Environment

- Intel Core i5-8600K @ 3.60 GHz, 6 cores; 32 GB RAM.
- Windows 11 Pro 10.0.22000; an ordinary desktop, not isolated: other agents ran builds on the
  same machine during the measurements, which explains the outliers.
- `openjdk version "21.0.5" 2024-10-15 LTS`, Temurin-21.0.5+11; Maven 3.9.10.
- Ergonomic defaults, no tuning flags: G1 (`UseG1GC = true`), `MaxHeapSize = 8577351680`,
  heap region 4M, initial heap 512M, `CICompilerCount = 3`.
- Run on 2026-12-12.

## Commands

```bash
J="/c/Program Files/Eclipse Adoptium/jdk-21.0.5.11-hotspot/bin"
export JAVA_HOME="C:/Program Files/Eclipse Adoptium/jdk-21.0.5.11-hotspot"
mvn -q test-compile
"$J/java" -XX:StartFlightRecording=filename=target/before.jfr,settings=profile "-Xlog:gc*:file=target/gc-before.log" \
  -cp "target/classes;target/test-classes" academy.lru.ProfileWorkload
"$J/jfr" view hot-methods target/before.jfr
"$J/jfr" view allocation-by-class target/before.jfr
"$J/jfr" view gc target/before.jfr
"$J/jfr" print --events jdk.ExecutionSample --stack-depth 64 target/before.jfr | grep -c "ProfileWorkload.main("
"$J/jfr" print --events jdk.ExecutionSample target/before.jfr | grep -c "ProfileWorkload.main("
```

The same commands with `after` ran against a copy of the reference with the one change below
(`mvn -q test` passed on it). Inclusive counts were also computed from
`jfr print --json --events jdk.ExecutionSample --stack-depth 64` by a small script that counts,
per method, the samples whose stack contains it. For the comparison, a script alternated the two
versions five times each with `-Xlog:gc:file=...` and no recording.

## Baseline (reference implementation, recorded run)

All sample and allocation shares in this record come from one recorded run per version. The five
alternating runs further down ran without a recording and give only the program's numbers and the
GC logs. All figures are for the reference implementation on this machine; a learner's own cache
will give other shares.

Program output: `capacity 1000000, operations 30000000: 329.8 ns/operation, hit rate 0.50, 6 collections, 320 ms in collections`

`jfr view hot-methods` (self samples, 749 samples in total):

```
java.util.HashMap.getNode(Object)                                               449  59,95%
academy.lru.ProfileWorkload.run(Cache, Integer[], SplittableRandom, int)        155  20,69%
academy.lru.LruCache.put(Object, Object)                                         54   7,21%
java.util.HashMap.hash(Object)                                                   40   5,34%
academy.lru.LruCache.linkFirst(LruCache$Node)                                    28   3,74%
academy.lru.LruCache.unlink(LruCache$Node)                                       15   2,00%
```

Inclusive (stack depth 64): `HashMap.get` and `HashMap.getNode` 489 (65.3%), `LruCache.get` 415
(55.4%), `LruCache.put` 174 (23.2%), `LruCache.moveToFront` 30 (4.0%), `ProfileWorkload.main` 747
(99.7%).

Stack depth: `grep -c "ProfileWorkload.main("` counted 747 samples with `--stack-depth 64` and
706 with the default depth of 5 frames: the 41 samples whose stacks are 6 frames deep
(`equals` < `getNode` < `get` < `LruCache.put` < `run` < `main`) lose their outermost caller.

`jfr view allocation-by-class` (allocation pressure): `java.util.Optional` 48.07%,
`java.util.HashMap$Node` 22.59%, `academy.lru.LruCache$Node` 20.61%, `java.lang.Integer` 3.66%.

GC log (`-Xlog:gc*`, summary lines):

```
[0.380s][info][gc          ] GC(0) Pause Young (Normal) (G1 Evacuation Pause) 32M->12M(512M) 2.977ms
[0.409s][info][gc          ] GC(1) Pause Young (Normal) (G1 Evacuation Pause) 36M->36M(512M) 12.809ms
[0.441s][info][gc          ] GC(2) Pause Young (Normal) (G1 Evacuation Pause) 68M->70M(512M) 11.631ms
[0.464s][info][gc          ] GC(3) Pause Young (Normal) (G1 Evacuation Pause) 94M->95M(512M) 11.874ms
[0.616s][info][gc          ] GC(4) Pause Young (Normal) (G1 Evacuation Pause) 123M->123M(512M) 18.114ms
[1.095s][info][gc          ] GC(5) Pause Young (Normal) (G1 Evacuation Pause) 143M->136M(1536M) 24.114ms
[2.853s][info][gc          ] GC(6) Pause Young (Normal) (G1 Evacuation Pause) 208M->175M(1536M) 44.893ms
[4.432s][info][gc          ] GC(7) Pause Young (Normal) (G1 Evacuation Pause) 239M->210M(1536M) 51.692ms
[6.018s][info][gc          ] GC(8) Pause Young (Normal) (G1 Evacuation Pause) 274M->246M(1536M) 52.695ms
[7.597s][info][gc          ] GC(9) Pause Young (Normal) (G1 Evacuation Pause) 310M->281M(1536M) 55.275ms
[9.209s][info][gc          ] GC(10) Pause Young (Normal) (G1 Evacuation Pause) 345M->318M(1804M) 56.834ms
[11.063s][info][gc          ] GC(11) Pause Young (Normal) (G1 Evacuation Pause) 394M->360M(1804M) 59.067ms
```

Only young pauses; no mixed, remark or full collection in the run. In the steady state each
pause frees about 30 MB of 64 MB and the heap after collection grows by about 35 MB each time.

## Hypothesis

Most CPU samples are in the hash lookup (65% inclusive under `HashMap.get`), so allocation is not
where the time goes. Why the lookup is slow is itself a hypothesis: a wait for memory on scattered
nodes is likely at a million entries, but a sampler shows only where the thread was, and no
hardware counters were collected. The GC log shows the cost of medium-lived objects: a cache node lives for
about a million inserts, survives several young collections and is copied before it is promoted,
and the pauses grow to 45–60 ms. The cache allocates a new `LruCache$Node` (21% of sampled
allocation) on every insert into a full cache, just after it unlinks one.

`Optional` is the largest sampled allocation (48%) but not the target. It dies at once, and a G1
young pause costs roughly in proportion to the objects that survive and are copied, not to the
bytes allocated; `Optional` is also part of the given `Cache.get` contract. The nodes are the
survivors.

Change: reuse the evicted node for the new entry. It removes only the `LruCache$Node`
allocation: `HashMap.remove` and `HashMap.put` still drop one `HashMap$Node` and allocate a new
one on every insert. Prediction: allocation of `LruCache$Node` disappears, the bytes copied per
young collection roughly halve (the `HashMap$Node` remains), so
the time in collections and the longest pause fall clearly; the time per operation changes by
less than the spread between runs, because the lookup is unchanged.

## The change

```diff
     private static final class Node<K, V> {
-        final K key;
+        K key;
@@
         if (index.size() == capacity) {
-            Node<K, V> eldest = tail.prev;
-            unlink(eldest);
-            index.remove(eldest.key);
+            node = tail.prev;
+            unlink(node);
+            index.remove(node.key);
             evictions++;
+            node.key = key;
+            node.value = value;
+        } else {
+            node = new Node<>(key, value);
         }
-        node = new Node<>(key, value);
         index.put(key, node);
         linkFirst(node);
```

## After (recorded run)

Program output: `capacity 1000000, operations 30000000: 452.7 ns/operation, hit rate 0.50, 4 collections, 128 ms in collections`
(a slow run; see the paired runs below for the spread).

`jfr view hot-methods` (1,010 samples): `HashMap.getNode` 658 (65.15%), `ProfileWorkload.run`
155 (15.35%), `LruCache.put` 120 (11.88%), `LruCache.linkFirst` 59 (5.84%). Inclusive:
`HashMap.get` 661 (65.4%), `LruCache.get` 634 (62.8%), `LruCache.put` 219 (21.7%).

`jfr view allocation-by-class`: `java.util.Optional` 61.42%, `java.util.HashMap$Node` 27.76%,
`java.lang.Integer` 4.78%, `java.util.ArrayList$Itr` 4.42%, `java.lang.Integer[]` 1.62%;
`LruCache$Node` no longer appears.

GC log, steady-state pauses:

```
[4.106s][info][gc          ] GC(5) Pause Young (Normal) (G1 Evacuation Pause) 196M->147M(1536M) 34.419ms
[7.116s][info][gc          ] GC(6) Pause Young (Normal) (G1 Evacuation Pause) 211M->163M(1536M) 35.548ms
[10.038s][info][gc          ] GC(7) Pause Young (Normal) (G1 Evacuation Pause) 227M->177M(1536M) 29.088ms
[12.989s][info][gc          ] GC(8) Pause Young (Normal) (G1 Evacuation Pause) 241M->190M(1536M) 28.990ms
```

The first five pauses (fill phase, 5.6 to 20 ms) are like the baseline's. In the steady state each
pause now frees about 48 MB of 64 MB and the heap after collection grows by about 14 MB.

## Paired runs (alternating, no recording, `-Xlog:gc`)

Program output plus the young pauses counted in each GC log (the log includes the fill and
warm-up, the program's numbers only the timed phase):

```
ref   567.0 ns/operation, 7 collections, 371 ms in collections | 12 young pauses, sum 439 ms, max 55.5 ms
reuse 503.3 ns/operation, 4 collections, 122 ms in collections |  9 young pauses, sum 214 ms, max 34.2 ms
ref   368.6 ns/operation, 7 collections, 371 ms in collections | 12 young pauses, sum 449 ms, max 58.7 ms
reuse 360.5 ns/operation, 4 collections, 118 ms in collections |  9 young pauses, sum 181 ms, max 35.0 ms
ref   364.8 ns/operation, 6 collections, 316 ms in collections | 11 young pauses, sum 386 ms, max 58.2 ms
reuse 333.1 ns/operation, 4 collections, 109 ms in collections |  9 young pauses, sum 174 ms, max 28.9 ms
ref   324.2 ns/operation, 6 collections, 315 ms in collections | 11 young pauses, sum 377 ms, max 57.8 ms
reuse 330.8 ns/operation, 4 collections, 110 ms in collections |  9 young pauses, sum 171 ms, max 29.8 ms
ref   359.8 ns/operation, 6 collections, 327 ms in collections | 11 young pauses, sum 389 ms, max 64.5 ms
reuse 328.3 ns/operation, 4 collections, 110 ms in collections |  9 young pauses, sum 176 ms, max 30.0 ms
```

| Measure (five runs each)         | Before          | After           |
| -------------------------------- | --------------- | --------------- |
| Time in collections, timed phase | 315–371 ms      | 109–122 ms      |
| Collections, timed phase         | 6–7             | 4               |
| Longest young pause              | 55.5–64.5 ms    | 28.9–35.0 ms    |
| ns per operation, median (range) | 364.8 (324–567) | 333.1 (328–503) |

## Conclusion

The prediction held for its target: time in collections fell by about two thirds and the longest
pause by about half, far outside the spread. The time per operation fell in the median by about
9%, but the ranges overlap, so five runs on this shared machine do not establish a throughput
gain. About 65% of the samples stay in the hash lookup, which the change does not touch; a wait
for memory there is the likely cause, but a sampler cannot show it.

## Limits

- One machine, shared with other work during the runs; five runs per version; one workload with
  uniform keys and one capacity. Not a benchmark harness (no JMH, no forks).
- Execution samples show where the thread was, not why. A wait for memory is attributed to a
  nearby instruction with debug information: in an earlier exploratory recording of a draft
  workload, samples landed in `java.lang.Long.equals` inlined into `HashMap.getNode`, although
  every key was an `Integer`.
- `ProfileWorkload.run` keeps 15–21% of self samples: the workload's own random index into a
  2,000,000-element array and unboxing of the value are memory accesses too.
- The shares come from one recorded run per version, not from the five paired runs.
- The recording and the GC log cover the whole process: the 1,000,000 fill puts and the 6,000,000
  warm-up operations (partly interpreted or compiled by C1) as well as the timed phase. The
  program's ns per operation and collection counts cover only the timed phase; its hit rate is the
  cache's cumulative count, including the warm-up.
- Allocation samples are weighted estimates, not exact byte counts; `Optional` is the largest
  allocated type but is short-lived and cheap to collect.
- The comparison with collections is of total pause time; it says nothing about latency
  percentiles of individual operations, which the workload does not measure.
- The reference implementation is unchanged: the change was measured on a copy, and the
  learner chooses their own change from their own recording. A learner whose cache already
  reuses nodes needs a different change.
- Workspaces started from starter 1.0.0 lack `ProfileWorkload.java`. The spec revision stayed 1,
  so the outdated notice does not appear; the experiment's setup and the starter README tell such
  a learner to copy the one file from the current starter archive.

## Commands quoted for other shells

The learner-facing commands (spec step 1, reference README, `ProfileWorkload` Javadoc) quote the
option as `'-Xlog:gc*:file=target/gc-before.log'`, because zsh rejects an unmatched `*` pattern;
the Windows form uses double quotes. The commands above were run in Git Bash with double quotes.
